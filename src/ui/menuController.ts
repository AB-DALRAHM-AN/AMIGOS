import type { AdaptiveMusicEngine } from '../audio/bgm';
import type { SoundEngine } from '../audio/sfx';
import { ARCADE_LADDER_LENGTH, resolveAssetUrl } from '../config/constants';
import { getMatchupBanter } from '../content/banter';
import { CHARACTER_MANIFEST, ROSTER_ORDER, STAGE_MANIFEST } from '../content/manifest';
import type { ConnectedPadInfo, GamepadNavEvent } from '../input/gamepad';
import { detectTouchDevice } from '../input/inputManager';
import type { GameEngine } from '../sim/engine';
import { settingsStore } from '../store/settingsStore';
import type { CharacterId, GameMode, PartyModifiers } from '../types/game';
import type { HudController } from './hudController';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

export interface MenuCallbacks {
  onMatchWillStart(): void;
  onReturnToMenu(): void;
}

export class MenuController {
  private readonly menuOverlay = mustEl<HTMLElement>('menu-overlay');
  private readonly hudEl = mustEl<HTMLElement>('hud');
  private readonly pauseTrigger = mustEl<HTMLElement>('pause-trigger');
  private readonly pauseBackdrop = mustEl<HTMLElement>('pause-backdrop');
  private readonly controlsDock = mustEl<HTMLElement>('controls-dock');
  private readonly koActions = mustEl<HTMLElement>('ko-actions');
  private readonly centerBanner = mustEl<HTMLElement>('center-banner');
  private readonly banterOverlay = mustEl<HTMLElement>('banter-overlay');
  private readonly banterP1Name = mustEl<HTMLElement>('banter-p1-name');
  private readonly banterP2Name = mustEl<HTMLElement>('banter-p2-name');
  private readonly banterP1Line = mustEl<HTMLElement>('banter-p1-line');
  private readonly banterP2Line = mustEl<HTMLElement>('banter-p2-line');
  private readonly p1PartnerBar = mustEl<HTMLElement>('p1-partner-bar');
  private readonly p2PartnerBar = mustEl<HTMLElement>('p2-partner-bar');
  private readonly padTag = mustEl<HTMLElement>('pad-tag');
  private readonly btnPad = mustEl<HTMLElement>('btn-pad');
  private readonly btnMute = mustEl<HTMLElement>('btn-mute');

  private banterDoneCb: (() => void) | null = null;
  private banterTimeout: number | undefined;
  private pauseFocusIdx = 0;
  private koFocusIdx = 0;

  constructor(
    private readonly engine: GameEngine,
    private readonly hud: HudController,
    private readonly sfx: SoundEngine,
    private readonly bgm: AdaptiveMusicEngine,
    private readonly callbacks: MenuCallbacks
  ) {
    this.buildStageGrid();
    this.buildCharacterGrids();
    this.bindModePills();
    this.bindPartyPills();
    this.bindActionButtons();
    this.initTouchDefault();
    this.refreshSelectionUI();
    this.hud.sync(this.engine);
  }

  togglePause(): void {
    if (this.engine.matchState === 'menu' || this.engine.matchState === 'banter') return;
    if (this.engine.gameMode === 'online') {
      const open = !this.hud.isPauseOpen();
      this.hud.setPauseOpen(open);
      return;
    }
    const nextPaused = !this.hud.isPauseOpen();
    this.engine.setPaused(nextPaused);
    this.hud.setPauseOpen(nextPaused);
    if (nextPaused) {
      this.pauseFocusIdx = 0;
      this.syncPauseFocus();
    }
  }

  updateGamepadBadge(pads: readonly ConnectedPadInfo[]): void {
    const el = document.getElementById('gamepad-status-pill');
    if (!el) return;
    if (pads.length === 0) {
      el.textContent = '🎮 Controller: Press any button on pad to activate';
      el.classList.remove('connected');
      return;
    }
    const parts = pads.map((p) => {
      const slot = p.assignedSide ? p.assignedSide.toUpperCase() : `#${p.index + 1}`;
      const modeTag = p.profile === 'directinput-ps' ? 'DirectInput' : 'Standard';
      return `${slot}: ${p.shortName} (${modeTag})`;
    });
    el.textContent = `🎮 ${parts.join('  ·  ')}`;
    el.classList.add('connected');
  }

