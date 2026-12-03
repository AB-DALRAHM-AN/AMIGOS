import { describe, expect, it } from 'vitest';
import { decodePacket, encodeHashPacket, encodeInputPacket, encodePingPacket, PacketType } from '../src/netcode/packet';
import { RollbackManager } from '../src/netcode/rollbackManager';
import { GameEngine } from '../src/sim/engine';
import { InputBit } from '../src/sim/inputCodec';
import { parseReplayJson } from '../src/sim/replay';
import { computeStateHash } from '../src/sim/snapshot';

describe('Rollback Netcode, Packet Codec & Replay Validation', () => {
  it('encodes and decodes input, ping, and hash packets cleanly', () => {
    const inPkt = encodeInputPacket(42, [InputBit.RIGHT, InputBit.LIGHT | InputBit.GUARD, 0]);
    const decodedIn = decodePacket(inPkt);
    expect(decodedIn).toEqual({
      type: PacketType.INPUT,
      startFrame: 42,
      inputs: [InputBit.RIGHT, InputBit.LIGHT | InputBit.GUARD, 0],
    });

    const ping = encodePingPacket(PacketType.PING, 7, 123456.5);
    expect(decodePacket(ping)).toEqual({ type: PacketType.PING, seq: 7, sentAtMs: 123456.5 });

    const hash = encodeHashPacket(60, 0xdeadbeef);
    expect(decodePacket(hash)).toEqual({ type: PacketType.HASH, frame: 60, hash: 0xdeadbeef });
  });

  it('converges to exact authoritative state after remote misprediction rollback', () => {
    // Ground-truth engine running both players' true inputs
    const auth = new GameEngine();
    auth.setMode('online');
    auth.prepareNewMatch(555);
    auth.startRound();
    auth.matchState = 'fighting';

    const p1Engine = new GameEngine();
    p1Engine.setMode('online');
    p1Engine.prepareNewMatch(555);
    p1Engine.startRound();
    p1Engine.matchState = 'fighting';

    const rb = new RollbackManager(p1Engine, 'p1', 0);

    // P1 runs 5 frames predicting P2 is idle (0), while P2 actually walked left & jabbed
    const p1Seq = [InputBit.RIGHT, InputBit.RIGHT, InputBit.LIGHT, 0, 0];
    const p2TrueSeq = [InputBit.LEFT, InputBit.LEFT, InputBit.HEAVY, 0, 0];

    for (let f = 0; f < 5; iOrF(f), f++) {
      rb.tickFrame(p1Seq[f]);
      auth.stepFrame(p1Seq[f], p2TrueSeq[f]);
    }
    function iOrF(_: number): void {}

    // Before correction, P1 and auth diverge
    expect(computeStateHash(p1Engine)).not.toBe(computeStateHash(auth));

    // Late packet arrives with P2's true inputs for frames 0..4 -> triggers rollback & convergence!
    rb.onRemoteInputs(0, p2TrueSeq);

    expect(rb.getStats().rollbackFrames).toBeGreaterThan(0);
    expect(computeStateHash(p1Engine)).toBe(computeStateHash(auth));
  });

  it('validates replay JSON via Zod and rejects malformed payloads', () => {
    const valid = JSON.stringify({
      version: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      seed: 123,
      p1Char: 'tamer',
      p2Char: 'salah',
      stageIdx: 0,
      ruleset: 'classic',
      partyMods: { bighead: false, sudden: false, turbo: false },
      winnerSide: 'p1',
      frames: [[0, 0], [InputBit.LIGHT, 0]],
    });
    expect(parseReplayJson(valid)).not.toBeNull();
    expect(parseReplayJson('{"version":1,"p1Char":"hacker"}')).toBeNull();
  });
});
