export type CharacterId = 'abdelrahman' | 'ali' | 'salah' | 'tamer';

export type AnimKey =
  | 'idle'
  | 'angry_idle'
  | 'walk_fwd'
  | 'walk_bwd'
  | 'crouch'
  | 'jump'
  | 'guard'
  | 'light'
  | 'heavy'
  | 'throw'
  | 'hit'
  | 'capture'
  | 'knockdown'
  | 'recover'
  | 'victory'
  | 'special1'
  | 'special2'
  | 'ultimate';

export type FighterState =
  | AnimKey
  | 'asab_heal'
  | 'dash_fwd'
  | 'dash_bwd'
  | 'blockstun'
  | 'guard_crush'
  | 'grab'
  | 'grab_whiff'
  | 'grabbed'
  | 'throw_tech'
  | 'crouch_light'
  | 'crouch_heavy'
  | 'command_overhead'
  | 'air_light'
  | 'air_heavy'
  | 'back_roll';

export type MoveId =
  | 'stand_light'
  | 'stand_heavy'
  | 'crouch_light'
  | 'crouch_heavy'
  | 'command_overhead'
  | 'air_light'
  | 'air_heavy'
  | 'grab'
  | 'throw_prop1'
  | 'throw_prop2'
  | 'special1'
  | 'special2'
  | 'ultimate';

export type HitLevel = 'high' | 'mid' | 'low' | 'overhead' | 'throw';

export type RulesetId = 'classic' | 'turbo-anime' | 'party-chaos';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export type PaletteId = 'default' | 'gold' | 'neon' | 'emerald' | 'crimson';

export type ActionType =
  | 'light'
  | 'heavy'
  | 'grab'
  | 'dash'
  | 'throw_dumbbell'
  | 'throw_laptop'
  | 'asab_heal'
  | 'rage'
  | 'tag'
  | 'special1'
  | 'special2'
  | 'ultimate';

export type GameMode =
  | 'cpu-normal'
  | 'cpu-hard'
  | '2p'
  | 'tag-2v2'
  | 'tag-2v2-2p'
  | 'training'
  | 'arcade'
  | 'online'
  | 'replay';

export type MatchState = 'menu' | 'banter' | 'intro' | 'fighting' | 'round_over' | 'match_over';

export type PlayerSide = 'p1' | 'p2';

export interface PartyModifiers {
  bighead: boolean;
  sudden: boolean;
  turbo: boolean;
}

export interface FighterInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  guard: boolean;
}

export interface BoxRect {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly halfW: number;
  readonly halfH: number;
}

export interface WorldBox {
  readonly x: number;
  readonly y: number;
  readonly halfW: number;
  readonly halfH: number;
  readonly kind: 'hitbox' | 'hurtbox' | 'pushbox';
}

export interface MoveDef {
  readonly id: MoveId;
  readonly startup: number;
  readonly active: number;
  readonly recovery: number;
  readonly hitstun: number;
  readonly blockstun: number;
  readonly hitstop: number;
  readonly damage: number;
  readonly chipDamage: number;
  readonly guardDamage: number;
  readonly meterGainHit: number;
  readonly meterGainBlock: number;
  readonly pushback: number;
  readonly knockdown: boolean;
  readonly launchVy: number;
  readonly hitLevel: HitLevel;
  readonly cancelInto: readonly MoveId[];
  readonly hitbox: BoxRect;
}

export interface FighterArchetype {
  readonly id: CharacterId;
  readonly maxHp: number;
  readonly walkSpeed: number;
  readonly dashSpeed: number;
  readonly backdashSpeed: number;
  readonly jumpVy: number;
  readonly parryWindowFrames: number;
  readonly superArmorOnHeavy: boolean;
  readonly paintChipBonus: number;
  readonly moves: Record<MoveId, MoveDef>;
}

export type DummyGuardMode = 'none' | 'all' | 'after_first';
export type DummyStance = 'stand' | 'crouch' | 'jump' | 'cpu';

export interface TrainingConfig {
  showHitboxes: boolean;
  autoHeal: boolean;
  unlimitedMeter: boolean;
  forceCounterHit: boolean;
  dummyGuard: DummyGuardMode;
  dummyStance: DummyStance;
  recording: boolean;
  playingBack: boolean;
}