  handleGamepadNav(nav: GamepadNavEvent): void {
    // Ignore menu navigation if a modal dialog is open
    const modalOpen = Boolean(document.querySelector('.modal-backdrop.show'));
    if (modalOpen) return;

    // 1. Pause Drawer Navigation
    if (this.hud.isPauseOpen()) {
      const btns = Array.from(document.querySelectorAll<HTMLButtonElement>('#pause-drawer .drawer-btn'));
      if (btns.length === 0) return;
      if (nav.back || nav.start) {
        this.togglePause();
        return;
      }
      if (nav.up) {
        this.pauseFocusIdx = (this.pauseFocusIdx - 1 + btns.length) % btns.length;
        this.syncPauseFocus();
        this.sfx.play('uiClick');
      } else if (nav.down) {
        this.pauseFocusIdx = (this.pauseFocusIdx + 1) % btns.length;
        this.syncPauseFocus();
        this.sfx.play('uiClick');
      } else if (nav.confirm) {
        btns[this.pauseFocusIdx]?.click();
      }
      return;
    }

    // 2. KO Actions Navigation
    if (this.koActions.classList.contains('show')) {
      const btns = [
        document.getElementById('ko-replay-btn'),
        document.getElementById('ko-menu-btn'),
      ].filter((b): b is HTMLButtonElement => b instanceof HTMLButtonElement);
      if (btns.length === 0) return;

      if (nav.left || nav.right || nav.up || nav.down) {
        this.koFocusIdx = (this.koFocusIdx + 1) % btns.length;
        this.syncKoFocus(btns);
        this.sfx.play('uiClick');
      } else if (nav.back) {
        this.openMenu();
      } else if (nav.confirm || nav.start) {
        btns[this.koFocusIdx]?.click();
      }
      return;
    }

    // 3. Main Menu Navigation
    if (this.engine.matchState !== 'menu') return;

    if (nav.left || nav.right || nav.up || nav.down) {
      const delta = nav.left || nav.up ? -1 : 1;
      const current = nav.side === 'p1' ? this.engine.selectedP1 : this.engine.selectedP2;
      const idx = ROSTER_ORDER.indexOf(current);
      const nextCid = ROSTER_ORDER[(idx + delta + ROSTER_ORDER.length) % ROSTER_ORDER.length] ?? ROSTER_ORDER[0];
      this.engine.selectFighter(nav.side, nextCid);
      this.refreshSelectionUI();
      this.hud.sync(this.engine);
      this.sfx.play('uiClick');
      return;
    }

    if (nav.lb || nav.rb) {
      const delta = nav.lb ? -1 : 1;
      const nextStage = (this.engine.currentStageIdx + delta + STAGE_MANIFEST.length) % STAGE_MANIFEST.length;
      this.engine.setStage(nextStage);
      document
        .querySelectorAll('.stage-card')
        .forEach((el, i) => el.classList.toggle('selected', i === nextStage));
      this.hud.sync(this.engine);
      this.sfx.play('uiClick');
      return;
    }

    if (nav.select) {
      const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('#mode-pills .pill-btn'));
      if (pills.length > 0) {
        const curIdx = pills.findIndex((p) => p.classList.contains('selected'));
        const nextPill = pills[(curIdx + 1) % pills.length];
        nextPill?.click();
        this.sfx.play('uiClick');
      }
      return;
    }

