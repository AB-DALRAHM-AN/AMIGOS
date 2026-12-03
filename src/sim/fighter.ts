import {
  ARENA_MAX_X,
  ARENA_MIN_X,
  ASAB_HEAL_FRAMES,
  ASAB_HEAL_RATIO,
  ASAB_HEAL_TRIGGER_FRAME,
  BACK_ROLL_FRAMES,
  BOOST_SPEED,
  BUFFER_WINDOW_FRAMES,
  CRITICAL_RAGE_RATIO,
  DASH_BWD_FRAMES,
  DASH_BWD_INVULN_FRAMES,
  DASH_FWD_FRAMES,
  DEFAULT_TINT,
  DOUBLE_TAP_WINDOW_FRAMES,
  GRAVITY,
  GROUND_Y,
  GUARD_REGEN_PER_FRAME,
  JUMP_HORIZONTAL_SPEED,
  MAX_GUARD_GAUGE,
  PAINT_SLOW_SPEED,
  PUSHBOX_MAX_DY,
  PUSHBOX_MIN_DIST,
  RAGE_DURATION_FRAMES,
  SIM_FPS,
  SP1_CD_FRAMES,
  SP1_COST,
  SP2_CD_FRAMES,
  SP2_COST,
  TAG_CD_FRAMES,
  TAG_INVULN_FRAMES,
  TAG_PARTNER_REGEN_PER_FRAME,
  THROW_DUMBBELL_CD_FRAMES,
  THROW_LAPTOP_CD_FRAMES,
  THROW_TECH_WINDOW_FRAMES,
  ULT_BLOCK_CHIP_MULT,
  ULT_COST,
  ULT_RANGE_X,
  ULT_RANGE_Y,
} from '../config/constants';
import { CHARACTER_MANIFEST } from '../content/manifest';
import { FIGHTER_ARCHETYPES } from '../content/roster';
import type {
  ActionType,
  AnimDef,
  AnimKey,
  CharacterId,
  FighterArchetype,
  FighterInput,
  FighterState,
  GameMode,
  MoveId,
  PartyModifiers,
  PlayerSide,
  RulesetId,
  TeamMember,
  WorldBox,
} from '../types/game';
import { applyRawDamage, checkMoveHit, type SimContext } from './combat';
import { InputBit, justPressed, unpackHoldInput } from './inputCodec';

const BUSY_STATES: readonly FighterState[] = [
  'light',
  'heavy',
  'crouch_light',
  'crouch_heavy',
  'command_overhead',
  'air_light',
  'air_heavy',
  'grab',
  'grab_whiff',
  'grabbed',
  'throw_tech',
  'throw',
  'special1',
  'special2',
  'ultimate',
  'hit',
  'blockstun',
  'guard_crush',
  'capture',
  'knockdown',
  'recover',
  'back_roll',
  'victory',
  'asab_heal',
  'dash_fwd',
  'dash_bwd',
];

const LOOP_STATES: readonly FighterState[] = [
  'idle',
  'angry_idle',
  'walk_fwd',
  'walk_bwd',
  'guard',
  'victory',
  'capture',
];

const MOVE_STATES: readonly FighterState[] = [
  'light',
  'heavy',
  'crouch_light',
  'crouch_heavy',
  'command_overhead',
  'air_light',
  'air_heavy',
  'grab',
  'grab_whiff',
  'throw',
  'special1',
  'special2',
  'ultimate',
];

const VISUAL_ANIM_MAP: Record<FighterState, AnimKey> = {
  idle: 'idle',
  angry_idle: 'angry_idle',
  walk_fwd: 'walk_fwd',
  walk_bwd: 'walk_bwd',
  crouch: 'crouch',
  jump: 'jump',
  guard: 'guard',
  light: 'light',
  heavy: 'heavy',
  throw: 'throw',
  hit: 'hit',
  capture: 'capture',
  knockdown: 'knockdown',
  recover: 'recover',
  victory: 'victory',
  special1: 'special1',
  special2: 'special2',
  ultimate: 'ultimate',
  asab_heal: 'guard',
  dash_fwd: 'walk_fwd',
  dash_bwd: 'walk_bwd',
  blockstun: 'guard',
  guard_crush: 'hit',
  grab: 'throw',
  grab_whiff: 'light',
  grabbed: 'hit',
  throw_tech: 'guard',
  crouch_light: 'light',
  crouch_heavy: 'heavy',
  command_overhead: 'heavy',
  air_light: 'light',
  air_heavy: 'heavy',
  back_roll: 'recover',
};

export class FighterSim {
  readonly side: PlayerSide;
  readonly isP2: boolean;

  charId: CharacterId;
  archetype: FighterArchetype;
  x: number;
  y = GROUND_Y;
  vx = 0;
  vy = 0;
  facing: 1 | -1;
  hp = 1000;
  maxHp = 1000;
  guardGauge = MAX_GUARD_GAUGE;
  meter = 0;
  rounds = 0;

  state: FighterState = 'idle';
  stateFrame = 0;
  animFrame = 0;
  activeMoveId: MoveId | null = null;
  attackHasHit = false;
  lastHitConnected = false;

  comboCount = 0;
  comboDamage = 0;
  invulnFrames = 0;
  hitstunFrames = 0;
  blockstunFrames = 0;
  guardCrushFrames = 0;
  flashFrames = 0;
  parryFlashFrames = 0;
  stunFrames = 0;
  guardHeldFrames = 9999;
  prevGuard = false;
  crouchGuarding = false;
  throwTechFrames = 0;
  armorHitsLeft = 0;
  doubleJumpUsed = false;
  prevInputMask = 0;
  lastDirTap: -1 | 0 | 1 = 0;
  dirTapTimer = 0;

  bufferedAction: ActionType | null = null;
  bufferFrames = 0;

  sp1CdFrames = 0;
  sp2CdFrames = 0;
  dbCdFrames = 0;
  ltCdFrames = 0;
  pendingThrow: 'dumbbell' | 'laptop' | null = null;