export interface FrameDataSnapshot {
  readonly moveId: MoveId;
  readonly attackerSide: PlayerSide;
  readonly startup: number;
  readonly active: number;
  readonly recovery: number;
  readonly advantage: number;
  readonly hitLevel: HitLevel;
  readonly outcome: 'hit' | 'block' | 'parry' | 'tech';
  readonly comboDamage: number;
  readonly scalingPct: number;
}

export interface ReplayData {
  readonly version: 1;
  readonly createdAt: string;
  readonly seed: number;
  readonly p1Char: CharacterId;
  readonly p2Char: CharacterId;
  readonly stageIdx: number;
  readonly ruleset: RulesetId;
  readonly partyMods: PartyModifiers;
  readonly winnerSide: PlayerSide | 'draw';
  readonly frames: readonly (readonly [number, number])[];
}

export interface NetworkStats {
  readonly pingMs: number;
  readonly jitterMs: number;
  readonly rollbackFrames: number;
  readonly desyncDetected: boolean;
  readonly transportMode: 'webrtc' | 'relay' | 'offline';
}

export interface FighterSnapshot {
  readonly charId: CharacterId;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facing: 1 | -1;
  readonly hp: number;
  readonly maxHp: number;
  readonly guardGauge: number;
  readonly meter: number;
  readonly rounds: number;
  readonly state: FighterState;
  readonly stateFrame: number;
  readonly animFrame: number;
  readonly activeMoveId: MoveId | null;
  readonly attackHasHit: boolean;
  readonly lastHitConnected: boolean;
  readonly comboCount: number;
  readonly comboDamage: number;
  readonly invulnFrames: number;
  readonly hitstunFrames: number;
  readonly blockstunFrames: number;
  readonly guardCrushFrames: number;
  readonly flashFrames: number;
  readonly parryFlashFrames: number;
  readonly stunFrames: number;
  readonly guardHeldFrames: number;
  readonly prevGuard: boolean;
  readonly throwTechFrames: number;
  readonly armorHitsLeft: number;
  readonly doubleJumpUsed: boolean;
  readonly prevInputMask: number;
  readonly lastDirTap: -1 | 0 | 1;
  readonly dirTapTimer: number;
  readonly bufferedAction: ActionType | null;
  readonly bufferFrames: number;
  readonly sp1CdFrames: number;
  readonly sp2CdFrames: number;
  readonly dbCdFrames: number;
  readonly ltCdFrames: number;
  readonly pendingThrow: 'dumbbell' | 'laptop' | null;
  readonly angryFrames: number;
  readonly rageUsedThisRound: boolean;
  readonly rageParticleAcc: number;
  readonly ultUsedThisRound: boolean;
  readonly asabUsedThisRound: boolean;
  readonly asabHealApplied: boolean;
  readonly speedBoostFrames: number;
  readonly paintFrames: number;
  readonly paintDropAcc: number;
  readonly tagCdFrames: number;
  readonly partnerHp: number;
  readonly activeIdx: number;
  readonly team: readonly [TeamMember, TeamMember];
}

export interface GameSnapshot {
  readonly frame: number;
  readonly rngState: number;
  readonly matchState: MatchState;
  readonly roundNum: number;
  readonly roundTimerFrames: number;
  readonly introFrames: number;
  readonly roundOverFrames: number;
  readonly firstAttackDone: boolean;
  readonly hitstopFrames: number;
  readonly shakeFrames: number;
  readonly p1: FighterSnapshot;
  readonly p2: FighterSnapshot;
  readonly projectiles: readonly ProjectileSim[];
  readonly nextProjId: number;
  readonly chair: ChairSim | null;
  readonly clashState: ClashSim | null;
  readonly koDrama: KoDramaSim | null;
}

export type VfxKey =
  | 'laptop_open'
  | 'laptop_closed'
  | 'code_window'
  | 'glitch_burst'
  | 'broken_heart'
  | 'soundwave'
  | 'music_notes'
  | 'mic'
  | 'dumbbell'
  | 'ahwa_chair'
  | 'megaphone'
  | 'paintbrush'
  | 'paint_splatter'
  | 'clapperboard'
  | 'weight_plate'
  | 'charisma_flash'
  | 'barbell'
  | 'calculator'
  | 'dictionary'
  | 'audit_stamp'
  | 'vip_card'
  | 'asab_juice';

