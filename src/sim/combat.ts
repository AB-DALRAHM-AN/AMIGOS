import {
  ARENA_MAX_X,
  ARENA_MIN_X,
  COMBO_SCALING_STEP,
  CORNER_THRESHOLD,
  COUNTER_DMG_MULT,
  CRITICAL_RAGE_RATIO,
  GROUND_Y,
  GUARD_CRUSH_FRAMES,
  MIN_COMBO_SCALING,
  NORMAL_BLOCK_CHIP_MULT,
  PARRY_FLASH_FRAMES,
  PARRY_METER_GAIN,
  PARRY_STUN_FRAMES,
  RAGE_DMG_MULT,
} from '../config/constants';
import type {
  ChairSim,
  CharacterId,
  FrameDataSnapshot,
  GameMode,
  HitLevel,
  MatchState,
  MoveDef,
  PlayerSide,
  SimEvent,
  TrainingConfig,
  VfxKey,
  WorldBox,
} from '../types/game';
import type { SeededRng } from './determinism';
import type { FighterSim } from './fighter';

export interface SimContext {
  readonly gameMode: GameMode;
  readonly matchState: MatchState;
  readonly trainingConfig: TrainingConfig;
  readonly rng: SeededRng;
  firstAttackDone: boolean;
  hitstopFrames: number;
  shakeFrames: number;
  chair: ChairSim | null;
  emit(event: SimEvent): void;
  spawnVfx(
    texKey: VfxKey,
    x: number,
    y: number,
    vx: number,
    vy: number,
    scale: number,
    life: number,
    ownerSide: PlayerSide | null,
    dmg?: number,
    spin?: number,
    grav?: number,
    kd?: boolean,
    paintHit?: boolean,
    meterDrain?: number,
    chipDmg?: number,
    guardDmg?: number,
    hitstunFrames?: number,
    blockstunFrames?: number,
    hitLevel?: HitLevel
  ): void;
  spawnHitSpark(x: number, y: number, color?: number, count?: number): void;
  triggerKo(atk: FighterSim, def: FighterSim): void;
}

const SPECIAL1_HIT_NOTICE: Record<CharacterId, string> = {
  abdelrahman: 'إيه الإيد دي! BIG HAND!',
  ali: '📢 200dB BLAST!',
  salah: '✨ CHARISMA HIT!',
  tamer: '📋 AUDITED! -15% METER!',
};

export function boxesOverlap(a: WorldBox, b: WorldBox): boolean {
  return Math.abs(a.x - b.x) < a.halfW + b.halfW && Math.abs(a.y - b.y) < a.halfH + b.halfH;
}

export function checkMoveHit(ctx: SimContext, atk: FighterSim, def: FighterSim, move: MoveDef): boolean {
  const hitbox = atk.getActiveHitbox();
  if (!hitbox) return false;

  if (ctx.chair && !ctx.chair.kicked && move.hitLevel !== 'throw') {
    const chairBox: WorldBox = { x: ctx.chair.x, y: ctx.chair.y, halfW: 0.45, halfH: 0.45, kind: 'hurtbox' };
    if (boxesOverlap(hitbox, chairBox)) {
      ctx.chair.kicked = true;
      ctx.chair.vx = atk.facing * 6.8;
      ctx.chair.vy = 2.4;
      ctx.chair.ownerSide = atk.side;
      ctx.emit({ type: 'sfx', sound: 'clang' });
      ctx.emit({ type: 'notice', side: atk.side, text: '🪑 كرسي القهوة! CHAIR SHOT!' });
    }
  }

  const hurtbox = def.getHurtbox();
  if (!boxesOverlap(hitbox, hurtbox)) return false;

  applyMoveHit(ctx, atk, def, move, false);
  return true;
}

export type HitOutcome = 'ignored' | 'parried' | 'blocked' | 'tech' | 'armor' | 'hit';

