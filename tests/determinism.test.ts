import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/sim/engine';
import { InputBit } from '../src/sim/inputCodec';
import { computeStateHash, loadSnapshot, saveSnapshot } from '../src/sim/snapshot';

function runSequence(seed: number, frames: readonly (readonly [number, number])[]): number[] {
  const engine = new GameEngine();
  engine.setMode('2p');
  engine.selectFighter('p1', 'tamer');
  engine.selectFighter('p2', 'salah');
  engine.prepareNewMatch(seed);
  engine.startRound();
  engine.matchState = 'fighting';

  const hashes: number[] = [];
  for (const [p1, p2] of frames) {
    engine.stepFrame(p1, p2);
    hashes.push(computeStateHash(engine));
  }
  return hashes;
}

describe('Deterministic 60Hz Engine & Snapshot Rollback Equivalence', () => {
  it('produces identical state hashes across independent runs with same seed and inputs', () => {
    const seq: [number, number][] = [];
    for (let i = 0; i < 180; i++) {
      const p1 = i < 20 ? InputBit.RIGHT : i === 25 ? InputBit.LIGHT : i === 32 ? InputBit.HEAVY : 0;
      const p2 = i < 15 ? InputBit.LEFT : i >= 24 && i <= 40 ? InputBit.GUARD : 0;
      seq.push([p1, p2]);
    }
    const runA = runSequence(1234567, seq);
    const runB = runSequence(1234567, seq);
    expect(runA).toEqual(runB);
  });

  it('restoring a saved snapshot and re-simulating yields byte-identical hash', () => {
    const engine = new GameEngine();
    engine.setMode('2p');
    engine.selectFighter('p1', 'ali');
    engine.selectFighter('p2', 'abdelrahman');
    engine.prepareNewMatch(998877);
    engine.startRound();
    engine.matchState = 'fighting';

    const inputs: [number, number][] = [];
    for (let i = 0; i < 90; i++) {
      inputs.push([
        i % 15 === 0 ? InputBit.LIGHT : InputBit.RIGHT,
        i % 20 === 0 ? InputBit.PROP1 : InputBit.LEFT,
      ]);
    }

    for (let i = 0; i < 60; i++) {
      engine.stepFrame(inputs[i][0], inputs[i][1]);
    }

    const snap60 = saveSnapshot(engine);
    for (let i = 60; i < 90; i++) {
      engine.stepFrame(inputs[i][0], inputs[i][1]);
    }
    const forwardHash = computeStateHash(engine);

    loadSnapshot(engine, snap60);
    for (let i = 60; i < 90; i++) {
      engine.stepFrame(inputs[i][0], inputs[i][1]);
    }
    const rollbackHash = computeStateHash(engine);

    expect(rollbackHash).toBe(forwardHash);
  });
});
