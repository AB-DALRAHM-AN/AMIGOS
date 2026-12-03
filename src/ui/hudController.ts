import type { AdaptiveMusicEngine } from '../audio/bgm';
import type { SoundEngine } from '../audio/sfx';
import { resolveAssetUrl } from '../config/constants';
import { CHARACTER_MANIFEST, STAGE_MANIFEST } from '../content/manifest';
import { detectTouchDevice } from '../input/inputManager';
import type { ArenaRenderer } from '../render/arenaRenderer';
import type { GameEngine } from '../sim/engine';
import type { FighterSim } from '../sim/fighter';
import type { CharacterId, FrameDataSnapshot, GameMode, PlayerSide, SimEvent } from '../types/game';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

function setPadButtonLabel(btn: HTMLElement, label: string): void {
  const firstNode = btn.firstChild;
  if (firstNode && firstNode.nodeType === Node.TEXT_NODE) {
    if (firstNode.textContent !== label) firstNode.textContent = label;
  } else {
    btn.prepend(document.createTextNode(label));
  }
}

interface SideHudCache {
  portrait: string;
  name: string;
  partnerName: string;
  partnerHp: number;
  hpPct: number;
  guardPct: number;
  critical: boolean;
  lvText: string;
  lvMax: boolean;
  meter: number;
  comboCount: number;
  rounds: number;
}

function createSideCache(): SideHudCache {
  return {
    portrait: '',
    name: '',
    partnerName: '',
    partnerHp: -1,
    hpPct: -1,
    guardPct: -1,
    critical: false,
    lvText: '',
    lvMax: false,
    meter: -1,
    comboCount: -1,
    rounds: -1,
  };
}

export class HudController {
  private readonly p1PortraitImg = mustEl<HTMLImageElement>('p1-portrait-img');
  private readonly p2PortraitImg = mustEl<HTMLImageElement>('p2-portrait-img');
  private readonly banterP1Img = mustEl<HTMLImageElement>('banter-p1-img');
  private readonly banterP2Img = mustEl<HTMLImageElement>('banter-p2-img');
  private readonly p1NameLabel = mustEl<HTMLElement>('p1-name-label');
  private readonly p2NameLabel = mustEl<HTMLElement>('p2-name-label');
  private readonly p1PartnerName = mustEl<HTMLElement>('p1-partner-name');
  private readonly p2PartnerName = mustEl<HTMLElement>('p2-partner-name');
  private readonly p1PartnerHp = mustEl<HTMLElement>('p1-partner-hp');
  private readonly p2PartnerHp = mustEl<HTMLElement>('p2-partner-hp');
  private readonly p1Hp = mustEl<HTMLElement>('p1-hp');
  private readonly p1HpLag = mustEl<HTMLElement>('p1-hp-lag');
  private readonly p2Hp = mustEl<HTMLElement>('p2-hp');
  private readonly p2HpLag = mustEl<HTMLElement>('p2-hp-lag');
  private readonly p1HpFrame = mustEl<HTMLElement>('p1-hp-frame');
  private readonly p2HpFrame = mustEl<HTMLElement>('p2-hp-frame');
  private readonly p1Guard = mustEl<HTMLElement>('p1-guard');
  private readonly p2Guard = mustEl<HTMLElement>('p2-guard');
  private readonly p1Lv = mustEl<HTMLElement>('p1-lv');
  private readonly p2Lv = mustEl<HTMLElement>('p2-lv');
  private readonly p1Meter = mustEl<HTMLElement>('p1-meter');
  private readonly p2Meter = mustEl<HTMLElement>('p2-meter');
  private readonly timerVal = mustEl<HTMLElement>('timer-val');
  private readonly stagePill = mustEl<HTMLElement>('stage-pill');
  private readonly comboP1 = mustEl<HTMLElement>('combo-p1');
  private readonly comboP2 = mustEl<HTMLElement>('combo-p2');
  private readonly tagP1 = mustEl<HTMLElement>('tag-p1');
  private readonly tagP2 = mustEl<HTMLElement>('tag-p2');
  private readonly p1Gems = Array.from(document.querySelectorAll<HTMLElement>('#p1-rounds .sf-gem'));
  private readonly p2Gems = Array.from(document.querySelectorAll<HTMLElement>('#p2-rounds .sf-gem'));

