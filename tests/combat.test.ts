import { describe, expect, it } from 'vitest';
import { ARENA_MAX_X } from '../src/config/constants';
import { GameEngine } from '../src/sim/engine';
import { InputBit } from '../src/sim/inputCodec';

function setupFight(p1Char: 'abdelrahman' | 'ali' | 'salah' | 'tamer', p2Char: 'abdelrahman' | 'ali' | 'salah' | 'tamer'): GameEngine {
  const engine = new GameEngine();
  engine.setMode('2p');
  engine.selectFighter('p1', p1Char);
  engine.selectFighter('p2', p2Char);
  engine.prepareNewMatch(42);
  engine.startRound();
  engine.matchState = 'fighting';
  engine.p1.x = -0.5;
  engine.p2.x = 0.5;
  return engine;
}

describe('AAA Combat Rules & Archetypes', () => {
  it('enforces high/low/overhead blocking rules', () => {
    const eng = setupFight('ali', 'abdelrahman');
    const startHp = eng.p2.hp;

    // P1 performs crouch light (LOW) while P2 stand-guards (no DOWN) -> must hit cleanly!
    eng.stepFrame(InputBit.DOWN | InputBit.LIGHT, InputBit.GUARD);
    for (let i = 0; i < 15; i++) {
      eng.stepFrame(0, InputBit.GUARD);
    }
    expect(eng.p2.hp).toBeLessThan(startHp - 15);

    // Reset both fighters cleanly, P2 crouch-guards (DOWN + GUARD), P1 does 6H command overhead -> must hit!
    eng.p1.setState('idle', true);
    eng.p1.vx = 0;
    eng.p2.hp = eng.p2.maxHp;
    eng.p2.hitstunFrames = 0;
    eng.p2.blockstunFrames = 0;
    eng.p2.setState('idle', true);
    eng.p1.x = -0.5;
    eng.p2.x = 0.45;
    const hpBeforeOverhead = eng.p2.hp;

    eng.stepFrame(InputBit.RIGHT | InputBit.HEAVY, InputBit.DOWN | InputBit.GUARD);
    for (let i = 0; i < 30; i++) {
      eng.stepFrame(0, InputBit.DOWN | InputBit.GUARD);
    }
    expect(eng.p2.hp).toBeLessThan(hpBeforeOverhead - 30);
  });

  it('supports Universal Grab beating guard and Throw Tech when both grab', () => {
    const eng = setupFight('tamer', 'abdelrahman');
    const hpBefore = eng.p2.hp;

    // P1 grabs guarding P2
    eng.stepFrame(InputBit.GRAB, InputBit.GUARD);
    for (let i = 0; i < 10; i++) {
      eng.stepFrame(0, InputBit.GUARD);
    }
    expect(eng.p2.hp).toBeLessThan(hpBefore);

    // Both grab simultaneously -> Throw Tech!
    const engTech = setupFight('tamer', 'abdelrahman');
    const p1Hp = engTech.p1.hp;
    const p2Hp = engTech.p2.hp;
    engTech.stepFrame(InputBit.GRAB, InputBit.GRAB);
    for (let i = 0; i < 10; i++) {
      engTech.stepFrame(0, 0);
    }
    expect(engTech.p1.hp).toBe(p1Hp);
    expect(engTech.p2.hp).toBe(p2Hp);
  });

  it('triggers Salah 1-hit Super Armor on Heavy and Tamer extended parry window', () => {
    const eng = setupFight('abdelrahman', 'salah');
    // Salah starts standing heavy -> gains 1 armor hit; Abdo jabs him during startup
    eng.stepFrame(0, InputBit.HEAVY);
    eng.stepFrame(InputBit.LIGHT, 0);
    for (let i = 0; i < 10; i++) {
      eng.stepFrame(0, 0);
    }
    // Salah should NOT be in hitstun (completed or stayed in heavy)
    expect(eng.p2.state).not.toBe('hit');

    // Tamer extended parry at frame 12 (standard is 11)
    const engParry = setupFight('abdelrahman', 'tamer');
    const hpBefore = engParry.p2.hp;
    // Tamer holds guard for 12 frames before Abdo's light hits
    engParry.stepFrame(InputBit.LIGHT, InputBit.GUARD);
    for (let i = 0; i < 11; i++) {
      engParry.stepFrame(0, InputBit.GUARD);
    }
    expect(engParry.p2.hp).toBe(hpBefore);
    expect(engParry.p2.parryFlashFrames).toBeGreaterThan(0);
  });

  it('transfers pushback to attacker in corner and disables Asab Heal in Sudden Death', () => {
    const eng = setupFight('ali', 'abdelrahman');
    eng.p2.x = ARENA_MAX_X;
    eng.p1.x = ARENA_MAX_X - 0.85;
    const p1Start = eng.p1.x;

    eng.stepFrame(InputBit.HEAVY, 0);
    for (let i = 0; i < 30; i++) {
      eng.stepFrame(0, 0);
    }
    expect(eng.p1.x).toBeLessThan(p1Start);

    // Sudden Death disables Asab Heal
    const engSudden = setupFight('tamer', 'ali');
    engSudden.partyMods.sudden = true;
    engSudden.startRound();
    engSudden.matchState = 'fighting';
    expect(engSudden.p1.hp).toBe(1);
    expect(engSudden.p1.canUse('asab_heal', engSudden.gameMode, engSudden.partyMods)).toBe(false);
    engSudden.stepFrame(InputBit.ASAB, 0);
    for (let i = 0; i < 35; i++) engSudden.stepFrame(0, 0);
    expect(engSudden.p1.hp).toBe(1);
  });
});
