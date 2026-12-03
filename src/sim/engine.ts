import {
  ARCADE_LADDER_LENGTH,
  ARENA_MAX_X,
  ARENA_MIN_X,
  CLASH_DURATION_SEC,
  CLASH_MASH_DELTA,
  CLASH_MAX_BALANCE,
  DEFAULT_TINT,
  FIXED_DT,
  GROUND_Y,
  INTRO_FRAMES,
  MAX_FRAME_DT,
  MIRROR_P2_TINT,
  PUSHBOX_MAX_DY,
  PUSHBOX_MIN_DIST,
  ROUND_OVER_FRAMES,
  ROUND_TIMER_FRAMES,
  ROUNDS_TO_WIN,
  SIM_FPS,
} from '../config/constants';
import { CHARACTER_MANIFEST, ROSTER_ORDER, STAGE_MANIFEST } from '../content/manifest';
import { PALETTES } from '../content/roster';
import type {
  ChairSim,
  CharacterId,
  ClashSim,
  GameMode,
  HitLevel,
  KoDramaSim,
  MatchState,
  PaletteId,
  PartyModifiers,
  PlayerSide,
  ProjectileSim,
  RulesetId,
  SimEvent,
  TrainingConfig,
  VfxKey,
  WorldBox,
} from '../types/game';
import { CpuController } from './ai';
import { applyRawDamage, boxesOverlap, type SimContext } from './combat';
import { SeededRng } from './determinism';
import { FighterSim } from './fighter';
import { hasBit, InputBit, justPressed, packInput } from './inputCodec';

export class GameEngine implements SimContext {
  readonly p1: FighterSim;
  readonly p2: FighterSim;
  readonly projectiles: ProjectileSim[] = [];
  readonly partyMods: PartyModifiers = { bighead: false, sudden: false, turbo: false };
  readonly rng = new SeededRng(0x5f3759df);

  readonly trainingConfig: TrainingConfig = {
    showHitboxes: true,
    autoHeal: true,
    unlimitedMeter: true,
    forceCounterHit: false,
    dummyGuard: 'none',
    dummyStance: 'stand',
    recording: false,
    playingBack: false,
  };

  frame = 0;
  chair: ChairSim | null = null;
  clashState: ClashSim | null = null;
  koDrama: KoDramaSim | null = null;

  gameMode: GameMode = 'cpu-normal';
  ruleset: RulesetId = 'classic';
  matchState: MatchState = 'menu';
  isPaused = false;
  suppressEvents = false;
  currentStageIdx = 0;

  roundNum = 1;
  roundTimerFrames = ROUND_TIMER_FRAMES;
  introFrames = 0;
  roundOverFrames = 0;
  firstAttackDone = false;
  hitstopFrames = 0;
  shakeFrames = 0;
  nextProjId = 1;

  arcadeStage = 1;
  arcadeScore = 0;
  p1Palette: PaletteId = 'default';
  p2Palette: PaletteId = 'default';

  private accumulator = 0;
  private koSlowTick = 0;
  private events: SimEvent[] = [];
  private readonly cpu = new CpuController();
  private prevP1Mask = 0;
  private prevP2Mask = 0;
  private trainingDummyWasHit = false;
  private trainingRecordedMasks: number[] = [];
  private trainingPlayIdx = 0;

  selectedP1: CharacterId = 'tamer';
  selectedP2: CharacterId = 'abdelrahman';

  constructor() {
    this.p1 = new FighterSim(-1.8, 1, false, 'tamer');
    this.p2 = new FighterSim(1.8, -1, true, 'abdelrahman');
    this.syncSelectedTeams();
  }

  get roundTimer(): number {
    return Math.ceil(this.roundTimerFrames / SIM_FPS);
  }

  emit(event: SimEvent): void {
    if (this.suppressEvents) return;
    this.events.push(event);
  }

  drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  isTwoPlayerMode(): boolean {
    return this.gameMode === '2p' || this.gameMode === 'tag-2v2-2p';
  }

  isTagMode(): boolean {
    return this.gameMode === 'tag-2v2' || this.gameMode === 'tag-2v2-2p';
  }