  private readonly padDb = mustEl<HTMLElement>('pad-db');
  private readonly padLt = mustEl<HTMLElement>('pad-lt');
  private readonly padAsab = mustEl<HTMLElement>('pad-asab');
  private readonly padRage = mustEl<HTMLElement>('pad-rage');
  private readonly padTag = mustEl<HTMLElement>('pad-tag');
  private readonly padSp1 = mustEl<HTMLElement>('pad-sp1');
  private readonly padSp2 = mustEl<HTMLElement>('pad-sp2');
  private readonly padUlt = mustEl<HTMLElement>('pad-ult');

  private readonly centerBanner = mustEl<HTMLElement>('center-banner');
  private readonly bannerMain = mustEl<HTMLElement>('banner-main');
  private readonly bannerSub = mustEl<HTMLElement>('banner-sub');
  private readonly koSpeedlines = mustEl<HTMLElement>('ko-speedlines');
  private readonly koActions = mustEl<HTMLElement>('ko-actions');
  private readonly clashOverlay = mustEl<HTMLElement>('clash-overlay');
  private readonly clashPrompt = mustEl<HTMLElement>('clash-prompt');
  private readonly clashP1Fill = mustEl<HTMLElement>('clash-p1-fill');
  private readonly clashPuck = mustEl<HTMLElement>('clash-puck');
  private readonly hazardToast = mustEl<HTMLElement>('hazard-toast');
  private readonly lyricToast = mustEl<HTMLElement>('lyric-toast');
  private readonly hackOverlay = mustEl<HTMLElement>('hack-overlay');
  private readonly superFlash = mustEl<HTMLElement>('super-flash');
  private readonly superCutin = mustEl<HTMLElement>('super-cutin');
  private readonly superCutinImg = mustEl<HTMLImageElement>('super-cutin-img');
  private readonly superCutinName = mustEl<HTMLElement>('super-cutin-name');
  private readonly cinemaTop = mustEl<HTMLElement>('cinema-top');
  private readonly cinemaBot = mustEl<HTMLElement>('cinema-bot');
  private readonly pauseDrawer = mustEl<HTMLElement>('pause-drawer');
  private readonly pauseBackdrop = mustEl<HTMLElement>('pause-backdrop');

  private readonly cacheP1 = createSideCache();
  private readonly cacheP2 = createSideCache();
  private prevTimerText = '';
  private prevStagePill = '';
  private prevPadChar: CharacterId | null = null;
  private readonly prevPadLocked: Record<string, boolean> = {};

  private bannerTimeout: number | undefined;
  private hazardTimer: number | undefined;
  private lyricTimer: number | undefined;
  private hackTimer: number | undefined;
  private flashTimer: number | undefined;
  private cutinTimer: number | undefined;
  private cinemaTimer: number | undefined;
  private p1NoticeTimer: number | undefined;
  private p2NoticeTimer: number | undefined;

  onFrameData: ((fd: FrameDataSnapshot) => void) | null = null;
  onMatchOver: ((engine: GameEngine) => void) | null = null;

  constructor(
    private readonly sfx: SoundEngine,
    private readonly bgm: AdaptiveMusicEngine,
    private readonly renderer: ArenaRenderer
  ) {}

  setPauseOpen(open: boolean): void {
    this.pauseDrawer.classList.toggle('show', open);
    this.pauseBackdrop.classList.toggle('show', open);
  }

  isPauseOpen(): boolean {
    return this.pauseDrawer.classList.contains('show');
  }