export interface StageDef {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly w: number;
  readonly h: number;
  readonly src: string;
}

export interface AnimDef {
  readonly frames: number;
  readonly fps: number;
  readonly w: number;
  readonly h: number;
  readonly src: string;
  readonly frameDurations?: readonly number[];
}

export interface CharacterMoveLabels {
  readonly eLabel: string;
  readonly qLabel: string;
  readonly sp1Label: string;
  readonly sp2Label: string;
  readonly ultLabel: string;
}

export interface CharacterDef {
  readonly id: CharacterId;
  readonly name: string;
  readonly role: string;
  readonly portrait: string;
  readonly bighead: string;
  readonly moves: CharacterMoveLabels;
  readonly anims: Record<AnimKey, AnimDef>;
}

export interface TeamMember {
  readonly charId: CharacterId;
  readonly name: string;
  readonly tint: number;
}

export interface ProjectileSim {
  readonly id: number;
  readonly texKey: VfxKey | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  life: number;
  maxLife: number;
  ownerSide: PlayerSide | null;
  dmg: number;
  chipDmg: number;
  guardDmg: number;
  hitstunFrames: number;
  blockstunFrames: number;
  hitLevel: HitLevel;
  hit: boolean;
  spin: number;
  rotZ: number;
  grav: number;
  kd: boolean;
  paintHit: boolean;
  meterDrain: number;
  isSpark: boolean;
  sparkColor: number;
  tintHex: number;
}

export interface ChairSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotZ: number;
  kicked: boolean;
  ownerSide: PlayerSide | null;
  hit: boolean;
}

export interface ClashSim {
  readonly p1ProjId: number;
  readonly p2ProjId: number;
  readonly x: number;
  readonly y: number;
  timer: number;
  balance: number;
  cpuMashAcc: number;
  sparkAcc: number;
}

export interface KoDramaSim {
  timer: number;
  readonly focusX: number;
  readonly focusY: number;
}

export type SfxName =
  | 'jab'
  | 'heavy'
  | 'block'
  | 'locked'
  | 'throwProp'
  | 'clang'
  | 'rage'
  | 'horn'
  | 'pickup'
  | 'tagSwap'
  | 'megaphone'
  | 'paintSplash'
  | 'clapper'
  | 'charisma'
  | 'barbellSlam'
  | 'auditStamp'
  | 'vipCard'
  | 'bigHand'
  | 'song'
  | 'hack'
  | 'parry'
  | 'clashStart'
  | 'clashTick'
  | 'clashWin'
  | 'ko'
  | 'round'
  | 'dash'
  | 'grab'
  | 'throwTech'
  | 'guardCrush'
  | 'armor'
  | 'overhead'
  | 'lowHit'
  | 'counterHit'
  | 'uiClick';

export type SimEvent =
  | { readonly type: 'sfx'; readonly sound: SfxName; readonly arg?: number }
  | { readonly type: 'notice'; readonly side: PlayerSide; readonly text: string }
  | { readonly type: 'hazardToast'; readonly text: string; readonly ms?: number }
  | { readonly type: 'lyricToast' }
  | { readonly type: 'superFlash'; readonly attackerSide?: PlayerSide; readonly charId?: CharacterId }
  | { readonly type: 'cinemaCutIn' }
  | { readonly type: 'hackOverlay' }
  | { readonly type: 'banner'; readonly main: string; readonly sub: string; readonly holdMs: number }
  | { readonly type: 'koSpeedlines'; readonly active: boolean }
  | { readonly type: 'koActions'; readonly show: boolean }
  | { readonly type: 'clashStart'; readonly mode: GameMode }
  | { readonly type: 'clashUpdate'; readonly balance: number; readonly timer: number }
  | { readonly type: 'clashEnd' }
  | { readonly type: 'frameData'; readonly data: FrameDataSnapshot }
  | { readonly type: 'hudDirty' };
