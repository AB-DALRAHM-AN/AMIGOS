import type { GameEngine } from '../sim/engine';
import { computeStateHash, loadSnapshot, saveSnapshot } from '../sim/snapshot';
import type { GameSnapshot, NetworkStats, PlayerSide } from '../types/game';
import {
  decodePacket,
  encodeHashPacket,
  encodeInputPacket,
  encodePingPacket,
  PacketType,
} from './packet';

export interface RollbackTransport {
  send(packet: Uint8Array): void;
  getTransportMode(): 'webrtc' | 'relay' | 'offline';
}

export class RollbackManager {
  private readonly localInputs = new Map<number, number>();
  private readonly remoteConfirmed = new Map<number, number>();
  private readonly remotePredicted = new Map<number, number>();
  private readonly snapshots = new Map<number, GameSnapshot>();
  private readonly localHashes = new Map<number, number>();

  private simFrame = 0;
  private lastConfirmedRemote = -1;
  private lastRemoteInputValue = 0;
  private pingSeq = 1;
  private pingMs = 0;
  private jitterMs = 0;
  private rollbackFrames = 0;
  private desyncDetected = false;

  readonly maxRollback = 8;
  private readonly redundantCount = 6;

  constructor(
    private readonly engine: GameEngine,
    private readonly localSide: PlayerSide,
    private inputDelay = 2,
    private readonly transport?: RollbackTransport
  ) {
    this.inputDelay = Math.max(0, Math.min(4, inputDelay));
    // Seed initial delay frames with neutral input
    for (let f = 0; f < this.inputDelay; f++) {
      this.localInputs.set(f, 0);
      this.remoteConfirmed.set(f, 0);
    }
    if (this.inputDelay > 0) {
      this.lastConfirmedRemote = this.inputDelay - 1;
    }
  }

  getSimFrame(): number {
    return this.simFrame;
  }

  getStats(): NetworkStats {
    return {
      pingMs: Math.round(this.pingMs),
      jitterMs: Math.round(this.jitterMs),
      rollbackFrames: this.rollbackFrames,
      desyncDetected: this.desyncDetected,
      transportMode: this.transport ? this.transport.getTransportMode() : 'offline',
    };
  }

  sendPing(nowMs = Date.now()): void {
    if (!this.transport) return;
    this.transport.send(encodePingPacket(PacketType.PING, this.pingSeq++, nowMs));
  }

  tickFrame(localMask: number): boolean {
    if (this.simFrame - this.lastConfirmedRemote > this.maxRollback) {
      return false; // Wait for peer to catch up
    }

    const scheduleFrame = this.simFrame + this.inputDelay;
    this.localInputs.set(scheduleFrame, localMask >>> 0);

    if (this.transport) {
      const start = Math.max(0, scheduleFrame - (this.redundantCount - 1));
      const packetInputs: number[] = [];
      for (let f = start; f <= scheduleFrame; f++) {
        packetInputs.push(this.localInputs.get(f) ?? 0);
      }
      this.transport.send(encodeInputPacket(start, packetInputs));
    }

    const p1Mask = this.resolveFrameInput('p1', this.simFrame);
    const p2Mask = this.resolveFrameInput('p2', this.simFrame);

    this.snapshots.set(this.simFrame, saveSnapshot(this.engine));
    this.engine.stepFrame(p1Mask, p2Mask);

    if (this.simFrame % 30 === 0) {
      const h = computeStateHash(this.engine);
      this.localHashes.set(this.simFrame, h);
      if (this.transport) {
        this.transport.send(encodeHashPacket(this.simFrame, h));
      }
    }

    this.simFrame++;
    this.pruneOldFrames();
    return true;
  }

  receivePacket(bytes: Uint8Array, nowMs = Date.now()): void {
    const pkt = decodePacket(bytes);
    if (!pkt) return;

    if (pkt.type === PacketType.PING) {
      this.transport?.send(encodePingPacket(PacketType.PONG, pkt.seq, pkt.sentAtMs));
      return;
    }

    if (pkt.type === PacketType.PONG) {
      const rtt = Math.max(0, nowMs - pkt.sentAtMs);
      const half = rtt * 0.5;
      this.jitterMs = this.jitterMs * 0.8 + Math.abs(half - this.pingMs) * 0.2;
      this.pingMs = this.pingMs === 0 ? half : this.pingMs * 0.75 + half * 0.25;
      return;
    }

    if (pkt.type === PacketType.HASH) {
      const localH = this.localHashes.get(pkt.frame);
      if (localH !== undefined && localH !== pkt.hash) {
        this.desyncDetected = true;
      }
      return;
    }

    if (pkt.type === PacketType.INPUT) {
      this.onRemoteInputs(pkt.startFrame, pkt.inputs);
    }
  }

  onRemoteInputs(startFrame: number, inputs: readonly number[]): void {
    let earliestMispredict: number | null = null;

    for (let i = 0; i < inputs.length; i++) {
      const f = startFrame + i;
      const val = inputs[i] >>> 0;
      if (this.remoteConfirmed.has(f)) continue;

      this.remoteConfirmed.set(f, val);
      if (f > this.lastConfirmedRemote) {
        this.lastConfirmedRemote = f;
        this.lastRemoteInputValue = val;
      }

      if (f < this.simFrame) {
        const predicted = this.remotePredicted.get(f);
        if (predicted !== undefined && predicted !== val) {
          if (earliestMispredict === null || f < earliestMispredict) {
            earliestMispredict = f;
          }
        }
      }
    }

    if (earliestMispredict !== null) {
      const snap = this.snapshots.get(earliestMispredict);
      if (snap) {
        const prevSuppress = this.engine.suppressEvents;
        this.engine.suppressEvents = true;
        loadSnapshot(this.engine, snap);

        for (let f = earliestMispredict; f < this.simFrame; f++) {
          this.snapshots.set(f, saveSnapshot(this.engine));
          const p1Mask = this.resolveFrameInput('p1', f);
          const p2Mask = this.resolveFrameInput('p2', f);
          this.engine.stepFrame(p1Mask, p2Mask);
          if (f % 30 === 0) {
            this.localHashes.set(f, computeStateHash(this.engine));
          }
        }

        this.engine.suppressEvents = prevSuppress;
        this.rollbackFrames = this.simFrame - earliestMispredict;
      }
    }
  }

  private resolveFrameInput(side: PlayerSide, frame: number): number {
    if (side === this.localSide) {
      return this.localInputs.get(frame) ?? 0;
    }
    const confirmed = this.remoteConfirmed.get(frame);
    if (confirmed !== undefined) {
      return confirmed;
    }
    const predicted = this.lastRemoteInputValue;
    this.remotePredicted.set(frame, predicted);
    return predicted;
  }

  private pruneOldFrames(): void {
    const keepFrom = this.simFrame - (this.maxRollback + 4);
    if (keepFrom <= 0) return;
    for (const k of this.snapshots.keys()) {
      if (k < keepFrom) this.snapshots.delete(k);
    }
    for (const k of this.localInputs.keys()) {
      if (k < keepFrom) this.localInputs.delete(k);
    }
    for (const k of this.remoteConfirmed.keys()) {
      if (k < keepFrom) this.remoteConfirmed.delete(k);
    }
    for (const k of this.remotePredicted.keys()) {
      if (k < keepFrom) this.remotePredicted.delete(k);
    }
    for (const k of this.localHashes.keys()) {
      if (k < keepFrom - 120) this.localHashes.delete(k);
    }
  }
}