  angryFrames = 0;
  rageUsedThisRound = false;
  rageParticleAcc = 0;
  ultUsedThisRound = false;
  asabUsedThisRound = false;
  asabHealApplied = false;
  speedBoostFrames = 0;
  paintFrames = 0;
  paintDropAcc = 0;

  tagCdFrames = 0;
  partnerHp = 1000;
  activeIdx = 0;
  team: [TeamMember, TeamMember];

  constructor(startX: number, facing: 1 | -1, isP2: boolean, charId: CharacterId) {
    this.isP2 = isP2;
    this.side = isP2 ? 'p2' : 'p1';
    this.charId = charId;
    this.archetype = FIGHTER_ARCHETYPES[charId];
    this.maxHp = this.archetype.maxHp;
    this.hp = this.maxHp;
    this.partnerHp = this.maxHp;
    this.x = startX;
    this.facing = facing;
    this.team = isP2
      ? [
          { charId: 'ali', name: CHARACTER_MANIFEST.ali.name, tint: DEFAULT_TINT },
          { charId: 'abdelrahman', name: CHARACTER_MANIFEST.abdelrahman.name, tint: DEFAULT_TINT },
        ]
      : [
          { charId: 'abdelrahman', name: CHARACTER_MANIFEST.abdelrahman.name, tint: DEFAULT_TINT },
          { charId: 'ali', name: CHARACTER_MANIFEST.ali.name, tint: DEFAULT_TINT },
        ];
  }

  resetRound(startX: number, facing: 1 | -1, suddenDeath: boolean): void {
    this.x = startX;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.invulnFrames = 0;
    this.hitstunFrames = 0;
    this.blockstunFrames = 0;
    this.guardCrushFrames = 0;
    this.guardHeldFrames = 9999;
    this.prevGuard = false;
    this.crouchGuarding = false;
    this.parryFlashFrames = 0;
    this.stunFrames = 0;
    this.throwTechFrames = 0;
    this.armorHitsLeft = 0;
    this.doubleJumpUsed = false;
    this.prevInputMask = 0;
    this.lastDirTap = 0;
    this.dirTapTimer = 0;
    this.comboCount = 0;
    this.comboDamage = 0;
    this.attackHasHit = false;
    this.lastHitConnected = false;
    this.activeMoveId = null;
    this.sp1CdFrames = 0;
    this.sp2CdFrames = 0;
    this.dbCdFrames = 0;
    this.ltCdFrames = 0;
    this.pendingThrow = null;
    this.angryFrames = 0;
    this.rageUsedThisRound = false;
    this.rageParticleAcc = 0;
    this.ultUsedThisRound = false;
    this.asabUsedThisRound = false;
    this.asabHealApplied = false;
    this.speedBoostFrames = 0;
    this.paintFrames = 0;
    this.paintDropAcc = 0;
    this.tagCdFrames = 0;
    this.guardGauge = MAX_GUARD_GAUGE;
    this.bufferedAction = null;
    this.bufferFrames = 0;
    this.activeIdx = 0;
    this.applyChar(this.team[0].charId);
    const startHp = suddenDeath ? 1 : this.maxHp;
    const partnerArch = FIGHTER_ARCHETYPES[this.team[1].charId];
    this.hp = startHp;
    this.partnerHp = suddenDeath ? 1 : partnerArch.maxHp;
    this.setState('idle', true);
  }

  isAngry(): boolean {
    return this.angryFrames > 0 || (this.hp > 0 && this.hp <= this.maxHp * CRITICAL_RAGE_RATIO);
  }

  canUse(act: ActionType, gameMode: GameMode, partyMods: PartyModifiers): boolean {
    switch (act) {
      case 'throw_dumbbell':
        return this.dbCdFrames <= 0;
      case 'throw_laptop':
        return this.ltCdFrames <= 0;
      case 'asab_heal':
        return !partyMods.sudden && !this.asabUsedThisRound && this.hp > 0 && this.hp < this.maxHp;
      case 'rage':
        return !this.rageUsedThisRound && this.angryFrames <= 0;
      case 'tag':
        return (gameMode === 'tag-2v2' || gameMode === 'tag-2v2-2p') && this.tagCdFrames <= 0 && this.partnerHp > 0;
      case 'special1':
        return this.meter >= SP1_COST && this.sp1CdFrames <= 0;
      case 'special2':
        return this.meter >= SP2_COST && this.sp2CdFrames <= 0;
      case 'ultimate':
        return this.meter >= ULT_COST && !this.ultUsedThisRound;
      case 'light':
      case 'heavy':
      case 'grab':
      case 'dash':
        return true;
    }
  }

  applyChar(cid: CharacterId): void {
    this.charId = cid;
    this.archetype = FIGHTER_ARCHETYPES[cid];
    this.maxHp = this.archetype.maxHp;
    this.hp = Math.min(this.hp, this.maxHp);
    this.setState(this.state || 'idle', true);
  }

  getVisualAnimKey(state: FighterState = this.state): AnimKey {
    return VISUAL_ANIM_MAP[state] ?? 'idle';
  }

  getAnim(key: FighterState = this.state): AnimDef {
    const bank = CHARACTER_MANIFEST[this.charId].anims;
    return bank[this.getVisualAnimKey(key)] || bank.idle;
  }

  setState(next: FighterState, force = false): void {
    if (!force && this.state === next) return;
    this.state = next;
    this.stateFrame = 0;
    this.animFrame = 0;
    this.attackHasHit = false;
    this.lastHitConnected = false;
    this.armorHitsLeft = 0;

    if (next === 'asab_heal') {
      this.asabHealApplied = false;
    }
    this.activeMoveId = this.mapStateToMoveId(next);
    if (next === 'heavy' && this.archetype.superArmorOnHeavy) {
      this.armorHitsLeft = 1;
    }
  }