  processEvents(events: readonly SimEvent[], engine: GameEngine): void {
    let needsHud = false;
    for (const ev of events) {
      switch (ev.type) {
        case 'sfx':
          this.sfx.play(ev.sound, ev.arg);
          if (ev.sound === 'parry') {
            this.renderer.triggerCombatFlash((engine.p1.x + engine.p2.x) * 0.5, 0xfde047, 5.5);
          } else if (ev.sound === 'guardCrush') {
            this.renderer.triggerCombatFlash((engine.p1.x + engine.p2.x) * 0.5, 0xef4444, 6.0);
          }
          break;
        case 'notice':
          this.showNotice(ev.side, ev.text);
          break;
        case 'hazardToast':
          this.showHazardToast(ev.text, ev.ms ?? 1800);
          break;
        case 'lyricToast':
          this.showLyricToast();
          break;
        case 'superFlash':
          this.triggerSuperFlash(ev.charId);
          this.renderer.triggerCombatFlash(engine.p1.x, 0x22d3ee, 7.0);
          break;
        case 'cinemaCutIn':
          this.triggerCinemaCutIn();
          break;
        case 'hackOverlay':
          this.triggerHackOverlay();
          break;
        case 'banner':
          this.showBanner(ev.main, ev.sub, ev.holdMs);
          break;
        case 'koSpeedlines':
          this.koSpeedlines.classList.toggle('active', ev.active);
          break;
        case 'koActions':
          this.koActions.classList.toggle('show', ev.show);
          if (ev.show && this.onMatchOver) {
            this.onMatchOver(engine);
          }
          break;
        case 'clashStart':
          this.showClashStart(ev.mode);
          break;
        case 'clashUpdate':
          this.updateClash(ev.balance, ev.timer);
          break;
        case 'clashEnd':
          this.clashOverlay.classList.remove('show');
          break;
        case 'frameData':
          if (this.onFrameData) this.onFrameData(ev.data);
          break;
        case 'hudDirty':
          needsHud = true;
          break;
      }
    }
    if (needsHud) this.sync(engine);
  }

  sync(engine: GameEngine): void {
    this.syncSide(
      engine,
      engine.p1,
      this.cacheP1,
      this.p1PortraitImg,
      this.banterP1Img,
      this.p1NameLabel,
      this.p1PartnerName,
      this.p1PartnerHp,
      this.p1Hp,
      this.p1HpLag,
      this.p1HpFrame,
      this.p1Guard,
      this.p1Lv,
      this.p1Meter,
      this.comboP1,
      this.p1Gems
    );
    this.syncSide(
      engine,
      engine.p2,
      this.cacheP2,
      this.p2PortraitImg,
      this.banterP2Img,
      this.p2NameLabel,
      this.p2PartnerName,
      this.p2PartnerHp,
      this.p2Hp,
      this.p2HpLag,
      this.p2HpFrame,
      this.p2Guard,
      this.p2Lv,
      this.p2Meter,
      this.comboP2,
      this.p2Gems
    );

    const timerText = engine.gameMode === 'training' ? '∞' : String(engine.roundTimer).padStart(2, '0');
    if (this.prevTimerText !== timerText) {
      this.prevTimerText = timerText;
      this.timerVal.textContent = timerText;
    }

    const st = STAGE_MANIFEST[engine.currentStageIdx];
    const modTags: string[] = [];
    if (engine.partyMods.bighead) modTags.push('🤪');
    if (engine.partyMods.sudden) modTags.push('💀1HP');
    if (engine.partyMods.turbo) modTags.push('⚡2×');
    const pill = st.title.toUpperCase() + (modTags.length ? ' · ' + modTags.join(' ') : '');
    if (this.prevStagePill !== pill) {
      this.prevStagePill = pill;
      this.stagePill.textContent = pill;
    }

    const isLowHp =
      engine.p1.hp <= engine.p1.maxHp * 0.3 || engine.p2.hp <= engine.p2.maxHp * 0.3;
    this.bgm.setIntensity(engine.roundNum >= 3 || isLowHp);

    this.syncPadButtons(engine);
  }