  setPaused(paused: boolean): void {
    if (this.matchState === 'menu' || this.matchState === 'banter') {
      this.isPaused = false;
      return;
    }
    this.isPaused = paused;
  }

  setStage(idx: number): void {
    if (idx < 0 || idx >= STAGE_MANIFEST.length) return;
    this.currentStageIdx = idx;
  }

  setMode(mode: GameMode): void {
    this.gameMode = mode;
  }

  setRuleset(ruleset: RulesetId): void {
    this.ruleset = ruleset;
  }

  setPalettes(p1Pal: PaletteId, p2Pal: PaletteId): void {
    this.p1Palette = p1Pal;
    this.p2Palette = p2Pal;
    this.syncSelectedTeams();
  }

  toggleModifier(mod: keyof PartyModifiers): boolean {
    this.partyMods[mod] = !this.partyMods[mod];
    return this.partyMods[mod];
  }

  selectFighter(side: PlayerSide, cid: CharacterId): void {
    if (side === 'p1') this.selectedP1 = cid;
    else this.selectedP2 = cid;
    this.syncSelectedTeams();
  }

  syncSelectedTeams(): void {
    const remaining = ROSTER_ORDER.filter((id) => id !== this.selectedP1 && id !== this.selectedP2);
    const p1Partner = remaining[0] ?? ROSTER_ORDER.find((id) => id !== this.selectedP1) ?? 'salah';
    const p2Partner = remaining[1] ?? remaining[0] ?? ROSTER_ORDER.find((id) => id !== this.selectedP2) ?? 'ali';
    const p1Tint = PALETTES[this.p1Palette]?.tint ?? DEFAULT_TINT;
    const p2BaseTint = PALETTES[this.p2Palette]?.tint ?? DEFAULT_TINT;
    const p2PrimaryTint =
      this.selectedP1 === this.selectedP2 && this.p1Palette === this.p2Palette
        ? MIRROR_P2_TINT
        : p2BaseTint;

    this.p1.team = [
      { charId: this.selectedP1, name: CHARACTER_MANIFEST[this.selectedP1].name, tint: p1Tint },
      { charId: p1Partner, name: CHARACTER_MANIFEST[p1Partner].name, tint: p1Tint },
    ];
    this.p2.team = [
      { charId: this.selectedP2, name: CHARACTER_MANIFEST[this.selectedP2].name, tint: p2PrimaryTint },
      { charId: p2Partner, name: CHARACTER_MANIFEST[p2Partner].name, tint: p2BaseTint },
    ];

    this.p1.applyChar(this.selectedP1);
    this.p2.applyChar(this.selectedP2);
    this.emit({ type: 'hudDirty' });
  }

  prepareNewMatch(seed = 0x5f3759df): void {
    this.rng.setState(seed);
    this.frame = 0;
    this.p1.rounds = 0;
    this.p2.rounds = 0;
    this.p1.meter = 0;
    this.p2.meter = 0;
    this.roundNum = 1;
    this.isPaused = false;
    if (this.gameMode === 'arcade') {
      this.arcadeStage = 1;
      this.arcadeScore = 0;
      this.setupArcadeOpponent();
    }
    this.matchState = this.gameMode === 'training' || this.gameMode === 'online' || this.gameMode === 'replay' ? 'intro' : 'banter';
    this.syncSelectedTeams();
  }

  setupArcadeOpponent(): void {
    const rivals = ROSTER_ORDER.filter((id) => id !== this.selectedP1);
    const pick = rivals[(this.arcadeStage - 1) % rivals.length] ?? 'abdelrahman';
    this.selectedP2 = pick;
    this.currentStageIdx = (this.arcadeStage * 2) % STAGE_MANIFEST.length;
  }