export function applyMoveHit(
  ctx: SimContext,
  atk: FighterSim,
  def: FighterSim,
  move: MoveDef,
  unblockable: boolean,
  meterDrain = 0
): HitOutcome {
  if (def.invulnFrames > 0 || ctx.matchState !== 'fighting') return 'ignored';

  const hitX = (atk.x + def.x) * 0.5 + atk.facing * 0.2;
  const hitY = def.y + 1.2;

  if (move.hitLevel === 'throw') {
    if (def.y > GROUND_Y + 0.08 || def.state === 'hit' || def.state === 'blockstun' || def.state === 'knockdown') {
      return 'ignored';
    }
    if (def.throwTechFrames > 0 || def.state === 'grab') {
      atk.vx = -atk.facing * 3.0;
      def.vx = atk.facing * 3.0;
      atk.setState('throw_tech', true);
      def.setState('throw_tech', true);
      ctx.hitstopFrames = 8;
      ctx.shakeFrames = Math.max(ctx.shakeFrames, 8);
      ctx.emit({ type: 'sfx', sound: 'throwTech' });
      ctx.spawnHitSpark(hitX, hitY, 0x38bdf8, 12);
      ctx.emit({ type: 'notice', side: def.side, text: '⚡ THROW TECH!' });
      emitFrameData(ctx, atk, move, 'tech', 0, 100);
      return 'tech';
    }

    const dmg = Math.max(1, Math.round(move.damage * (atk.isAngry() ? RAGE_DMG_MULT : 1)));
    applyFinalDamage(ctx, atk, def, dmg, move.pushback, true, move.launchVy, move.hitstun, move, 'hit', 100, meterDrain);
    ctx.emit({ type: 'sfx', sound: 'grab' });
    ctx.emit({ type: 'notice', side: atk.side, text: '💥 GRABBED!' });
    return 'hit';
  }

  const isGuardPossible =
    !unblockable &&
    def.state !== 'guard_crush' &&
    def.facing !== atk.facing &&
    (def.state === 'guard' || def.state === 'blockstun');

  const blockSucceeded =
    isGuardPossible &&
    (move.hitLevel === 'mid' ||
      move.hitLevel === 'high' ||
      (move.hitLevel === 'overhead' && !def.crouchGuarding) ||
      (move.hitLevel === 'low' && def.crouchGuarding));

  const isPerfectParry =
    blockSucceeded && def.guardHeldFrames <= def.archetype.parryWindowFrames;

  if (isPerfectParry) {
    def.parryFlashFrames = PARRY_FLASH_FRAMES;
    def.meter = Math.min(100, def.meter + PARRY_METER_GAIN);
    def.vx = -atk.facing * 0.35;
    atk.stunFrames = PARRY_STUN_FRAMES;
    atk.setState('hit', true);
    atk.vx = -atk.facing * 2.4;
    ctx.hitstopFrames = 5;
    ctx.shakeFrames = Math.max(ctx.shakeFrames, 8);
    ctx.emit({ type: 'sfx', sound: 'parry' });
    ctx.spawnHitSpark(hitX, hitY, 0xfde047, 14);
    ctx.spawnHitSpark(hitX, hitY, 0xffffff, 6);
    ctx.emit({ type: 'notice', side: def.side, text: '✨ يا عم روح! PERFECT PARRY!' });
    emitFrameData(ctx, atk, move, 'parry', 0, 100);
    ctx.emit({ type: 'hudDirty' });
    return 'parried';
  }

  if (blockSucceeded) {
    const paintChipMult =
      atk.charId === 'ali' && def.paintFrames > 0 ? atk.archetype.paintChipBonus : 1.0;
    const chip = Math.max(1, Math.round(move.chipDamage * paintChipMult));
    def.hp = Math.max(1, def.hp - chip);
    applyPushback(atk, def, move.pushback * 0.55);
    atk.meter = Math.min(100, atk.meter + move.meterGainBlock);
    def.meter = Math.min(100, def.meter + Math.max(4, move.meterGainBlock + 2));
    if (meterDrain > 0) {
      def.meter = Math.max(0, def.meter - Math.round(meterDrain * 0.5));
    }

    def.guardGauge = Math.max(0, def.guardGauge - move.guardDamage * paintChipMult);
    if (def.guardGauge <= 0) {
      def.guardGauge = 100;
      def.guardCrushFrames = GUARD_CRUSH_FRAMES;
      def.setState('guard_crush', true);
      ctx.hitstopFrames = 10;
      ctx.shakeFrames = Math.max(ctx.shakeFrames, 14);
      ctx.emit({ type: 'sfx', sound: 'guardCrush' });
      ctx.spawnHitSpark(hitX, hitY, 0xef4444, 16);
      ctx.emit({ type: 'notice', side: atk.side, text: '🛡️💥 GUARD CRUSH!' });
    } else {
      def.blockstunFrames = move.blockstun;
      def.setState('blockstun', true);
      ctx.hitstopFrames = Math.max(2, Math.floor(move.hitstop * 0.65));
      ctx.emit({ type: 'sfx', sound: 'block' });
      ctx.spawnHitSpark(hitX, hitY, 0x38bdf8, 5);
    }

    emitFrameData(ctx, atk, move, 'block', 0, 100);
    ctx.emit({ type: 'hudDirty' });
    return 'blocked';
  }

  if (def.armorHitsLeft > 0 && move.id !== 'ultimate') {
    def.armorHitsLeft--;
    const absorbedDmg = Math.max(1, Math.round(move.damage * 0.4));
    def.hp = Math.max(1, def.hp - absorbedDmg);
    def.flashFrames = 6;
    ctx.hitstopFrames = 4;
    ctx.emit({ type: 'sfx', sound: 'armor' });
    ctx.spawnHitSpark(hitX, hitY, 0xf97316, 10);
    ctx.emit({ type: 'notice', side: def.side, text: '💪 SUPER ARMOR!' });
    ctx.emit({ type: 'hudDirty' });
    return 'armor';
  }

  const forcedCounter = ctx.gameMode === 'training' && ctx.trainingConfig.forceCounterHit;
  const isCounter =
    forcedCounter ||
    ['light', 'heavy', 'crouch_light', 'crouch_heavy', 'command_overhead', 'special1', 'special2', 'asab_heal', 'grab_whiff'].includes(
      def.state
    );

  const scaling = Math.max(MIN_COMBO_SCALING, 1 - atk.comboCount * COMBO_SCALING_STEP);
  let dmg = move.damage * scaling;
  if (!ctx.firstAttackDone) {
    ctx.firstAttackDone = true;
    atk.meter = Math.min(100, atk.meter + 10);
    ctx.emit({ type: 'notice', side: atk.side, text: 'أول ضربة! FIRST ATTACK' });
  } else if (isCounter) {
    dmg *= COUNTER_DMG_MULT;
    ctx.emit({ type: 'sfx', sound: 'counterHit' });
    ctx.emit({ type: 'notice', side: atk.side, text: 'يا ساتر! COUNTER HIT!' });
  } else if (move.id === 'special1') {
    ctx.emit({ type: 'notice', side: atk.side, text: SPECIAL1_HIT_NOTICE[atk.charId] });
  } else if (move.hitLevel === 'overhead') {
    ctx.emit({ type: 'sfx', sound: 'overhead' });
    ctx.emit({ type: 'notice', side: atk.side, text: '⬇️ OVERHEAD!' });
  } else if (move.hitLevel === 'low') {
    ctx.emit({ type: 'sfx', sound: 'lowHit' });
  }

  if (atk.isAngry()) dmg *= RAGE_DMG_MULT;
  const finalDmg = Math.max(1, Math.round(dmg));
  const hitstunDecay = atk.comboCount >= 5 ? Math.min(10, (atk.comboCount - 4) * 2) : 0;
  const finalHitstun = Math.max(10, move.hitstun - hitstunDecay + (isCounter ? 4 : 0));

  applyFinalDamage(
    ctx,
    atk,
    def,
    finalDmg,
    move.pushback,
    move.knockdown,
    move.launchVy,
    finalHitstun,
    move,
    'hit',
    Math.round(scaling * 100),
    meterDrain
  );

  return 'hit';
}