  private syncSide(
    engine: GameEngine,
    f: FighterSim,
    cache: SideHudCache,
    portraitImg: HTMLImageElement,
    banterImg: HTMLImageElement,
    nameEl: HTMLElement,
    partnerNameEl: HTMLElement,
    partnerHpEl: HTMLElement,
    hpEl: HTMLElement,
    hpLagEl: HTMLElement,
    hpFrameEl: HTMLElement,
    guardEl: HTMLElement,
    lvEl: HTMLElement,
    meterEl: HTMLElement,
    comboEl: HTMLElement,
    gems: HTMLElement[]
  ): void {
    const portraitUrl = resolveAssetUrl(CHARACTER_MANIFEST[f.charId].portrait);
    if (cache.portrait !== portraitUrl) {
      cache.portrait = portraitUrl;
      portraitImg.src = portraitUrl;
      banterImg.src = resolveAssetUrl(CHARACTER_MANIFEST[f.team[0].charId].portrait);
    }

    const activeName = f.team[f.activeIdx].name;
    const displayName =
      f.isP2 && !engine.isTwoPlayerMode() && engine.gameMode !== 'online' && engine.gameMode !== 'replay'
        ? engine.gameMode === 'training'
          ? `${activeName} (DUMMY)`
          : `${activeName} (${engine.gameMode === 'cpu-hard' || engine.gameMode === 'arcade' ? 'HARD' : 'CPU'})`
        : activeName;
    if (cache.name !== displayName) {
      cache.name = displayName;
      nameEl.textContent = displayName;
    }

    const partner = f.team[1 - f.activeIdx];
    const partnerLabel = f.isP2
      ? `TAG: ${partner.name.split(' ')[0]}`
      : `TAG: ${partner.name.split(' ')[1] || partner.name}`;
    if (cache.partnerName !== partnerLabel) {
      cache.partnerName = partnerLabel;
      partnerNameEl.textContent = partnerLabel;
    }

    const partnerPct = Math.max(0, Math.min(100, Math.round((f.partnerHp / f.maxHp) * 100)));
    if (cache.partnerHp !== partnerPct) {
      cache.partnerHp = partnerPct;
      partnerHpEl.style.width = `${partnerPct}%`;
    }

    const hpPct = engine.partyMods.sudden
      ? f.hp > 0
        ? 100
        : 0
      : Math.max(0, Math.min(100, (f.hp / f.maxHp) * 100));
    const roundedHp = Math.round(hpPct * 10) / 10;
    if (cache.hpPct !== roundedHp) {
      cache.hpPct = roundedHp;
      hpEl.style.width = `${roundedHp}%`;
      hpLagEl.style.width = `${roundedHp}%`;
    }

    const roundedGuard = Math.round(f.guardGauge);
    if (cache.guardPct !== roundedGuard) {
      cache.guardPct = roundedGuard;
      guardEl.style.width = `${roundedGuard}%`;
    }

    const isCrit = (f.hp > 0 && f.hp <= f.maxHp * 0.25) || (engine.partyMods.sudden && f.hp > 0);
    if (cache.critical !== isCrit) {
      cache.critical = isCrit;
      hpFrameEl.classList.toggle('critical', isCrit);
    }

    const lvText = f.meter >= 100 ? 'MAX' : `LV.${Math.floor(f.meter / 33.4)}`;
    const lvMax = f.meter >= 100;
    if (cache.lvText !== lvText) {
      cache.lvText = lvText;
      lvEl.textContent = lvText;
    }
    if (cache.lvMax !== lvMax) {
      cache.lvMax = lvMax;
      lvEl.classList.toggle('max', lvMax);
      meterEl.classList.toggle('max', lvMax);
    }
    if (cache.meter !== f.meter) {
      cache.meter = f.meter;
      meterEl.style.width = `${f.meter}%`;
    }

    if (cache.comboCount !== f.comboCount) {
      cache.comboCount = f.comboCount;
      comboEl.textContent = `${f.comboCount} HIT!`;
      comboEl.classList.toggle('show', f.comboCount >= 2);
    }

    if (cache.rounds !== f.rounds) {
      cache.rounds = f.rounds;
      gems.forEach((d, i) => d.classList.toggle('won', i < f.rounds));
    }
  }

  private syncPadButtons(engine: GameEngine): void {
    const f = engine.p1;
    if (this.prevPadChar !== f.charId) {
      this.prevPadChar = f.charId;
      const moves = CHARACTER_MANIFEST[f.charId].moves;
      setPadButtonLabel(this.padDb, moves.eLabel);
      setPadButtonLabel(this.padLt, moves.qLabel);
      setPadButtonLabel(this.padSp1, moves.sp1Label);
      setPadButtonLabel(this.padSp2, moves.sp2Label);
      setPadButtonLabel(this.padUlt, moves.ultLabel);
    }

    const locks: Record<string, boolean> = {
      db: !f.canUse('throw_dumbbell', engine.gameMode, engine.partyMods),
      lt: !f.canUse('throw_laptop', engine.gameMode, engine.partyMods),
      asab: !f.canUse('asab_heal', engine.gameMode, engine.partyMods),
      rage: !f.canUse('rage', engine.gameMode, engine.partyMods),
      sp1: !f.canUse('special1', engine.gameMode, engine.partyMods),
      sp2: !f.canUse('special2', engine.gameMode, engine.partyMods),
      ult: !f.canUse('ultimate', engine.gameMode, engine.partyMods),
      tag: !f.canUse('tag', engine.gameMode, engine.partyMods),
    };

    const map: [string, HTMLElement][] = [
      ['db', this.padDb],
      ['lt', this.padLt],
      ['asab', this.padAsab],
      ['rage', this.padRage],
      ['sp1', this.padSp1],
      ['sp2', this.padSp2],
      ['ult', this.padUlt],
      ['tag', this.padTag],
    ];
    for (const [k, el] of map) {
      if (this.prevPadLocked[k] !== locks[k]) {
        this.prevPadLocked[k] = locks[k];
        el.classList.toggle('locked', locks[k]);
      }
    }
  }