  startRound(): void {
    this.matchState = this.gameMode === 'training' ? 'fighting' : 'intro';
    this.isPaused = false;
    this.introFrames = this.gameMode === 'training' ? 0 : INTRO_FRAMES;
    this.roundOverFrames = 0;
    this.koDrama = null;
    this.clashState = null;
    this.roundTimerFrames = ROUND_TIMER_FRAMES;
    this.firstAttackDone = false;
    this.hitstopFrames = 0;
    this.shakeFrames = 0;
    this.prevP1Mask = 0;
    this.prevP2Mask = 0;
    this.trainingDummyWasHit = false;
    this.cpu.reset();

    this.p1.resetRound(-1.8, 1, this.partyMods.sudden);
    this.p2.resetRound(1.8, -1, this.partyMods.sudden);

    if (this.gameMode === 'training' && this.trainingConfig.unlimitedMeter) {
      this.p1.meter = 100;
      this.p2.meter = 100;
    }

    this.projectiles.length = 0;
    this.chair = null;
    if (STAGE_MANIFEST[this.currentStageIdx].id === 'heliopolis_ahwa' || this.ruleset === 'party-chaos') {
      this.spawnAhwaChair();
    }

    this.emit({ type: 'koSpeedlines', active: false });
    this.emit({ type: 'koActions', show: false });
    this.emit({ type: 'clashEnd' });
    this.emit({ type: 'hudDirty' });

    if (this.gameMode === 'training') {
      this.emit({ type: 'banner', main: 'TRAINING', sub: 'PRACTICE & FRAME DATA', holdMs: 900 });
    } else {
      this.emit({ type: 'sfx', sound: 'round' });
      const subTitle =
        this.gameMode === 'arcade'
          ? `ARCADE STAGE ${this.arcadeStage}/${ARCADE_LADDER_LENGTH} · ${STAGE_MANIFEST[this.currentStageIdx].title}`
          : STAGE_MANIFEST[this.currentStageIdx].title;
      this.emit({
        type: 'banner',
        main: `ROUND ${this.roundNum}`,
        sub: subTitle,
        holdMs: 1100,
      });
    }
  }

  returnToMenu(): void {
    this.matchState = 'menu';
    this.isPaused = false;
    this.koDrama = null;
    this.clashState = null;
    this.projectiles.length = 0;
    this.chair = null;
    this.emit({ type: 'koSpeedlines', active: false });
    this.emit({ type: 'koActions', show: false });
    this.emit({ type: 'clashEnd' });
  }

  toggleTrainingRecording(): void {
    if (!this.trainingConfig.recording) {
      this.trainingRecordedMasks = [];
      this.trainingConfig.playingBack = false;
      this.trainingConfig.recording = true;
    } else {
      this.trainingConfig.recording = false;
    }
  }

  toggleTrainingPlayback(): void {
    if (this.trainingRecordedMasks.length === 0) return;
    this.trainingConfig.recording = false;
    this.trainingConfig.playingBack = !this.trainingConfig.playingBack;
    this.trainingPlayIdx = 0;
  }

  mashClash(dir: 1 | -1): void {
    if (!this.clashState || this.isPaused || this.matchState !== 'fighting') return;
    this.clashState.balance = Math.max(
      -CLASH_MAX_BALANCE,
      Math.min(CLASH_MAX_BALANCE, this.clashState.balance + dir * CLASH_MASH_DELTA)
    );
    this.emit({ type: 'sfx', sound: 'clashTick', arg: dir });
    this.spawnHitSpark(
      this.clashState.x + this.clashState.balance * 0.04,
      this.clashState.y,
      dir > 0 ? 0xfde047 : 0x38bdf8,
      4
    );
    this.emit({ type: 'clashUpdate', balance: this.clashState.balance, timer: this.clashState.timer });
    if (Math.abs(this.clashState.balance) >= CLASH_MAX_BALANCE) {
      this.resolveClash();
    }
  }

  spawnVfx(
    texKey: VfxKey,
    x: number,
    y: number,
    vx: number,
    vy: number,
    scale: number,
    life: number,
    ownerSide: PlayerSide | null,
    dmg = 0,
    spin = 0,
    grav = 0,
    kd = false,
    paintHit = false,
    meterDrain = 0,
    chipDmg = 18,
    guardDmg = 12,
    hitstunFrames = 22,
    blockstunFrames = 14,
    hitLevel: HitLevel = 'mid'
  ): void {
    this.projectiles.push({
      id: this.nextProjId++,
      texKey,
      x,
      y,
      vx,
      vy,
      scale,
      life,
      maxLife: life,
      ownerSide,
      dmg,
      chipDmg,
      guardDmg,
      hitstunFrames,
      blockstunFrames,
      hitLevel,
      hit: false,
      spin,
      rotZ: 0,
      grav,
      kd,
      paintHit,
      meterDrain,
      isSpark: false,
      sparkColor: 0xffffff,
      tintHex: 0xffffff,
    });
  }