  private mapStateToMoveId(state: FighterState): MoveId | null {
    switch (state) {
      case 'light':
        return 'stand_light';
      case 'heavy':
        return 'stand_heavy';
      case 'crouch_light':
        return 'crouch_light';
      case 'crouch_heavy':
        return 'crouch_heavy';
      case 'command_overhead':
        return 'command_overhead';
      case 'air_light':
        return 'air_light';
      case 'air_heavy':
        return 'air_heavy';
      case 'grab':
        return 'grab';
      case 'special1':
        return 'special1';
      case 'special2':
        return 'special2';
      case 'ultimate':
        return 'ultimate';
      default:
        return null;
    }
  }

  isBusy(): boolean {
    return this.stunFrames > 0 || BUSY_STATES.includes(this.state);
  }

  getPushbox(): WorldBox {
    return {
      x: this.x,
      y: this.y + 0.9,
      halfW: PUSHBOX_MIN_DIST * 0.5,
      halfH: PUSHBOX_MAX_DY,
      kind: 'pushbox',
    };
  }

  getHurtbox(): WorldBox {
    const isLow =
      this.state === 'crouch' ||
      this.state === 'crouch_light' ||
      this.state === 'crouch_heavy' ||
      this.state === 'knockdown' ||
      this.state === 'back_roll';
    return isLow
      ? { x: this.x, y: this.y + 0.62, halfW: 0.44, halfH: 0.54, kind: 'hurtbox' }
      : { x: this.x, y: this.y + 1.1, halfW: 0.46, halfH: 0.92, kind: 'hurtbox' };
  }

  getActiveHitbox(): WorldBox | null {
    if (!this.activeMoveId || this.attackHasHit) return null;
    const move = this.archetype.moves[this.activeMoveId];
    if (this.stateFrame < move.startup || this.stateFrame >= move.startup + move.active) {
      return null;
    }
    return {
      x: this.x + this.facing * move.hitbox.offsetX,
      y: this.y + move.hitbox.offsetY,
      halfW: move.hitbox.halfW,
      halfH: move.hitbox.halfH,
      kind: 'hitbox',
    };
  }

  private resolveTargetMove(act: ActionType, inp: FighterInput): MoveId | null {
    const airborne = this.y > GROUND_Y + 0.05;
    if (act === 'light') {
      if (airborne) return 'air_light';
      return inp.down ? 'crouch_light' : 'stand_light';
    }
    if (act === 'heavy') {
      if (airborne) return 'air_heavy';
      if (inp.down) return 'crouch_heavy';
      const holdingForward = (this.facing === 1 && inp.right) || (this.facing === -1 && inp.left);
      return holdingForward ? 'command_overhead' : 'stand_heavy';
    }
    if (act === 'grab') return 'grab';
    if (act === 'special1') return 'special1';
    if (act === 'special2') return 'special2';
    if (act === 'ultimate') return 'ultimate';
    return null;
  }

  private canCancelInto(act: ActionType, inp: FighterInput): boolean {
    if (!this.attackHasHit || !this.lastHitConnected || !this.activeMoveId) return false;
    const currentMove = this.archetype.moves[this.activeMoveId];
    const targetMove = this.resolveTargetMove(act, inp);
    if (!targetMove) return false;
    return currentMove.cancelInto.includes(targetMove);
  }