export function applyRawDamage(
  ctx: SimContext,
  atk: FighterSim,
  def: FighterSim,
  dmg: number,
  knockback: number,
  knockdown: boolean,
  unblockable: boolean,
  hitLevel: HitLevel = 'mid',
  chipMultiplier = NORMAL_BLOCK_CHIP_MULT,
  meterDrain = 0,
  hitstunFrames = 22,
  blockstunFrames = 14,
  guardDamage = 14
): HitOutcome {
  const synthMove: MoveDef = {
    id: 'throw_prop1',
    startup: 6,
    active: 4,
    recovery: 16,
    hitstun: hitstunFrames,
    blockstun: blockstunFrames,
    hitstop: knockdown ? 6 : 4,
    damage: dmg,
    chipDamage: Math.max(1, Math.round(dmg * chipMultiplier)),
    guardDamage,
    meterGainHit: Math.round(dmg * 0.08),
    meterGainBlock: 5,
    pushback: knockback,
    knockdown,
    launchVy: knockdown ? 3.5 : 0,
    hitLevel,
    cancelInto: [],
    hitbox: { offsetX: 0, offsetY: 0, halfW: 0.5, halfH: 0.5 },
  };
  return applyMoveHit(ctx, atk, def, synthMove, unblockable, meterDrain);
}

function applyPushback(atk: FighterSim, def: FighterSim, pushback: number): void {
  const pushedLeftCorner = atk.facing < 0 && def.x <= ARENA_MIN_X + CORNER_THRESHOLD;
  const pushedRightCorner = atk.facing > 0 && def.x >= ARENA_MAX_X - CORNER_THRESHOLD;
  if (pushedLeftCorner || pushedRightCorner) {
    atk.vx = -atk.facing * pushback * 0.72;
    def.vx = atk.facing * pushback * 0.25;
  } else {
    def.vx = atk.facing * pushback;
  }
}