  spawnHitSpark(x: number, y: number, color = 0xfbbf24, count = 8): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 3) * 0.14;
      const spd = 2.4 + (i % 4) * 0.8;
      const life = 0.28 + (i % 3) * 0.04;
      this.projectiles.push({
        id: this.nextProjId++,
        texKey: null,
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        scale: 0.11,
        life,
        maxLife: 0.38,
        ownerSide: null,
        dmg: 0,
        chipDmg: 0,
        guardDmg: 0,
        hitstunFrames: 0,
        blockstunFrames: 0,
        hitLevel: 'mid',
        hit: true,
        spin: 8,
        rotZ: 0,
        grav: 0,
        kd: false,
        paintHit: false,
        meterDrain: 0,
        isSpark: true,
        sparkColor: color,
        tintHex: color,
      });
    }
  }

  triggerKo(atk: FighterSim, def: FighterSim): void {
    def.vy = 4.6;
    def.setState('knockdown', true);
    this.hitstopFrames = 7;
    this.koSlowTick = 0;
    this.koDrama = {
      timer: 1.15,
      focusX: (atk.x + def.x) * 0.5,
      focusY: Math.max(1.25, def.y + 1.05),
    };
    this.emit({ type: 'koSpeedlines', active: true });
    this.endRound(atk);
  }

  getDebugBoxes(): WorldBox[] {
    const boxes: WorldBox[] = [];
    boxes.push(this.p1.getPushbox(), this.p1.getHurtbox());
    const p1Hit = this.p1.getActiveHitbox();
    if (p1Hit) boxes.push(p1Hit);

    boxes.push(this.p2.getPushbox(), this.p2.getHurtbox());
    const p2Hit = this.p2.getActiveHitbox();
    if (p2Hit) boxes.push(p2Hit);

    for (const v of this.projectiles) {
      if (!v.ownerSide || v.hit || v.dmg <= 0) continue;
      boxes.push({
        x: v.x,
        y: v.y,
        halfW: 0.25 + v.scale * 0.3,
        halfH: 0.25 + v.scale * 0.3,
        kind: 'hitbox',
      });
    }
    return boxes;
  }

  step(rawDt: number, p1Mask: number, p2LocalMask: number): number {
    if (this.isPaused) return 0;
    const clampedDt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));
    this.accumulator += clampedDt;
    let stepsRun = 0;
    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      this.stepFrame(p1Mask, p2LocalMask);
      stepsRun++;
    }
    return stepsRun;
  }

  stepFrame(p1Mask: number, p2LocalMask: number): void {
    if (this.isPaused) return;
    this.frame++;

    if (this.hitstopFrames > 0) {
      this.hitstopFrames--;
      return;
    }

    if (this.clashState) {
      this.handleClashInputs(p1Mask, p2LocalMask);
      this.stepClash(FIXED_DT);
      return;
    }

    if (this.koDrama) {
      this.koDrama.timer -= FIXED_DT;
      this.koSlowTick++;
      if (this.koDrama.timer <= 0) {
        this.koDrama = null;
        this.emit({ type: 'koSpeedlines', active: false });
      }
      if (this.koSlowTick % 4 !== 0) {
        return;
      }
    }

    const turboActive =
      (this.partyMods.turbo || this.ruleset === 'turbo-anime') && this.matchState === 'fighting';
    const subSteps = turboActive && this.frame % 2 === 0 ? 2 : 1;

    for (let s = 0; s < subSteps; s++) {
      this.runSingleSimTick(s === 0 ? p1Mask : p1Mask & 0x1f, s === 0 ? p2LocalMask : p2LocalMask & 0x1f);
    }
  }

  private runSingleSimTick(p1Mask: number, p2LocalMask: number): void {
    if (this.matchState === 'intro') {
      this.introFrames--;
      if (this.introFrames <= 0) {
        this.matchState = 'fighting';
        this.emit({ type: 'banner', main: 'FIGHT!', sub: '', holdMs: 750 });
      }
    } else if (this.matchState === 'round_over') {
      this.roundOverFrames--;
      if (this.roundOverFrames <= 0) {
        this.roundNum++;
        this.startRound();
        return;
      }
    }

    if (this.matchState === 'fighting') {
      let effectiveP1 = p1Mask;
      let effectiveP2 = p2LocalMask;

      if (this.gameMode === 'training') {
        if (this.trainingConfig.recording) {
          this.trainingRecordedMasks.push(p1Mask);
          effectiveP1 = 0;
          effectiveP2 = p1Mask;
        } else if (this.trainingConfig.playingBack && this.trainingRecordedMasks.length > 0) {
          effectiveP2 = this.trainingRecordedMasks[this.trainingPlayIdx % this.trainingRecordedMasks.length];
          this.trainingPlayIdx++;
        } else {
          effectiveP2 = this.getTrainingDummyMask();
        }
      } else if (!this.isTwoPlayerMode() && this.gameMode !== 'online' && this.gameMode !== 'replay') {
        effectiveP2 = this.cpu.computeInputMask(this, this.p2, this.p1, this.gameMode, this.partyMods);
      }

      this.p1.updateFixed(this, effectiveP1, this.p2, this.partyMods, this.ruleset, true);
      this.p2.updateFixed(this, effectiveP2, this.p1, this.partyMods, this.ruleset, true);
      this.resolvePushboxes();

      if (this.gameMode === 'training') {
        this.updateTrainingAssist();
      } else {
        this.roundTimerFrames = Math.max(0, this.roundTimerFrames - 1);
        if (this.roundTimerFrames % SIM_FPS === 0) {
          this.emit({ type: 'hudDirty' });
        }
        if (this.roundTimerFrames <= 0) {
          this.endRound(this.p1.hp >= this.p2.hp ? this.p1 : this.p2);
        }
      }

      this.prevP1Mask = effectiveP1;
      this.prevP2Mask = effectiveP2;
    } else {
      this.p1.updateFixed(this, 0, this.p2, this.partyMods, this.ruleset, false);
      this.p2.updateFixed(this, 0, this.p1, this.partyMods, this.ruleset, false);
      this.resolvePushboxes();
    }

    if (this.matchState === 'fighting') {
      this.stepChair(FIXED_DT);
      this.detectProjectileClash();
    }

    this.stepProjectiles(FIXED_DT);
  }

  private getTrainingDummyMask(): number {
    if (this.trainingConfig.dummyStance === 'cpu') {
      return this.cpu.computeInputMask(this, this.p2, this.p1, 'cpu-normal', this.partyMods);
    }

    const hold = {
      left: false,
      right: false,
      up: this.trainingConfig.dummyStance === 'jump',
      down: this.trainingConfig.dummyStance === 'crouch',
      guard: false,
    };

    if (this.p2.state === 'hit' || this.p2.state === 'knockdown') {
      this.trainingDummyWasHit = true;
    } else if (this.p1.comboCount === 0 && !this.p1.isBusy()) {
      this.trainingDummyWasHit = false;
    }

    if (this.trainingConfig.dummyGuard === 'all') {
      hold.guard = true;
    } else if (this.trainingConfig.dummyGuard === 'after_first' && this.trainingDummyWasHit) {
      hold.guard = true;
    }
    return packInput(hold, []);
  }

  private updateTrainingAssist(): void {
    if (this.trainingConfig.unlimitedMeter) {
      if (this.p1.meter < 100) this.p1.meter = 100;
      if (this.p2.meter < 100) this.p2.meter = 100;
    }
    if (this.trainingConfig.autoHeal && this.p1.comboCount === 0 && !this.p2.isBusy()) {
      if (this.p2.hp < this.p2.maxHp) {
        this.p2.hp = Math.min(this.p2.maxHp, this.p2.hp + 15);
        this.emit({ type: 'hudDirty' });
      }
      if (this.p1.hp < this.p1.maxHp) {
        this.p1.hp = Math.min(this.p1.maxHp, this.p1.hp + 15);
        this.emit({ type: 'hudDirty' });
      }
    }
  }

  private handleClashInputs(p1Mask: number, p2LocalMask: number): void {
    if (justPressed(p1Mask, this.prevP1Mask, InputBit.LIGHT)) {
      this.mashClash(1);
    }
    if (
      (this.isTwoPlayerMode() || this.gameMode === 'online' || this.gameMode === 'replay') &&
      justPressed(p2LocalMask, this.prevP2Mask, InputBit.LIGHT)
    ) {
      this.mashClash(-1);
    }
    this.prevP1Mask = p1Mask;
    this.prevP2Mask = p2LocalMask;
  }

  private resolvePushboxes(): void {
    const dx = this.p2.x - this.p1.x;
    if (Math.abs(dx) < PUSHBOX_MIN_DIST && Math.abs(this.p1.y - this.p2.y) < PUSHBOX_MAX_DY) {
      const push = (PUSHBOX_MIN_DIST - Math.abs(dx)) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      this.p1.x = Math.max(ARENA_MIN_X, Math.min(ARENA_MAX_X, this.p1.x - dir * push));
      this.p2.x = Math.max(ARENA_MIN_X, Math.min(ARENA_MAX_X, this.p2.x + dir * push));
    }
  }

  private spawnAhwaChair(): void {
    this.chair = {
      x: (this.rng.next() - 0.5) * 1.4,
      y: GROUND_Y + 0.46,
      vx: 0,
      vy: 0,
      rotZ: 0,
      kicked: false,
      ownerSide: null,
      hit: false,
    };
  }

  private stepChair(dt: number): void {
    const c = this.chair;
    if (!c || !c.kicked) return;
    c.vy -= 12.0 * dt;
    c.x += c.vx * dt;
    c.y = Math.max(GROUND_Y + 0.42, c.y + c.vy * dt);
    c.rotZ -= c.vx * 1.8 * dt;
    const owner = c.ownerSide === 'p1' ? this.p1 : this.p2;
    const tgt = c.ownerSide === 'p1' ? this.p2 : this.p1;
    if (!c.hit && Math.abs(c.x - tgt.x) < 0.78 && Math.abs(c.y - (tgt.y + 0.9)) < 1.0) {
      c.hit = true;
      this.emit({ type: 'sfx', sound: 'clang' });
      applyRawDamage(this, owner, tgt, 150, 5.0, true, false);
    }
    if (Math.abs(c.x) > 5.5) {
      this.chair = null;
    }
  }

  private detectProjectileClash(): void {
    if (this.clashState) return;
    for (let i = 0; i < this.projectiles.length; i++) {
      const a = this.projectiles[i];
      if (!a.ownerSide || a.hit || a.dmg <= 0) continue;
      for (let j = i + 1; j < this.projectiles.length; j++) {
        const b = this.projectiles[j];
        if (!b.ownerSide || b.hit || b.dmg <= 0 || a.ownerSide === b.ownerSide) continue;
        if (Math.abs(a.x - b.x) < 0.72 && Math.abs(a.y - b.y) < 0.88) {
          const p1Proj = a.ownerSide === 'p1' ? a : b;
          const p2Proj = a.ownerSide === 'p1' ? b : a;
          this.startClash(p1Proj, p2Proj);
          return;
        }
      }
    }
  }

  private startClash(p1Proj: ProjectileSim, p2Proj: ProjectileSim): void {
    const mx = (p1Proj.x + p2Proj.x) * 0.5;
    const my = (p1Proj.y + p2Proj.y) * 0.5;
    p1Proj.x = mx - 0.18;
    p1Proj.y = my;
    p2Proj.x = mx + 0.18;
    p2Proj.y = my;
    p1Proj.scale *= 1.24;
    p2Proj.scale *= 1.24;
    p1Proj.life = Math.max(p1Proj.life, 2.6);
    p1Proj.maxLife = Math.max(p1Proj.maxLife, 2.6);
    p2Proj.life = Math.max(p2Proj.life, 2.6);
    p2Proj.maxLife = Math.max(p2Proj.maxLife, 2.6);

    this.clashState = {
      p1ProjId: p1Proj.id,
      p2ProjId: p2Proj.id,
      x: mx,
      y: my,
      timer: CLASH_DURATION_SEC,
      balance: 0,
      cpuMashAcc: 0,
      sparkAcc: 0,
    };
    this.emit({ type: 'sfx', sound: 'clashStart' });
    this.spawnHitSpark(mx, my, 0xfde047, 16);
    this.emit({ type: 'clashStart', mode: this.gameMode });
  }

  private stepClash(dt: number): void {
    const c = this.clashState;
    if (!c) return;
    c.timer -= dt;
    c.sparkAcc += dt;
    if (c.sparkAcc >= 0.08) {
      c.sparkAcc = 0;
      this.spawnHitSpark(c.x + c.balance * 0.04, c.y, 0xfde047, 3);
    }

    if (!this.isTwoPlayerMode() && this.gameMode !== 'online' && this.gameMode !== 'replay') {
      c.cpuMashAcc += dt;
      const cpuInterval = this.gameMode === 'cpu-hard' || this.gameMode === 'arcade' ? 0.175 : 0.245;
      if (c.cpuMashAcc >= cpuInterval) {
        c.cpuMashAcc = 0;
        this.mashClash(-1);
        if (!this.clashState) return;
      }
    }

    const p1Proj = this.projectiles.find((p) => p.id === c.p1ProjId);
    const p2Proj = this.projectiles.find((p) => p.id === c.p2ProjId);
    const shift = c.balance * 0.035;
    if (p1Proj) {
      p1Proj.x = c.x - 0.16 + shift + Math.sin(c.timer * 45) * 0.025;
      p1Proj.rotZ += dt * 14;
    }
    if (p2Proj) {
      p2Proj.x = c.x + 0.16 + shift + Math.cos(c.timer * 45) * 0.025;
      p2Proj.rotZ -= dt * 14;
    }

    this.emit({ type: 'clashUpdate', balance: c.balance, timer: c.timer });
    if (c.timer <= 0) {
      this.resolveClash();
    }
  }

  private resolveClash(): void {
    const c = this.clashState;
    if (!c) return;
    this.clashState = null;
    this.emit({ type: 'clashEnd' });

    const p1Won = c.balance >= 0;
    const winnerSide: PlayerSide = p1Won ? 'p1' : 'p2';
    const winProj = this.projectiles.find((p) => p.id === (p1Won ? c.p1ProjId : c.p2ProjId));
    const loseProj = this.projectiles.find((p) => p.id === (p1Won ? c.p2ProjId : c.p1ProjId));

    if (loseProj) {
      loseProj.hit = true;
      loseProj.life = 0;
    }
    this.spawnHitSpark(c.x, c.y, p1Won ? 0xfde047 : 0x38bdf8, 18);

    if (winProj) {
      winProj.ownerSide = winnerSide;
      winProj.hit = false;
      winProj.dmg = Math.max(200, Math.round(winProj.dmg * 2));
      winProj.kd = true;
      winProj.grav = 0;
      winProj.vx = (p1Won ? 1 : -1) * 8.4;
      winProj.vy = 0.25;
      winProj.life = 1.5;
      winProj.maxLife = 1.5;
      winProj.scale *= 1.12;
      winProj.tintHex = 0xfde047;
    }

    this.emit({ type: 'sfx', sound: 'clashWin' });
    this.shakeFrames = Math.max(this.shakeFrames, 19);
    this.hitstopFrames = 6;
    this.emit({ type: 'notice', side: winnerSide, text: '⚡ كسبت التصادم! 2× DMG!' });
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const v = this.projectiles[i];
      v.life -= dt;
      if (v.grav !== 0) v.vy -= v.grav * dt;
      v.x += v.vx * dt;
      v.y += v.vy * dt;

      if (v.grav !== 0 && v.y <= GROUND_Y + 0.18) {
        v.y = GROUND_Y + 0.18;
        v.vy = Math.abs(v.vy) * 0.32;
        v.vx *= 0.65;
        if (v.ownerSide && !v.hit) {
          v.hit = true;
          this.emit({ type: 'sfx', sound: 'clang' });
          this.spawnHitSpark(v.x, GROUND_Y + 0.2, 0x94a3b8, 5);
        }
      }

      if (v.spin !== 0) {
        v.rotZ += v.spin * dt;
      }

      if (v.ownerSide && !v.hit && this.matchState === 'fighting') {
        const owner = v.ownerSide === 'p1' ? this.p1 : this.p2;
        const target = v.ownerSide === 'p1' ? this.p2 : this.p1;
        const hurtbox = target.getHurtbox();
        const projBox: WorldBox = {
          x: v.x,
          y: v.y,
          halfW: 0.25 + v.scale * 0.3,
          halfH: 0.25 + v.scale * 0.3,
          kind: 'hitbox',
        };

        if (boxesOverlap(projBox, hurtbox)) {
          v.hit = true;
          if (v.kd) this.emit({ type: 'sfx', sound: 'clang' });
          const outcome = applyRawDamage(
            this,
            owner,
            target,
            v.dmg,
            v.kd ? 4.4 : 2.8,
            v.kd,
            false,
            v.hitLevel,
            v.dmg > 0 ? v.chipDmg / v.dmg : 0.2,
            v.meterDrain,
            v.hitstunFrames,
            v.blockstunFrames,
            v.guardDmg
          );
          if (v.paintHit && outcome === 'hit') {
            this.emit({ type: 'sfx', sound: 'paintSplash' });
            target.paintFrames = Math.round(5.5 * SIM_FPS);
            this.spawnVfx('paint_splatter', target.x, target.y + 1.15, 0, 0, 1.35, 0.55, null, 0, 3);
            this.emit({ type: 'notice', side: owner.side, text: '🎨 اتمسحت ألوان! PAINTED!' });
          }
          v.life = Math.min(v.life, 0.12);
        }
      }

      if (v.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private endRound(winner: FighterSim): void {
    this.matchState = 'round_over';
    this.emit({ type: 'sfx', sound: 'ko' });
    winner.rounds++;
    winner.setState('victory', true);
    this.emit({ type: 'hudDirty' });

    const isPerfect = winner.hp === winner.maxHp;
    const isClose = winner.hp <= winner.maxHp * 0.25;
    const koSub = isClose ? 'كسبت بالعافية! CLUTCH WIN!' : 'القهوة على حسابك! COFFEE ON YOU!';
    const winName = `${winner.team[winner.activeIdx].name} WINS!`;

    if (this.gameMode === 'arcade' && winner === this.p1) {
      this.arcadeScore += Math.round(winner.hp * 2 + this.roundTimer * 25);
    }

    if (winner.rounds >= ROUNDS_TO_WIN) {
      if (this.gameMode === 'arcade' && winner === this.p1 && this.arcadeStage < ARCADE_LADDER_LENGTH) {
        this.arcadeStage++;
        this.roundNum = 1;
        this.p1.rounds = 0;
        this.p2.rounds = 0;
        this.setupArcadeOpponent();
        this.syncSelectedTeams();
        this.roundOverFrames = ROUND_OVER_FRAMES;
        this.emit({
          type: 'banner',
          main: 'STAGE CLEAR!',
          sub: `NEXT RIVAL: ${CHARACTER_MANIFEST[this.selectedP2].name} · SCORE ${this.arcadeScore}`,
          holdMs: 2100,
        });
        return;
      }

      this.matchState = 'match_over';
      const arcadeTag =
        this.gameMode === 'arcade'
          ? winner === this.p1
            ? `🏆 ARCADE CHAMPION! SCORE ${this.arcadeScore}`
            : `ARCADE OVER · SCORE ${this.arcadeScore}`
          : `${winName} · ${koSub}`;
      this.emit({
        type: 'banner',
        main: isPerfect ? 'PERFECT K.O.!' : 'K.O.!',
        sub: arcadeTag,
        holdMs: 0,
      });
      this.emit({ type: 'koActions', show: true });
    } else {
      this.roundOverFrames = ROUND_OVER_FRAMES;
      this.emit({
        type: 'banner',
        main: isPerfect ? 'PERFECT!' : 'K.O.!',
        sub: `${winName} · ${koSub}`,
        holdMs: 2100,
      });
    }
  }
}

export function hasActionTap(mask: number, prevMask: number, bit: number): boolean {
  return hasBit(mask, bit) && justPressed(mask, prevMask, bit);
}