  tryAction(
    ctx: SimContext,
    act: ActionType,
    partyMods: PartyModifiers,
    inp: FighterInput = { left: false, right: false, up: false, down: false, guard: false }
  ): boolean {
    const airborne = this.y > GROUND_Y + 0.05;
    const isAirAttack = airborne && (act === 'light' || act === 'heavy');
    const canCancel = this.canCancelInto(act, inp);

    if ((this.isBusy() && !canCancel) || (airborne && !isAirAttack)) {
      if (this.canUse(act, ctx.gameMode, partyMods)) {
        this.bufferedAction = act;
        this.bufferFrames = BUFFER_WINDOW_FRAMES;
      }
      return false;
    }

    if (!this.canUse(act, ctx.gameMode, partyMods)) {
      if (!this.isP2 || ctx.gameMode === '2p' || ctx.gameMode === 'tag-2v2-2p') {
        ctx.emit({ type: 'sfx', sound: 'locked' });
      }
      return false;
    }

    switch (act) {
      case 'light': {
        if (airborne) {
          this.setState('air_light', true);
        } else if (inp.down) {
          this.setState('crouch_light', true);
        } else {
          this.setState('light', true);
        }
        ctx.emit({ type: 'sfx', sound: 'jab' });
        return true;
      }

      case 'heavy': {
        if (airborne) {
          this.setState('air_heavy', true);
        } else if (inp.down) {
          this.setState('crouch_heavy', true);
        } else {
          const holdingForward = (this.facing === 1 && inp.right) || (this.facing === -1 && inp.left);
          this.setState(holdingForward ? 'command_overhead' : 'heavy', true);
        }
        ctx.emit({ type: 'sfx', sound: 'heavy' });
        return true;
      }

      case 'grab':
        this.throwTechFrames = THROW_TECH_WINDOW_FRAMES;
        this.setState('grab', true);
        ctx.emit({ type: 'sfx', sound: 'grab' });
        return true;

      case 'dash': {
        const holdingBack = (this.facing === 1 && inp.left) || (this.facing === -1 && inp.right);
        if (holdingBack) {
          this.vx = -this.facing * this.archetype.backdashSpeed;
          this.invulnFrames = DASH_BWD_INVULN_FRAMES;
          this.setState('dash_bwd', true);
        } else {
          this.vx = this.facing * this.archetype.dashSpeed;
          this.setState('dash_fwd', true);
        }
        ctx.emit({ type: 'sfx', sound: 'dash' });
        return true;
      }

      case 'throw_dumbbell':
        this.dbCdFrames = THROW_DUMBBELL_CD_FRAMES;
        this.pendingThrow = 'dumbbell';
        this.setState('throw', true);
        ctx.emit({ type: 'sfx', sound: 'throwProp' });
        ctx.emit({ type: 'hudDirty' });
        return true;

      case 'throw_laptop':
        this.ltCdFrames = THROW_LAPTOP_CD_FRAMES;
        this.pendingThrow = 'laptop';
        this.setState('throw', true);
        ctx.emit({ type: 'sfx', sound: 'throwProp' });
        ctx.emit({ type: 'hudDirty' });
        return true;

      case 'asab_heal':
        this.asabUsedThisRound = true;
        this.setState('asab_heal', true);
        ctx.emit({ type: 'hudDirty' });
        return true;

      case 'rage':
        this.rageUsedThisRound = true;
        this.angryFrames = RAGE_DURATION_FRAMES;
        ctx.emit({ type: 'sfx', sound: 'rage' });
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 13);
        ctx.spawnHitSpark(this.x, this.y + 1.25, 0xef4444, 14);
        ctx.emit({ type: 'notice', side: this.side, text: '😡 اتعصب! RAGE MODE +25%' });
        if (this.state === 'idle') this.setState('angry_idle', true);
        ctx.emit({ type: 'hudDirty' });
        return true;

      case 'tag': {
        const prevHp = this.hp;
        this.hp = Math.min(FIGHTER_ARCHETYPES[this.team[1 - this.activeIdx].charId].maxHp, this.partnerHp);
        this.partnerHp = prevHp;
        this.activeIdx = 1 - this.activeIdx;
        this.applyChar(this.team[this.activeIdx].charId);
        this.tagCdFrames = TAG_CD_FRAMES;
        this.invulnFrames = TAG_INVULN_FRAMES;
        ctx.emit({ type: 'sfx', sound: 'tagSwap' });
        ctx.spawnHitSpark(this.x, this.y + 1.2, 0x22d3ee, 14);
        ctx.emit({
          type: 'notice',
          side: this.side,
          text: `🔄 TAG IN: ${this.team[this.activeIdx].name.split(' ')[0]}!`,
        });
        ctx.emit({ type: 'hudDirty' });
        return true;
      }

      case 'special1':
        this.meter = Math.max(0, this.meter - SP1_COST);
        this.sp1CdFrames = SP1_CD_FRAMES;
        this.setState('special1', true);
        if (this.charId === 'ali') {
          ctx.emit({ type: 'sfx', sound: 'megaphone' });
          ctx.emit({ type: 'hazardToast', text: '📢 صوت علي عالي أوي! 200dB MEGAPHONE BLAST!', ms: 1700 });
        } else if (this.charId === 'salah') {
          ctx.emit({ type: 'sfx', sound: 'charisma' });
          ctx.emit({ type: 'hazardToast', text: '✨ الكاريزما قتلتك! CHARISMA FLEX FLASH!', ms: 1700 });
        } else if (this.charId === 'tamer') {
          ctx.emit({ type: 'sfx', sound: 'auditStamp' });
          ctx.emit({ type: 'hazardToast', text: '📋 مراجعة حسابات! RED AUDIT STAMP (-15% METER)', ms: 1700 });
        } else {
          ctx.emit({ type: 'sfx', sound: 'bigHand' });
        }
        ctx.emit({ type: 'hudDirty' });
        return true;

      case 'special2':
        this.meter = Math.max(0, this.meter - SP2_COST);
        this.sp2CdFrames = SP2_CD_FRAMES;
        this.setState('special2', true);
        if (this.charId === 'ali') {
          ctx.emit({ type: 'sfx', sound: 'paintSplash' });
          ctx.emit({ type: 'hazardToast', text: '🎨 COLOR SPLASH! MARKETING REBRAND!', ms: 1700 });
        } else if (this.charId === 'salah') {
          ctx.emit({ type: 'sfx', sound: 'clang' });
          ctx.emit({ type: 'hazardToast', text: '💪 دامبل الجيم! TWIN DUMBBELL BARRAGE!', ms: 1700 });
        } else if (this.charId === 'tamer') {
          ctx.emit({ type: 'sfx', sound: 'charisma' });
          ctx.emit({ type: 'hazardToast', text: '🤫 ساكت بس بيتكلم 5 لغات! SILENCE WAVE!', ms: 1700 });
        } else {
          ctx.emit({ type: 'sfx', sound: 'song' });
          ctx.emit({ type: 'lyricToast' });
        }
        ctx.emit({ type: 'hudDirty' });
        return true;

      case 'ultimate':
        this.meter = 0;
        this.ultUsedThisRound = true;
        this.setState('ultimate', true);
        ctx.emit({ type: 'superFlash', attackerSide: this.side, charId: this.charId });
        if (this.charId === 'ali') {
          ctx.emit({ type: 'sfx', sound: 'clapper' });
          ctx.emit({ type: 'cinemaCutIn' });
          ctx.emit({ type: 'notice', side: this.side, text: '🎬 ACTION! DIRECTOR CUT!' });
        } else if (this.charId === 'salah') {
          ctx.emit({ type: 'sfx', sound: 'barbellSlam' });
          ctx.emit({ type: 'hazardToast', text: '🏋️ يوم التمرين! MAX PR BARBELL SLAM!', ms: 1800 });
          ctx.emit({ type: 'notice', side: this.side, text: '🏋️ BEAST MODE PR SLAM!' });
        } else if (this.charId === 'tamer') {
          ctx.emit({ type: 'sfx', sound: 'vipCard' });
          ctx.emit({ type: 'hazardToast', text: '🪪 الكارنيه اتفتح! UPPER AUTHORITY VIP CARD!', ms: 2100 });
          ctx.emit({ type: 'notice', side: this.side, text: '🪪 الكارنيه! TOTAL AUTHORITY!' });
        } else {
          ctx.emit({ type: 'sfx', sound: 'hack' });
          ctx.emit({ type: 'hackOverlay' });
          ctx.emit({ type: 'notice', side: this.side, text: 'SUPER ART!' });
        }
        ctx.emit({ type: 'hudDirty' });
        return true;
    }
  }

  updateFixed(
    ctx: SimContext,
    inputMask: number,
    opp: FighterSim,
    partyMods: PartyModifiers,
    ruleset: RulesetId,
    canAct: boolean
  ): void {
    const dt = 1 / SIM_FPS;
    this.stateFrame++;

    const inp: FighterInput = canAct
      ? unpackHoldInput(inputMask)
      : { left: false, right: false, up: false, down: false, guard: false };

    if (inp.guard) {
      this.guardHeldFrames = !this.prevGuard ? 0 : this.guardHeldFrames + 1;
      this.crouchGuarding = inp.down;
    } else {
      this.guardHeldFrames = 9999;
      this.crouchGuarding = false;
    }
    this.prevGuard = inp.guard;

    if (this.invulnFrames > 0) this.invulnFrames--;
    if (this.hitstunFrames > 0) this.hitstunFrames--;
    if (this.blockstunFrames > 0) this.blockstunFrames--;
    if (this.guardCrushFrames > 0) this.guardCrushFrames--;
    if (this.flashFrames > 0) this.flashFrames--;
    if (this.parryFlashFrames > 0) this.parryFlashFrames--;
    if (this.stunFrames > 0) this.stunFrames--;
    if (this.throwTechFrames > 0) this.throwTechFrames--;
    if (this.sp1CdFrames > 0) this.sp1CdFrames--;
    if (this.sp2CdFrames > 0) this.sp2CdFrames--;
    if (this.dbCdFrames > 0) this.dbCdFrames--;
    if (this.ltCdFrames > 0) this.ltCdFrames--;
    if (this.angryFrames > 0) this.angryFrames--;
    if (this.speedBoostFrames > 0) this.speedBoostFrames--;
    if (this.tagCdFrames > 0) this.tagCdFrames--;
    if (this.dirTapTimer > 0) this.dirTapTimer--;

    if (this.state !== 'guard' && this.state !== 'blockstun' && this.state !== 'guard_crush' && this.guardGauge < MAX_GUARD_GAUGE) {
      this.guardGauge = Math.min(MAX_GUARD_GAUGE, this.guardGauge + GUARD_REGEN_PER_FRAME);
    }

    if (this.paintFrames > 0) {
      this.paintFrames--;
      this.paintDropAcc++;
      if (this.paintDropAcc >= 8) {
        this.paintDropAcc = 0;
        const cols = [0x22d3ee, 0xf43f5e, 0xfacc15, 0xa855f7];
        const colIdx = this.paintFrames % cols.length;
        ctx.spawnHitSpark(this.x + this.facing * 0.25, this.y + 1.0, cols[colIdx], 2);
      }
    }

    const isTagMode = ctx.gameMode === 'tag-2v2' || ctx.gameMode === 'tag-2v2-2p';
    if (isTagMode && this.partnerHp > 0 && ctx.matchState === 'fighting') {
      const partnerMax = FIGHTER_ARCHETYPES[this.team[1 - this.activeIdx].charId].maxHp;
      if (this.partnerHp < partnerMax) {
        this.partnerHp = Math.min(partnerMax, this.partnerHp + TAG_PARTNER_REGEN_PER_FRAME);
      }
    }

    if (this.isAngry() && ctx.matchState === 'fighting') {
      this.rageParticleAcc++;
      if (this.rageParticleAcc >= 10) {
        this.rageParticleAcc = 0;
        ctx.spawnHitSpark(this.x - this.facing * 0.18, this.y + 1.05, 0xf97316, 2);
      }
    }

    if (this.comboCount > 0 && opp.state !== 'hit' && opp.state !== 'knockdown') {
      this.comboCount = 0;
      this.comboDamage = 0;
      ctx.emit({ type: 'hudDirty' });
    }

    if (canAct) {
      this.handleMaskActions(ctx, inputMask, inp, partyMods, ruleset);
    }
    this.prevInputMask = canAct ? inputMask : 0;

    if (this.bufferFrames > 0) {
      this.bufferFrames--;
      if (this.bufferFrames <= 0) {
        this.bufferedAction = null;
      } else if (!this.isBusy() && this.y <= GROUND_Y + 0.02 && this.bufferedAction) {
        const nextAct = this.bufferedAction;
        this.bufferedAction = null;
        this.bufferFrames = 0;
        this.tryAction(ctx, nextAct, partyMods, inp);
      }
    }

    if (!this.isBusy() && this.y <= GROUND_Y + 0.01) {
      this.facing = opp.x >= this.x ? 1 : -1;
    }

    if (!this.isBusy()) {
      if (this.y <= GROUND_Y + 0.01) {
        if (inp.guard) {
          this.vx *= 0.72;
          this.setState('guard');
        } else if (inp.down) {
          this.vx *= 0.72;
          this.setState('crouch');
        } else if (inp.up) {
          this.vy = this.archetype.jumpVy;
          this.vx = (inp.right ? JUMP_HORIZONTAL_SPEED : 0) - (inp.left ? JUMP_HORIZONTAL_SPEED : 0);
          this.doubleJumpUsed = false;
          this.setState('jump', true);
        } else {
          const move = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
          const baseSpd =
            this.speedBoostFrames > 0
              ? BOOST_SPEED
              : this.paintFrames > 0
                ? PAINT_SLOW_SPEED
                : this.archetype.walkSpeed;
          const targetVx = move * baseSpd;
          this.vx += (targetVx - this.vx) * 0.22;
          if (move === 0) {
            this.setState(this.isAngry() ? 'angry_idle' : 'idle');
          } else {
            this.setState(move === this.facing ? 'walk_fwd' : 'walk_bwd');
          }
        }
      }
    } else if (this.state === 'dash_fwd' || this.state === 'dash_bwd') {
      this.vx *= 0.92;
    } else if (this.y <= GROUND_Y + 0.01) {
      this.vx *= 0.85;
    }

    if (this.y > GROUND_Y || this.vy > 0) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.doubleJumpUsed = false;
        if (this.state === 'jump' || this.state === 'air_light' || this.state === 'air_heavy') {
          this.setState('idle', true);
        }
      }
    }

    this.x = Math.max(ARENA_MIN_X, Math.min(ARENA_MAX_X, this.x + this.vx * dt));

    if (this.state === 'asab_heal') {
      if (!this.asabHealApplied && this.stateFrame >= ASAB_HEAL_TRIGGER_FRAME) {
        this.asabHealApplied = true;
        const healAmt = Math.round(this.maxHp * ASAB_HEAL_RATIO);
        this.hp = Math.min(this.maxHp, this.hp + healAmt);
        ctx.emit({ type: 'sfx', sound: 'pickup' });
        ctx.spawnVfx('asab_juice', this.x + this.facing * 0.42, this.y + 1.55, 0, 0.35, 0.48, 1.05, null, 0, 0);
        ctx.spawnHitSpark(this.x, this.y + 1.25, 0x86efac, 10);
        ctx.emit({ type: 'notice', side: this.side, text: `🥤 كوباية قصب! +${healAmt} HP!` });
        ctx.emit({ type: 'hudDirty' });
      }
      if (this.stateFrame >= ASAB_HEAL_FRAMES) {
        this.setState('idle', true);
      }
      return;
    }

    this.advanceStateAndHits(ctx, opp, inp);
  }

  private handleMaskActions(
    ctx: SimContext,
    inputMask: number,
    inp: FighterInput,
    partyMods: PartyModifiers,
    ruleset: RulesetId
  ): void {
    // Double-tap direction dash detection
    const tapLeft = justPressed(inputMask, this.prevInputMask, InputBit.LEFT);
    const tapRight = justPressed(inputMask, this.prevInputMask, InputBit.RIGHT);
    if (tapLeft || tapRight) {
      const dir: -1 | 1 = tapLeft ? -1 : 1;
      if (this.lastDirTap === dir && this.dirTapTimer > 0 && !this.isBusy() && this.y <= GROUND_Y + 0.02) {
        this.lastDirTap = 0;
        this.dirTapTimer = 0;
        this.tryAction(ctx, 'dash', partyMods, inp);
      } else {
        this.lastDirTap = dir;
        this.dirTapTimer = DOUBLE_TAP_WINDOW_FRAMES;
      }
    }

    // Turbo-Anime double jump
    if (
      ruleset === 'turbo-anime' &&
      justPressed(inputMask, this.prevInputMask, InputBit.UP) &&
      this.y > GROUND_Y + 0.2 &&
      !this.doubleJumpUsed &&
      this.state === 'jump'
    ) {
      this.doubleJumpUsed = true;
      this.vy = this.archetype.jumpVy * 0.9;
      this.vx = (inp.right ? JUMP_HORIZONTAL_SPEED : 0) - (inp.left ? JUMP_HORIZONTAL_SPEED : 0);
      ctx.spawnHitSpark(this.x, this.y + 0.3, 0x22d3ee, 6);
    }

    if (justPressed(inputMask, this.prevInputMask, InputBit.GRAB)) {
      this.tryAction(ctx, 'grab', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.DASH)) {
      this.tryAction(ctx, 'dash', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.LIGHT)) {
      this.tryAction(ctx, 'light', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.HEAVY)) {
      this.tryAction(ctx, 'heavy', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.PROP1)) {
      this.tryAction(ctx, 'throw_dumbbell', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.PROP2)) {
      this.tryAction(ctx, 'throw_laptop', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.ASAB)) {
      this.tryAction(ctx, 'asab_heal', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.RAGE)) {
      this.tryAction(ctx, 'rage', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.TAG)) {
      this.tryAction(ctx, 'tag', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.SPECIAL1)) {
      this.tryAction(ctx, 'special1', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.SPECIAL2)) {
      this.tryAction(ctx, 'special2', partyMods, inp);
    }
    if (justPressed(inputMask, this.prevInputMask, InputBit.ULTIMATE)) {
      this.tryAction(ctx, 'ultimate', partyMods, inp);
    }
  }

  private advanceStateAndHits(ctx: SimContext, opp: FighterSim, inp: FighterInput): void {
    const anim = this.getAnim(this.state);
    const stateSec = this.stateFrame / SIM_FPS;
    let totalFrames = Math.round((anim.frames / anim.fps) * SIM_FPS);

    if (this.activeMoveId) {
      const m = this.archetype.moves[this.activeMoveId];
      totalFrames = m.startup + m.active + m.recovery;
      if (this.stateFrame < m.startup) {
        this.animFrame = 0;
      } else if (this.stateFrame < m.startup + m.active) {
        this.animFrame = Math.min(anim.frames - 1, 1);
      } else {
        this.animFrame = Math.min(anim.frames - 1, 2);
      }
    } else if (anim.frameDurations && anim.frameDurations.length > 0) {
      totalFrames = Math.round(anim.frameDurations.reduce((a, b) => a + b, 0) * SIM_FPS);
      let acc = 0;
      this.animFrame = anim.frames - 1;
      for (let i = 0; i < anim.frameDurations.length; i++) {
        acc += anim.frameDurations[i];
        if (stateSec < acc) {
          this.animFrame = i;
          break;
        }
      }
    } else if (LOOP_STATES.includes(this.state)) {
      this.animFrame = Math.floor(stateSec * anim.fps) % anim.frames;
    } else {
      this.animFrame = Math.min(anim.frames - 1, Math.floor(stateSec * anim.fps));
    }

    this.resolveActiveAttack(ctx, opp);

    if (this.state === 'dash_fwd' && this.stateFrame >= DASH_FWD_FRAMES) {
      this.setState('idle', true);
    } else if (this.state === 'dash_bwd' && this.stateFrame >= DASH_BWD_FRAMES) {
      this.setState('idle', true);
    } else if (this.state === 'throw_tech' && this.stateFrame >= 14) {
      this.setState('idle', true);
    } else if (this.state === 'guard_crush' && this.guardCrushFrames <= 0) {
      this.setState('idle', true);
    } else if (this.state === 'blockstun' && this.blockstunFrames <= 0) {
      this.setState(inp.guard ? 'guard' : 'idle', true);
    } else if (MOVE_STATES.includes(this.state) && this.stateFrame >= totalFrames) {
      this.setState(this.y > GROUND_Y + 0.05 ? 'jump' : 'idle', true);
    } else if (this.state === 'hit' && this.hitstunFrames <= 0 && this.stunFrames <= 0) {
      this.setState('idle', true);
    } else if (this.state === 'knockdown' && this.stateFrame >= totalFrames && this.y <= GROUND_Y + 0.02 && this.hp > 0) {
      const holdBack = (this.facing === 1 && inp.left) || (this.facing === -1 && inp.right);
      if (holdBack) {
        this.vx = -this.facing * 3.8;
        this.invulnFrames = BACK_ROLL_FRAMES;
        this.setState('back_roll', true);
      } else {
        this.invulnFrames = 38;
        this.setState('recover', true);
      }
    } else if (this.state === 'back_roll' && this.stateFrame >= BACK_ROLL_FRAMES) {
      this.setState('idle', true);
    } else if (this.state === 'recover' && this.stateFrame >= totalFrames) {
      this.setState('idle', true);
    }
  }

  private resolveActiveAttack(ctx: SimContext, opp: FighterSim): void {
    if (this.attackHasHit) return;

    if (this.state === 'throw') {
      const propMove = this.archetype.moves[this.pendingThrow === 'dumbbell' ? 'throw_prop1' : 'throw_prop2'];
      if (this.stateFrame < propMove.startup) return;
      this.attackHasHit = true;
      const sx = this.x + this.facing * 0.78;
      if (this.pendingThrow === 'dumbbell') {
        if (this.charId === 'salah') {
          ctx.spawnVfx('dumbbell', sx, this.y + 1.48, this.facing * 4.6, 3.6, 0.48, 1.5, this.side, propMove.damage, -10 * this.facing, 10.5, true, false, 0, propMove.chipDamage, propMove.guardDamage);
        } else if (this.charId === 'ali') {
          ctx.spawnVfx('clapperboard', sx, this.y + 1.44, this.facing * 5.0, 2.8, 0.54, 1.4, this.side, propMove.damage, -9 * this.facing, 8.2, true, false, 0, propMove.chipDamage, propMove.guardDamage);
        } else if (this.charId === 'tamer') {
          ctx.spawnVfx('calculator', sx, this.y + 1.44, this.facing * 5.1, 2.6, 0.46, 1.4, this.side, propMove.damage, -10 * this.facing, 8.0, true, false, 0, propMove.chipDamage, propMove.guardDamage);
        } else {
          ctx.spawnVfx('code_window', sx, this.y + 1.44, this.facing * 5.2, 1.6, 0.56, 1.35, this.side, propMove.damage, -7 * this.facing, 4.5, true, false, 0, propMove.chipDamage, propMove.guardDamage);
        }
      } else {
        if (this.charId === 'salah') {
          ctx.spawnVfx('weight_plate', sx, this.y + 1.38, this.facing * 6.0, 0.3, 0.46, 1.25, this.side, propMove.damage, -13 * this.facing, 1.8, false, false, 0, propMove.chipDamage, propMove.guardDamage);
        } else if (this.charId === 'ali') {
          ctx.spawnVfx('paintbrush', sx, this.y + 1.4, this.facing * 5.8, 0.4, 0.58, 1.3, this.side, propMove.damage, -11 * this.facing, 1.8, false, true, 0, propMove.chipDamage, propMove.guardDamage);
        } else if (this.charId === 'tamer') {
          ctx.spawnVfx('dictionary', sx, this.y + 1.42, this.facing * 5.6, 0.8, 0.52, 1.35, this.side, propMove.damage, -8 * this.facing, 3.0, false, false, 0, propMove.chipDamage, propMove.guardDamage);
        } else {
          ctx.spawnVfx('laptop_open', sx, this.y + 1.36, this.facing * 6.0, 0.25, 0.52, 1.25, this.side, propMove.damage, -12 * this.facing, 1.2, false, false, 0, propMove.chipDamage, propMove.guardDamage);
        }
      }
      this.pendingThrow = null;
      return;
    }

    if (!this.activeMoveId) return;
    const move = this.archetype.moves[this.activeMoveId];
    if (this.stateFrame < move.startup || this.stateFrame >= move.startup + move.active) return;

    if (
      this.state === 'light' ||
      this.state === 'heavy' ||
      this.state === 'crouch_light' ||
      this.state === 'crouch_heavy' ||
      this.state === 'command_overhead' ||
      this.state === 'air_light' ||
      this.state === 'air_heavy' ||
      this.state === 'grab'
    ) {
      if (this.state === 'heavy' && this.stateFrame === move.startup) {
        this.vx = this.facing * 1.8;
      }
      if (this.state === 'command_overhead' && this.stateFrame === move.startup) {
        this.vx = this.facing * 2.1;
      }
      const connected = checkMoveHit(ctx, this, opp, move);
      if (connected) {
        this.attackHasHit = true;
      } else if (this.state === 'grab' && this.stateFrame === move.startup + move.active - 1) {
        this.attackHasHit = true;
        ctx.emit({ type: 'notice', side: this.side, text: '💨 GRAB WHIFFED!' });
      }
      return;
    }

    if (this.state === 'special1') {
      this.attackHasHit = true;
      const sx = this.x + this.facing * 0.9;
      if (this.charId === 'ali') {
        ctx.spawnVfx('soundwave', sx, 1.42, this.facing * 6.2, 0, 1.45, 1.15, this.side, 115, 0, 0, true, false, 0, 22, 14);
        ctx.spawnVfx('soundwave', sx - this.facing * 0.35, 1.42, this.facing * 5.0, 0, 1.1, 1.15, this.side, 75, 0, 0, false, false, 0, 14, 10);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 18);
      } else if (this.charId === 'salah') {
        ctx.spawnVfx('charisma_flash', sx - this.facing * 0.05, 1.45, this.facing * 5.8, 0, 1.05, 1.15, this.side, move.damage, 5.5, 0, true, false, 0, move.chipDamage, move.guardDamage);
        ctx.spawnHitSpark(sx - this.facing * 0.05, 1.5, 0xfde047, 10);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 13);
      } else if (this.charId === 'tamer') {
        ctx.spawnVfx('audit_stamp', sx, 1.38, this.facing * 5.5, 0, 0.96, 1.15, this.side, move.damage, 6.0, 0, true, false, 15, move.chipDamage, move.guardDamage);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 14);
      } else {
        this.vx = this.facing * 3.4;
        checkMoveHit(ctx, this, opp, move);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 17);
      }
      return;
    }

    if (this.state === 'special2') {
      this.attackHasHit = true;
      const sx = this.x + this.facing * 0.85;
      if (this.charId === 'ali') {
        this.vx = this.facing * 2.4;
        ctx.spawnVfx('paint_splatter', sx, 1.28, this.facing * 5.2, 0.1, 1.25, 1.05, this.side, 150, 4.5, 0, false, true, 0, 28, 16);
        ctx.spawnVfx('paintbrush', sx, 1.65, this.facing * 4.2, 0.5, 0.62, 0.95, null, 0, -9, 2.0, false, false);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 13);
      } else if (this.charId === 'salah') {
        ctx.spawnVfx('dumbbell', sx, 1.52, this.facing * 5.2, 3.0, 0.5, 1.4, this.side, 115, -11 * this.facing, 9.5, false, false, 0, 20, 12);
        ctx.spawnVfx('dumbbell', sx - this.facing * 0.35, 1.72, this.facing * 4.2, 4.2, 0.5, 1.5, this.side, 115, -10 * this.facing, 9.5, true, false, 0, 20, 12);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 16);
      } else if (this.charId === 'tamer') {
        ctx.spawnVfx('dictionary', sx, 1.45, this.facing * 5.4, 0.6, 0.56, 1.25, this.side, 115, -7 * this.facing, 1.5, false, false, 0, 18, 12);
        ctx.spawnVfx('soundwave', sx, 1.38, this.facing * 4.6, 0, 1.05, 1.15, this.side, 85, 0, 0, true, false, 0, 15, 10);
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 12);
      } else {
        ctx.spawnVfx('soundwave', sx, 1.32, this.facing * 4.4, 0, 1.12, 1.25, this.side, 105, 0, 0, false, false, 0, 18, 12);
        ctx.spawnVfx('broken_heart', sx, 1.62, this.facing * 3.5, 0.25, 0.56, 1.35, this.side, 85, 2.0, 0, false, false, 0, 15, 10);
        ctx.spawnVfx('music_notes', sx, 1.88, this.facing * 2.6, 0.55, 0.52, 1.2, null, 0, 1.0);
      }
      return;
    }

    if (this.state === 'ultimate') {
      this.attackHasHit = true;
      const dx = (opp.x - this.x) * this.facing;
      const inRange = dx >= -0.3 && dx <= ULT_RANGE_X && Math.abs(opp.y - this.y) <= ULT_RANGE_Y;

      if (this.charId === 'ali') {
        ctx.spawnVfx('clapperboard', this.x + this.facing * 0.8, 1.95, 0, 0.25, 1.15, 1.4, null, 0, 1.5);
        if (inRange) {
          ctx.spawnVfx('paint_splatter', opp.x, 1.28, 0, 0, 2.3, 0.95, null, 0, 4.5);
          const outcome = applyRawDamage(ctx, this, opp, move.damage, 6.2, true, false, 'mid', ULT_BLOCK_CHIP_MULT, 0, 34, 22, 38);
          if (outcome === 'hit') opp.paintFrames = Math.round(6.0 * SIM_FPS);
          ctx.hitstopFrames = Math.max(ctx.hitstopFrames, 11);
        } else {
          ctx.emit({ type: 'notice', side: this.side, text: '💨 WHIFFED!' });
        }
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 24);
      } else if (this.charId === 'salah') {
        const targetX = inRange ? opp.x : this.x + this.facing * 2.1;
        ctx.spawnVfx('barbell', targetX, 2.35, 0, -4.5, 1.65, 0.65, null, 0, 0, 6.0, false, false);
        ctx.spawnVfx('charisma_flash', targetX, 1.2, 0, 0, 2.1, 0.85, null, 0, 5.0);
        if (inRange) {
          applyRawDamage(ctx, this, opp, move.damage, 6.8, true, false, 'mid', ULT_BLOCK_CHIP_MULT, 0, 36, 22, 42);
          ctx.hitstopFrames = Math.max(ctx.hitstopFrames, 12);
        } else {
          ctx.emit({ type: 'notice', side: this.side, text: '💨 WHIFFED!' });
        }
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 28);
      } else if (this.charId === 'tamer') {
        ctx.spawnVfx('vip_card', this.x + this.facing * 1.05, 1.78, 0, 0.2, 1.15, 1.5, null, 0, 0);
        const targetX = inRange ? opp.x : this.x + this.facing * 2.0;
        ctx.spawnVfx('charisma_flash', targetX, 1.25, 0, 0, 2.4, 0.95, null, 0, 4.0);
        ctx.spawnVfx('audit_stamp', targetX, 1.25, 0, 0, 1.35, 0.85, null, 0, -3.0);
        if (inRange) {
          applyRawDamage(ctx, this, opp, move.damage, 7.0, true, false, 'mid', ULT_BLOCK_CHIP_MULT, 0, 38, 22, 42);
          ctx.hitstopFrames = Math.max(ctx.hitstopFrames, 13);
        } else {
          ctx.emit({ type: 'notice', side: this.side, text: '💨 WHIFFED!' });
        }
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 30);
      } else {
        ctx.spawnVfx('code_window', this.x + this.facing * 0.75, 2.0, 0, 0.3, 1.25, 1.5, null, 0, 0);
        const targetX = inRange ? opp.x : this.x + this.facing * 2.0;
        ctx.spawnVfx('glitch_burst', targetX, 1.28, 0, 0, 2.2, 0.8, null, 0, 5);
        if (inRange) {
          applyRawDamage(ctx, this, opp, move.damage, 5.8, true, false, 'mid', ULT_BLOCK_CHIP_MULT, 0, 34, 22, 38);
          ctx.hitstopFrames = Math.max(ctx.hitstopFrames, 10);
        } else {
          ctx.emit({ type: 'notice', side: this.side, text: '💨 WHIFFED!' });
        }
        ctx.shakeFrames = Math.max(ctx.shakeFrames, 22);
      }
    }
  }
}