function applyFinalDamage(
  ctx: SimContext,
  atk: FighterSim,
  def: FighterSim,
  finalDmg: number,
  pushback: number,
  knockdown: boolean,
  launchVy: number,
  hitstunFrames: number,
  move: MoveDef,
  outcome: 'hit',
  scalingPct: number,
  meterDrain: number
): void {
  const hitX = (atk.x + def.x) * 0.5 + atk.facing * 0.2;
  const hitY = def.y + 1.25;

  if (meterDrain > 0) {
    def.meter = Math.max(0, def.meter - meterDrain);
  }

  const prevHp = def.hp;
  def.hp = Math.max(0, def.hp - finalDmg);
  if (prevHp > def.maxHp * CRITICAL_RAGE_RATIO && def.hp > 0 && def.hp <= def.maxHp * CRITICAL_RAGE_RATIO) {
    ctx.emit({ type: 'sfx', sound: 'rage' });
    ctx.emit({ type: 'notice', side: def.side, text: '😡 CRITICAL RAGE! +25% DMG' });
  }

  applyPushback(atk, def, pushback);
  def.flashFrames = 8;
  atk.meter = Math.min(100, atk.meter + move.meterGainHit);
  def.meter = Math.min(100, def.meter + Math.max(4, Math.round(move.meterGainHit * 0.75)));
  atk.comboCount++;
  atk.comboDamage += finalDmg;
  atk.lastHitConnected = true;

  if (atk.comboCount === 3) {
    ctx.emit({ type: 'notice', side: atk.side, text: 'إيه الحلاوة دي! 3 HIT!' });
  } else if (atk.comboCount >= 4) {
    ctx.emit({ type: 'notice', side: atk.side, text: 'بهدلته! MONSTER COMBO!' });
  }

  ctx.spawnHitSpark(hitX, hitY, knockdown ? 0xf97316 : 0xfde047, knockdown ? 12 : 7);
  ctx.hitstopFrames = move.hitstop;
  ctx.shakeFrames = Math.max(ctx.shakeFrames, knockdown ? 13 : 5);

  const isTagMode = ctx.gameMode === 'tag-2v2' || ctx.gameMode === 'tag-2v2-2p';
  if (def.hp <= 0) {
    if (isTagMode && def.partnerHp > 0) {
      def.hp = def.partnerHp;
      def.partnerHp = 0;
      def.activeIdx = 1 - def.activeIdx;
      def.applyChar(def.team[def.activeIdx].charId);
      def.invulnFrames = 54;
      def.vy = 3.2;
      ctx.emit({ type: 'sfx', sound: 'tagSwap' });
      ctx.emit({
        type: 'notice',
        side: def.side,
        text: `🔄 ${def.team[def.activeIdx].name.split(' ')[0]} TAGS IN!`,
      });
    } else if (ctx.gameMode === 'training') {
      def.hp = 1;
      def.vy = Math.max(3.2, launchVy);
      def.setState('knockdown', true);
    } else {
      ctx.triggerKo(atk, def);
    }
  } else if (knockdown) {
    def.vy = Math.max(3.2, launchVy);
    def.setState('knockdown', true);
  } else {
    def.hitstunFrames = hitstunFrames;
    def.setState('hit', true);
  }

  emitFrameData(ctx, atk, move, outcome, atk.comboDamage, scalingPct);
  ctx.emit({ type: 'hudDirty' });
}

function emitFrameData(
  ctx: SimContext,
  atk: FighterSim,
  move: MoveDef,
  outcome: 'hit' | 'block' | 'parry' | 'tech',
  comboDamage: number,
  scalingPct: number
): void {
  const totalMoveFrames = move.startup + move.active + move.recovery;
  const remainingRecovery = Math.max(0, totalMoveFrames - atk.stateFrame);
  const targetStun =
    outcome === 'hit'
      ? move.hitstun
      : outcome === 'block'
        ? move.blockstun
        : outcome === 'parry'
          ? -PARRY_STUN_FRAMES
          : 0;
  const advantage = targetStun - remainingRecovery;

  const data: FrameDataSnapshot = {
    moveId: move.id,
    attackerSide: atk.side,
    startup: move.startup,
    active: move.active,
    recovery: move.recovery,
    advantage,
    hitLevel: move.hitLevel,
    outcome,
    comboDamage,
    scalingPct,
  };
  ctx.emit({ type: 'frameData', data });
}
