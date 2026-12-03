import type { FighterSnapshot, GameSnapshot, ProjectileSim } from '../types/game';
import { fnv1aHash, quantize } from './determinism';
import type { GameEngine } from './engine';
import type { FighterSim } from './fighter';

function captureFighter(f: FighterSim): FighterSnapshot {
  return {
    charId: f.charId,
    x: f.x,
    y: f.y,
    vx: f.vx,
    vy: f.vy,
    facing: f.facing,
    hp: f.hp,
    maxHp: f.maxHp,
    guardGauge: f.guardGauge,
    meter: f.meter,
    rounds: f.rounds,
    state: f.state,
    stateFrame: f.stateFrame,
    animFrame: f.animFrame,
    activeMoveId: f.activeMoveId,
    attackHasHit: f.attackHasHit,
    lastHitConnected: f.lastHitConnected,
    comboCount: f.comboCount,
    comboDamage: f.comboDamage,
    invulnFrames: f.invulnFrames,
    hitstunFrames: f.hitstunFrames,
    blockstunFrames: f.blockstunFrames,
    guardCrushFrames: f.guardCrushFrames,
    flashFrames: f.flashFrames,
    parryFlashFrames: f.parryFlashFrames,
    stunFrames: f.stunFrames,
    guardHeldFrames: f.guardHeldFrames,
    prevGuard: f.prevGuard,
    throwTechFrames: f.throwTechFrames,
    armorHitsLeft: f.armorHitsLeft,
    doubleJumpUsed: f.doubleJumpUsed,
    prevInputMask: f.prevInputMask,
    lastDirTap: f.lastDirTap,
    dirTapTimer: f.dirTapTimer,
    bufferedAction: f.bufferedAction,
    bufferFrames: f.bufferFrames,
    sp1CdFrames: f.sp1CdFrames,
    sp2CdFrames: f.sp2CdFrames,
    dbCdFrames: f.dbCdFrames,
    ltCdFrames: f.ltCdFrames,
    pendingThrow: f.pendingThrow,
    angryFrames: f.angryFrames,
    rageUsedThisRound: f.rageUsedThisRound,
    rageParticleAcc: f.rageParticleAcc,
    ultUsedThisRound: f.ultUsedThisRound,
    asabUsedThisRound: f.asabUsedThisRound,
    asabHealApplied: f.asabHealApplied,
    speedBoostFrames: f.speedBoostFrames,
    paintFrames: f.paintFrames,
    paintDropAcc: f.paintDropAcc,
    tagCdFrames: f.tagCdFrames,
    partnerHp: f.partnerHp,
    activeIdx: f.activeIdx,
    team: [
      { ...f.team[0] },
      { ...f.team[1] },
    ],
  };
}

function restoreFighter(f: FighterSim, s: FighterSnapshot): void {
  f.applyChar(s.charId);
  f.x = s.x;
  f.y = s.y;
  f.vx = s.vx;
  f.vy = s.vy;
  f.facing = s.facing;
  f.hp = s.hp;
  f.maxHp = s.maxHp;
  f.guardGauge = s.guardGauge;
  f.meter = s.meter;
  f.rounds = s.rounds;
  f.state = s.state;
  f.stateFrame = s.stateFrame;
  f.animFrame = s.animFrame;
  f.activeMoveId = s.activeMoveId;
  f.attackHasHit = s.attackHasHit;
  f.lastHitConnected = s.lastHitConnected;
  f.comboCount = s.comboCount;
  f.comboDamage = s.comboDamage;
  f.invulnFrames = s.invulnFrames;
  f.hitstunFrames = s.hitstunFrames;
  f.blockstunFrames = s.blockstunFrames;
  f.guardCrushFrames = s.guardCrushFrames;
  f.flashFrames = s.flashFrames;
  f.parryFlashFrames = s.parryFlashFrames;
  f.stunFrames = s.stunFrames;
  f.guardHeldFrames = s.guardHeldFrames;
  f.prevGuard = s.prevGuard;
  f.throwTechFrames = s.throwTechFrames;
  f.armorHitsLeft = s.armorHitsLeft;
  f.doubleJumpUsed = s.doubleJumpUsed;
  f.prevInputMask = s.prevInputMask;
  f.lastDirTap = s.lastDirTap;
  f.dirTapTimer = s.dirTapTimer;
  f.bufferedAction = s.bufferedAction;
  f.bufferFrames = s.bufferFrames;
  f.sp1CdFrames = s.sp1CdFrames;
  f.sp2CdFrames = s.sp2CdFrames;
  f.dbCdFrames = s.dbCdFrames;
  f.ltCdFrames = s.ltCdFrames;
  f.pendingThrow = s.pendingThrow;
  f.angryFrames = s.angryFrames;
  f.rageUsedThisRound = s.rageUsedThisRound;
  f.rageParticleAcc = s.rageParticleAcc;
  f.ultUsedThisRound = s.ultUsedThisRound;
  f.asabUsedThisRound = s.asabUsedThisRound;
  f.asabHealApplied = s.asabHealApplied;
  f.speedBoostFrames = s.speedBoostFrames;
  f.paintFrames = s.paintFrames;
  f.paintDropAcc = s.paintDropAcc;
  f.tagCdFrames = s.tagCdFrames;
  f.partnerHp = s.partnerHp;
  f.activeIdx = s.activeIdx;
  f.team = [
    { ...s.team[0] },
    { ...s.team[1] },
  ];
}

