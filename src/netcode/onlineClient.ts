import {
  ClientMessage,
  ServerMessage,
  ServerMessageSchema,
} from '../../server/protocol';
import type { CharacterId, PaletteId, RulesetId } from '../types/game';
import { fromBase64, toBase64 } from './packet';
import type { RollbackTransport } from './rollbackManager';

export interface OnlineClientHandlers {
  onStatus(status: string): void;
  onRoomState(msg: Extract<ServerMessage, { type: 'room_state' }>): void;
  onMatchStart(msg: Extract<ServerMessage, { type: 'match_start' }>): void;
  onPacket(bytes: Uint8Array): void;
  onPeerLeft(): void;
  onError(message: string): void;
}

export class OnlineClient implements RollbackTransport {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private yourSide: 'p1' | 'p2' | 'spectator' = 'p1';

  constructor(private readonly handlers: OnlineClientHandlers) {}

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  getTransportMode(): 'webrtc' | 'relay' | 'offline' {
    if (this.dc && this.dc.readyState === 'open') return 'webrtc';
    if (this.isConnected()) return 'relay';
    return 'offline';
  }

  connect(serverUrl: string): Promise<void> {
    this.disconnect();
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(serverUrl);
      this.ws = ws;
      ws.onopen = () => {
        this.handlers.onStatus('Connected to lobby server');
        resolve();
      };
      ws.onerror = () => {
        this.handlers.onError('Could not connect to online server');
        reject(new Error('WebSocket connection failed'));
      };
      ws.onclose = () => {
        this.handlers.onStatus('Disconnected');
        this.cleanupRtc();
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        this.handleServerRaw(ev.data);
      };
    });
  }

  disconnect(): void {
    this.cleanupRtc();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }

  createRoom(playerName: string): void {
    this.sendJson({ type: 'create_room', playerName });
  }

  joinRoom(roomCode: string, playerName: string): void {
    this.sendJson({ type: 'join_room', roomCode: roomCode.trim().toUpperCase(), playerName });
  }

  quickMatch(playerName: string): void {
    this.sendJson({ type: 'quick_match', playerName });
  }

  leaveRoom(): void {
    this.cleanupRtc();
    this.sendJson({ type: 'leave_room' });
  }

  selectLoadout(charId: CharacterId, palette: PaletteId, stageIdx?: number, ruleset?: RulesetId): void {
    this.sendJson({ type: 'select_loadout', charId, palette, stageIdx, ruleset });
  }

  setReady(ready: boolean): void {
    this.sendJson({ type: 'ready', ready });
  }

  requestRematch(): void {
    this.sendJson({ type: 'rematch' });
  }

  send(packet: Uint8Array): void {
    if (this.dc && this.dc.readyState === 'open') {
      try {
        const copy = new Uint8Array(packet.byteLength);
        copy.set(packet);
        this.dc.send(copy);
        return;
      } catch {
        // Fall through to relay
      }
    }
    this.sendJson({ type: 'relay_packet', dataB64: toBase64(packet) });
  }

  private sendJson(msg: ClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  private handleServerRaw(raw: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return;
    }
    const res = ServerMessageSchema.safeParse(parsed);
    if (!res.success) return;
    const msg = res.data;

    switch (msg.type) {
      case 'error':
        this.handlers.onError(msg.message);
        break;
      case 'searching':
        this.handlers.onStatus('Searching for rival...');
        break;
      case 'room_state':
        this.yourSide = msg.yourSide;
        this.handlers.onRoomState(msg);
        if (msg.players.filter((p) => p.side !== 'spectator').length === 2 && !this.pc && this.yourSide === 'p1') {
          void this.initRtcOffer();
        }
        break;
      case 'match_start':
        this.handlers.onMatchStart(msg);
        break;
      case 'rtc_signal':
        void this.handleRtcSignal(msg.payload.kind, msg.payload.data);
        break;
      case 'relay_packet':
        try {
          this.handlers.onPacket(fromBase64(msg.dataB64));
        } catch {
          // Ignore malformed base64
        }
        break;
      case 'peer_left':
        this.cleanupRtc();
        this.handlers.onPeerLeft();
        break;
    }
  }

  private createPeerConnection(): RTCPeerConnection | null {
    if (typeof RTCPeerConnection === 'undefined') return null;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendJson({
          type: 'rtc_signal',
          payload: { kind: 'ice', data: JSON.stringify(ev.candidate) },
        });
      }
    };
    pc.ondatachannel = (ev) => {
      this.wireDataChannel(ev.channel);
    };
    this.pc = pc;
    return pc;
  }

  private wireDataChannel(ch: RTCDataChannel): void {
    ch.binaryType = 'arraybuffer';
    ch.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        this.handlers.onPacket(new Uint8Array(ev.data));
      }
    };
    this.dc = ch;
  }

  private async initRtcOffer(): Promise<void> {
    const pc = this.createPeerConnection();
    if (!pc) return;
    try {
      const ch = pc.createDataChannel('amigos-input', { ordered: false, maxRetransmits: 0 });
      this.wireDataChannel(ch);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendJson({
        type: 'rtc_signal',
        payload: { kind: 'offer', data: JSON.stringify(offer) },
      });
    } catch {
      this.cleanupRtc();
    }
  }

  private async handleRtcSignal(kind: 'offer' | 'answer' | 'ice', data: string): Promise<void> {
    try {
      if (kind === 'offer') {
        const pc = this.pc ?? this.createPeerConnection();
        if (!pc) return;
        const offer = JSON.parse(data) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(offer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendJson({
          type: 'rtc_signal',
          payload: { kind: 'answer', data: JSON.stringify(answer) },
        });
      } else if (kind === 'answer' && this.pc) {
        const answer = JSON.parse(data) as RTCSessionDescriptionInit;
        await this.pc.setRemoteDescription(answer);
      } else if (kind === 'ice' && this.pc) {
        const cand = JSON.parse(data) as RTCIceCandidateInit;
        await this.pc.addIceCandidate(cand);
      }
    } catch {
      // Fallback to WebSocket relay remains active
    }
  }

  private cleanupRtc(): void {
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        // Ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }
  }
}