    if (nav.start || nav.confirm) {
      this.sfx.play('uiClick');
      this.startNewMatch();
    }
  }

  private syncPauseFocus(): void {
    const btns = Array.from(document.querySelectorAll<HTMLButtonElement>('#pause-drawer .drawer-btn'));
    btns.forEach((b, i) => b.classList.toggle('gp-focus', i === this.pauseFocusIdx));
  }

  private syncKoFocus(btns: readonly HTMLButtonElement[]): void {
    btns.forEach((b, i) => b.classList.toggle('gp-focus', i === this.koFocusIdx));
  }

  skipBanterIfOpen(): boolean {
    if (!this.banterDoneCb) return false;
    this.banterDoneCb();
    return true;
  }

  enterArenaView(showBanter: boolean): void {
    const isTag = this.engine.isTagMode();
    this.p1PartnerBar.classList.toggle('show', isTag);
    this.p2PartnerBar.classList.toggle('show', isTag);
    this.padTag.style.display = isTag ? '' : 'none';

    this.menuOverlay.classList.add('hidden');
    this.controlsDock.classList.remove('on-menu');
    this.hudEl.classList.remove('dimmed');
    this.pauseTrigger.classList.remove('dimmed');
    this.hud.setPauseOpen(false);
    this.koActions.classList.remove('show');
    this.hud.sync(this.engine);
    this.bgm.start();

    if (showBanter) {
      this.showBanterIntro(() => {
        this.engine.startRound();
        this.hud.processEvents(this.engine.drainEvents(), this.engine);
      });
    } else {
      this.engine.startRound();
      this.hud.processEvents(this.engine.drainEvents(), this.engine);
    }
  }

  openMenu(): void {
    window.clearTimeout(this.banterTimeout);
    this.banterDoneCb = null;
    this.banterOverlay.classList.remove('show');
    this.bgm.stop();

    this.engine.returnToMenu();
    this.hud.processEvents(this.engine.drainEvents(), this.engine);
    this.centerBanner.classList.remove('show');
    this.hudEl.classList.add('dimmed');
    this.pauseTrigger.classList.add('dimmed');
    this.hud.setPauseOpen(false);
    this.controlsDock.classList.add('on-menu');
    this.menuOverlay.classList.remove('hidden');
    this.callbacks.onReturnToMenu();
  }

  private buildStageGrid(): void {
    const stageGrid = mustEl<HTMLElement>('stage-grid');
    STAGE_MANIFEST.forEach((st, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'stage-card' + (idx === this.engine.currentStageIdx ? ' selected' : '');
      const img = document.createElement('img');
      img.src = resolveAssetUrl(st.src);
      img.alt = st.title;
      const label = document.createElement('div');
      label.className = 'stage-card-label';
      label.textContent = st.title;
      card.append(img, label);
      card.addEventListener('click', () => {
        this.engine.setStage(idx);
        document
          .querySelectorAll('.stage-card')
          .forEach((el, i) => el.classList.toggle('selected', i === idx));
        this.hud.sync(this.engine);
      });
      stageGrid.appendChild(card);
    });
  }

  private buildCharacterGrids(): void {
    const p1Grid = mustEl<HTMLElement>('p1-char-grid');
    const p2Grid = mustEl<HTMLElement>('p2-char-grid');

    for (const cid of ROSTER_ORDER) {
      const c = CHARACTER_MANIFEST[cid];
      const shortName = cid === 'abdelrahman' ? 'Abdo' : cid === 'tamer' ? 'Tamer' : c.name.split(' ')[0];

      const makeCard = (side: 'p1' | 'p2'): HTMLButtonElement => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'char-card';
        btn.dataset.char = cid;

        const img = document.createElement('img');
        img.src = resolveAssetUrl(c.portrait);
        img.alt = c.name;

        const nameDiv = document.createElement('div');
        nameDiv.className = 'char-card-name';
        nameDiv.textContent = shortName;

        const roleDiv = document.createElement('div');
        roleDiv.className = 'char-card-role';
        roleDiv.textContent = c.role;

        btn.append(img, nameDiv, roleDiv);
        btn.addEventListener('click', () => {
          this.engine.selectFighter(side, cid);
          this.refreshSelectionUI();
          this.hud.sync(this.engine);
        });
        return btn;
      };

      p1Grid.appendChild(makeCard('p1'));
      p2Grid.appendChild(makeCard('p2'));
    }
  }

  private refreshSelectionUI(): void {
    document
      .querySelectorAll<HTMLElement>('#p1-char-grid .char-card')
      .forEach((el) => el.classList.toggle('sel-p1', el.dataset.char === this.engine.selectedP1));
    document
      .querySelectorAll<HTMLElement>('#p2-char-grid .char-card')
      .forEach((el) => el.classList.toggle('sel-p2', el.dataset.char === this.engine.selectedP2));
  }

  private bindModePills(): void {
    document.querySelectorAll<HTMLElement>('#mode-pills .pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as GameMode | undefined;
        if (!mode) return;
        this.engine.setMode(mode);
        document
          .querySelectorAll<HTMLElement>('#mode-pills .pill-btn')
          .forEach((b) => b.classList.toggle('selected', b === btn));
        this.hud.sync(this.engine);
      });
    });
  }

  private bindPartyPills(): void {
    document.querySelectorAll<HTMLElement>('#party-pills .mod-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.mod as keyof PartyModifiers | undefined;
        if (!key) return;
        const active = this.engine.toggleModifier(key);
        btn.classList.toggle('active', active);
        this.hud.sync(this.engine);
      });
    });
  }

  private bindActionButtons(): void {
    mustEl('pause-trigger').addEventListener('click', () => this.togglePause());
    this.pauseBackdrop.addEventListener('click', () => this.togglePause());
    mustEl('btn-resume').addEventListener('click', () => {
      this.engine.setPaused(false);
      this.hud.setPauseOpen(false);
    });

    const startMatch = () => this.startNewMatch();
    mustEl('start-btn').addEventListener('click', startMatch);
    mustEl('btn-rematch').addEventListener('click', startMatch);
    mustEl('ko-replay-btn').addEventListener('click', startMatch);

    const openMenuFn = () => this.openMenu();
    mustEl('btn-stage-menu').addEventListener('click', openMenuFn);
    mustEl('ko-menu-btn').addEventListener('click', openMenuFn);

    this.btnMute.addEventListener('click', () => {
      const m = this.sfx.toggleMute();
      this.btnMute.textContent = m ? '🔇 SFX: OFF' : '🔊 SFX: ON';
    });

    this.btnPad.addEventListener('click', () => {
      const shown = this.controlsDock.classList.toggle('visible');
      this.btnPad.classList.toggle('active', shown);
    });

    this.banterOverlay.addEventListener('click', () => this.skipBanterIfOpen());
  }

  private initTouchDefault(): void {
    if (detectTouchDevice()) {
      this.controlsDock.classList.add('visible');
      this.btnPad.classList.add('active');
    }
  }

  private startNewMatch(): void {
    if (this.engine.gameMode === 'online' || this.engine.gameMode === 'replay') {
      this.engine.setMode('cpu-normal');
    }
    const seed = (Date.now() ^ 0x5f3759df) >>> 0;
    const s = settingsStore.getState();
    this.engine.setRuleset(s.ruleset);
    this.engine.setPalettes(s.p1Palette, s.p2Palette);
    this.engine.prepareNewMatch(seed);
    this.callbacks.onMatchWillStart();
    this.enterArenaView(this.engine.gameMode !== 'training');
  }

  recordCompletionStats(engine: GameEngine): void {
    if (engine.gameMode === 'training' || engine.gameMode === 'replay') return;
    const p1Won = engine.p1.rounds >= 2;
    const arcadeCleared = engine.gameMode === 'arcade' && p1Won && engine.arcadeStage >= ARCADE_LADDER_LENGTH;
    settingsStore
      .getState()
      .recordMatchResult(p1Won, engine.p1.comboCount, arcadeCleared, engine.arcadeScore);
  }

  private showBanterIntro(onDone: () => void): void {
    const p1Id: CharacterId = this.engine.p1.team[0].charId;
    const p2Id: CharacterId = this.engine.p2.team[0].charId;
    const [p1Line, p2Line] = getMatchupBanter(p1Id, p2Id, () => this.engine.rng.next());

    this.banterP1Name.textContent = this.engine.p1.team[0].name;
    this.banterP2Name.textContent = this.engine.p2.team[0].name;
    this.banterP1Line.textContent = `"${p1Line}"`;
    this.banterP2Line.textContent = `"${p2Line}"`;

    this.banterOverlay.classList.add('show');
    this.banterDoneCb = () => {
      if (!this.banterDoneCb) return;
      this.banterDoneCb = null;
      window.clearTimeout(this.banterTimeout);
      this.banterOverlay.classList.remove('show');
      onDone();
    };
    this.banterTimeout = window.setTimeout(() => {
      if (this.banterDoneCb) this.banterDoneCb();
    }, 2700);
  }
}