function cloneProj(p: ProjectileSim): ProjectileSim {
  return { ...p };
}

export function saveSnapshot(engine: GameEngine): GameSnapshot {
  return {
    frame: engine.frame,
    rngState: engine.rng.getState(),
    matchState: engine.matchState,
    roundNum: engine.roundNum,
    roundTimerFrames: engine.roundTimerFrames,
    introFrames: engine.introFrames,
    roundOverFrames: engine.roundOverFrames,
    firstAttackDone: engine.firstAttackDone,
    hitstopFrames: engine.hitstopFrames,
    shakeFrames: engine.shakeFrames,
    p1: captureFighter(engine.p1),
    p2: captureFighter(engine.p2),
    projectiles: engine.projectiles.map(cloneProj),
    nextProjId: engine.nextProjId,
    chair: engine.chair ? { ...engine.chair } : null,
    clashState: engine.clashState ? { ...engine.clashState } : null,
    koDrama: engine.koDrama ? { ...engine.koDrama } : null,
  };
}

export function loadSnapshot(engine: GameEngine, snap: GameSnapshot): void {
  engine.frame = snap.frame;
  engine.rng.setState(snap.rngState);
  engine.matchState = snap.matchState;
  engine.roundNum = snap.roundNum;
  engine.roundTimerFrames = snap.roundTimerFrames;
  engine.introFrames = snap.introFrames;
  engine.roundOverFrames = snap.roundOverFrames;
  engine.firstAttackDone = snap.firstAttackDone;
  engine.hitstopFrames = snap.hitstopFrames;
  engine.shakeFrames = snap.shakeFrames;
  restoreFighter(engine.p1, snap.p1);
  restoreFighter(engine.p2, snap.p2);
  engine.projectiles.length = 0;
  for (const p of snap.projectiles) {
    engine.projectiles.push(cloneProj(p));
  }
  engine.nextProjId = snap.nextProjId;
  engine.chair = snap.chair ? { ...snap.chair } : null;
  engine.clashState = snap.clashState ? { ...snap.clashState } : null;
  engine.koDrama = snap.koDrama ? { ...snap.koDrama } : null;
}

export function computeStateHash(engine: GameEngine): number {
  const vals: number[] = [
    engine.frame,
    engine.rng.getState(),
    engine.roundNum,
    engine.roundTimerFrames,
    engine.hitstopFrames,
    quantize(engine.p1.x),
    quantize(engine.p1.y),
    quantize(engine.p1.vx),
    quantize(engine.p1.vy),
    engine.p1.hp,
    engine.p1.meter,
    quantize(engine.p1.guardGauge, 100),
    engine.p1.stateFrame,
    engine.p1.rounds,
    engine.p1.comboCount,
    quantize(engine.p2.x),
    quantize(engine.p2.y),
    quantize(engine.p2.vx),
    quantize(engine.p2.vy),
    engine.p2.hp,
    engine.p2.meter,
    quantize(engine.p2.guardGauge, 100),
    engine.p2.stateFrame,
    engine.p2.rounds,
    engine.p2.comboCount,
    engine.projectiles.length,
  ];
  for (const p of engine.projectiles) {
    vals.push(p.id, quantize(p.x), quantize(p.y), quantize(p.life), p.hit ? 1 : 0);
  }
  return fnv1aHash(vals);
}