  private showNotice(side: PlayerSide, text: string): void {
    const el = side === 'p1' ? this.tagP1 : this.tagP2;
    el.textContent = text;
    el.classList.add('show');
    if (side === 'p1') {
      window.clearTimeout(this.p1NoticeTimer);
      this.p1NoticeTimer = window.setTimeout(() => el.classList.remove('show'), 1400);
    } else {
      window.clearTimeout(this.p2NoticeTimer);
      this.p2NoticeTimer = window.setTimeout(() => el.classList.remove('show'), 1400);
    }
  }

  private showBanner(main: string, sub: string, holdMs: number): void {
    this.bannerMain.textContent = main;
    this.bannerSub.textContent = sub;
    this.centerBanner.classList.add('show');
    window.clearTimeout(this.bannerTimeout);
    if (holdMs > 0) {
      this.bannerTimeout = window.setTimeout(() => this.centerBanner.classList.remove('show'), holdMs);
    }
  }

  private showHazardToast(msg: string, ms: number): void {
    this.hazardToast.textContent = msg;
    this.hazardToast.classList.add('show');
    window.clearTimeout(this.hazardTimer);
    this.hazardTimer = window.setTimeout(() => this.hazardToast.classList.remove('show'), ms);
  }

  private showLyricToast(): void {
    this.lyricToast.classList.add('show');
    window.clearTimeout(this.lyricTimer);
    this.lyricTimer = window.setTimeout(() => this.lyricToast.classList.remove('show'), 1900);
  }

  private triggerHackOverlay(): void {
    this.hackOverlay.classList.add('show');
    window.clearTimeout(this.hackTimer);
    this.hackTimer = window.setTimeout(() => this.hackOverlay.classList.remove('show'), 1600);
  }

  private triggerSuperFlash(charId?: CharacterId): void {
    this.superFlash.classList.add('show');
    window.clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => this.superFlash.classList.remove('show'), 1100);

    if (charId) {
      const c = CHARACTER_MANIFEST[charId];
      this.superCutinImg.src = resolveAssetUrl(c.portrait);
      this.superCutinName.textContent = `${c.name} · ${c.moves.ultLabel}`;
      this.superCutin.classList.add('show');
      window.clearTimeout(this.cutinTimer);
      this.cutinTimer = window.setTimeout(() => this.superCutin.classList.remove('show'), 950);
    }
  }

  private triggerCinemaCutIn(): void {
    this.cinemaTop.classList.add('show');
    this.cinemaBot.classList.add('show');
    window.clearTimeout(this.cinemaTimer);
    this.cinemaTimer = window.setTimeout(() => {
      this.cinemaTop.classList.remove('show');
      this.cinemaBot.classList.remove('show');
    }, 1750);
  }

  private showClashStart(mode: GameMode): void {
    const is2p = mode === '2p' || mode === 'tag-2v2-2p' || mode === 'online';
    this.clashPrompt.innerHTML = is2p
      ? 'MASH <b>[J]</b> vs <b>[1]</b> · <span id="clash-timer">2.0s</span>'
      : detectTouchDevice()
        ? 'TAP SCREEN / <b>JAB</b> FAST! · <span id="clash-timer">2.0s</span>'
        : 'MASH <b>[J]</b> TO WIN CLASH! · <span id="clash-timer">2.0s</span>';
    this.clashP1Fill.style.width = '50%';
    this.clashPuck.style.left = '50%';
    this.clashOverlay.classList.add('show');
  }

  private updateClash(balance: number, timer: number): void {
    const pct = Math.max(4, Math.min(96, 50 + balance * 4.6));
    this.clashP1Fill.style.width = `${pct}%`;
    this.clashPuck.style.left = `${pct}%`;
    const tEl = document.getElementById('clash-timer');
    if (tEl) tEl.textContent = `${Math.max(0, timer).toFixed(1)}s`;
  }
}
