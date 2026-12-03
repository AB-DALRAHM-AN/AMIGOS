import type { SoundEngine } from '../audio/sfx';
import { PALETTES } from '../content/roster';
import {
  formatGamepadButtonName,
  getProfileLayout,
  type ConnectedPadInfo,
  type GamepadBindAction,
  type GamepadProfileId,
} from '../input/gamepad';
import type { InputManager } from '../input/inputManager';
import { isDesktopApp } from '../platform/desktopBridge';
import type { ArenaRenderer } from '../render/arenaRenderer';
import type { GameEngine } from '../sim/engine';
import { settingsStore, type PlayerKeybinds } from '../store/settingsStore';
import type { PaletteId, QualityTier, RulesetId } from '../types/game';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

const KEY_BIND_LABELS: readonly (readonly [keyof PlayerKeybinds, string])[] = [
  ['left', 'Left'],
  ['right', 'Right'],
  ['up', 'Jump'],
  ['down', 'Crouch'],
  ['guard', 'Guard / Parry'],
  ['light', 'Light (Jab)'],
  ['heavy', 'Heavy / 6H'],
  ['grab', 'Universal Grab'],
  ['dash', 'Dash'],
  ['prop1', 'Prop 1'],
  ['prop2', 'Prop 2'],
  ['asab', 'Asab Heal'],
  ['rage', 'Rage'],
  ['tag', 'Tag'],
  ['special1', 'Special 1'],
  ['special2', 'Special 2'],
  ['ultimate', 'Ultimate'],
];

const GP_BIND_LABELS: readonly (readonly [GamepadBindAction, string])[] = [
  ['guard', 'Guard / Parry'],
  ['light', 'Light (Jab)'],
  ['heavy', 'Heavy / 6H'],
  ['grab', 'Universal Grab'],
  ['dash', 'Dash'],
  ['special1', 'Special 1'],
  ['special2', 'Special 2'],
  ['ultimate', 'Ultimate'],
  ['prop1', 'Prop 1'],
  ['prop2', 'Prop 2'],
  ['asab', 'Asab Heal'],
  ['rage', 'Rage (Auto: L1+R1)'],
  ['tag', 'Tag (Auto: Select)'],
  ['pause', 'Pause'],
];

type BindTab = 'kb-p1' | 'kb-p2' | 'gp-p1' | 'gp-p2';

function defaultButtonForAction(action: GamepadBindAction, profile: GamepadProfileId): number {
  const l = getProfileLayout(profile);
  switch (action) {
    case 'guard':
      return l.l1;
    case 'light':
      return l.west;
    case 'heavy':
      return l.north;
    case 'grab':
      return l.south;
    case 'dash':
      return l.r1;
    case 'special1':
      return l.east;
    case 'special2':
      return l.l2;
    case 'ultimate':
      return l.r2;
    case 'prop1':
      return l.l3;
    case 'prop2':
      return l.r3;
    case 'asab':
      return l.select;
    case 'rage':
      return -1;
    case 'tag':
      return l.select;
    case 'pause':
      return l.start;
  }
}

export class SettingsModal {
  private readonly modal = mustEl<HTMLElement>('settings-modal');
  private readonly qualitySel = mustEl<HTMLSelectElement>('set-quality');
  private readonly windowSel = mustEl<HTMLSelectElement>('set-window');
  private readonly rulesetSel = mustEl<HTMLSelectElement>('set-ruleset');
  private readonly p1PalSel = mustEl<HTMLSelectElement>('set-p1-palette');
  private readonly p2PalSel = mustEl<HTMLSelectElement>('set-p2-palette');
  private readonly masterSlider = mustEl<HTMLInputElement>('set-vol-master');
  private readonly sfxSlider = mustEl<HTMLInputElement>('set-vol-sfx');
  private readonly bgmSlider = mustEl<HTMLInputElement>('set-vol-bgm');
  private readonly voiceSlider = mustEl<HTMLInputElement>('set-vol-voice');
  private readonly statsEl = mustEl<HTMLElement>('set-stats');
  private readonly bindsEl = mustEl<HTMLElement>('set-binds-grid');
  private readonly runtimeBadge = mustEl<HTMLElement>('set-runtime-badge');
  private readonly gpStatusEl = mustEl<HTMLElement>('set-gp-status');
  private readonly gpDeadzoneSlider = mustEl<HTMLInputElement>('set-gp-deadzone');

  private activeTab: BindTab = 'kb-p1';

  constructor(
    private readonly engine: GameEngine,
    private readonly renderer: ArenaRenderer,
    private readonly sfx: SoundEngine,
    private readonly input: InputManager,
    private readonly onSyncHud: () => void
  ) {
    this.populatePalettes();
    this.bindEvents();
    this.syncFromStore();
  }

  open(): void {
    this.syncFromStore();
    this.refreshGamepadStatus();
    this.modal.classList.add('show');
  }

  close(): void {
    this.input.cancelKeyCapture();
    this.input.cancelGamepadCapture();
    this.modal.classList.remove('show');
  }

  refreshGamepadStatus(padsArg?: readonly ConnectedPadInfo[]): void {
    if (!this.modal.classList.contains('show')) return;
    const pads = padsArg ?? this.input.getConnectedGamepadsInfo();
    this.gpStatusEl.textContent = '';

    if (pads.length === 0) {
      this.gpStatusEl.textContent =
        'No controllers active yet — plug in your controller and press any button on it.';
      return;
    }

    for (const p of pads) {
      const row = document.createElement('div');
      row.className = 'gp-pad-row';

      const left = document.createElement('span');
      const slotSpan = document.createElement('span');
      slotSpan.className = 'gp-pad-slot';
      slotSpan.textContent = p.assignedSide ? p.assignedSide.toUpperCase() : `PAD #${p.index + 1}`;
      const metaSpan = document.createElement('span');
      metaSpan.style.color = '#94a3b8';
      const profileLabel = p.profile === 'directinput-ps' ? 'DirectInput / USB' : 'Standard';
      metaSpan.textContent = ` (${profileLabel}, ${p.buttonCount} btns)`;
      left.append(slotSpan, document.createTextNode(` · ${p.shortName}`), metaSpan);

      const right = document.createElement('span');
      right.className = 'gp-pad-live';
      const activeTokens: string[] = [
        ...p.activeDirs,
        ...p.activeButtons.map((b) => formatGamepadButtonName(b, p.profile)),
      ];
      right.textContent = activeTokens.length > 0 ? `LIVE: ${activeTokens.join(' + ')}` : 'READY';

      row.append(left, right);
      this.gpStatusEl.appendChild(row);
    }
  }

  syncFromStore(): void {
    const s = settingsStore.getState();
    this.qualitySel.value = s.quality;
    this.windowSel.value = s.windowMode;
    this.rulesetSel.value = s.ruleset;
    this.p1PalSel.value = s.p1Palette;
    this.p2PalSel.value = s.p2Palette;
    this.masterSlider.value = String(Math.round(s.masterVol * 100));
    this.sfxSlider.value = String(Math.round(s.sfxVol * 100));
    this.bgmSlider.value = String(Math.round(s.bgmVol * 100));
    this.voiceSlider.value = String(Math.round(s.voiceVol * 100));
    this.gpDeadzoneSlider.value = String(Math.round(s.gamepad.deadzone * 100));
    this.runtimeBadge.textContent = isDesktopApp() ? '🖥️ DESKTOP EDITION' : '🌐 WEB EDITION';

    this.statsEl.innerHTML =
      `Wins: <b>${s.stats.wins}</b> · Losses: <b>${s.stats.losses}</b> · Arcade Clears: <b>${s.stats.arcadeClears}</b> · ` +
      `Max Combo: <b>${s.stats.bestCombo}</b> · High Score: <b>${s.stats.bestArcadeScore}</b>`;

    this.renderer.setQuality(s.quality);
    this.sfx.setVolumes(s.masterVol, s.sfxVol, s.bgmVol, s.voiceVol);
    this.engine.setRuleset(s.ruleset);
    this.engine.setPalettes(s.p1Palette, s.p2Palette);
    this.renderBinds();
  }

  private populatePalettes(): void {
    const entries = Object.entries(PALETTES) as [PaletteId, { readonly name: string }][];
    for (const [id, info] of entries) {
      const opt1 = document.createElement('option');
      opt1.value = id;
      opt1.textContent = info.name;
      const opt2 = opt1.cloneNode(true) as HTMLOptionElement;
      this.p1PalSel.appendChild(opt1);
      this.p2PalSel.appendChild(opt2);
    }
  }

  private setActiveTab(tab: BindTab): void {
    this.input.cancelKeyCapture();
    this.input.cancelGamepadCapture();
    this.activeTab = tab;
    mustEl('set-bind-p1').classList.toggle('selected', tab === 'kb-p1');
    mustEl('set-bind-p2').classList.toggle('selected', tab === 'kb-p2');
    mustEl('set-bind-gp1').classList.toggle('selected', tab === 'gp-p1');
    mustEl('set-bind-gp2').classList.toggle('selected', tab === 'gp-p2');
    this.renderBinds();
  }

  private bindEvents(): void {
    mustEl('btn-open-settings').addEventListener('click', () => this.open());
    mustEl('set-close-btn').addEventListener('click', () => this.close());
    mustEl('set-bind-p1').addEventListener('click', () => this.setActiveTab('kb-p1'));
    mustEl('set-bind-p2').addEventListener('click', () => this.setActiveTab('kb-p2'));
    mustEl('set-bind-gp1').addEventListener('click', () => this.setActiveTab('gp-p1'));
    mustEl('set-bind-gp2').addEventListener('click', () => this.setActiveTab('gp-p2'));

    mustEl('set-gp-swap').addEventListener('click', () => {
      const curr = settingsStore.getState().gamepad.swapSlots;
      settingsStore.getState().setGamepadOptions({ swapSlots: !curr });
      this.refreshGamepadStatus();
      this.renderBinds();
    });

    this.gpDeadzoneSlider.addEventListener('input', () => {
      const deadzone = Number(this.gpDeadzoneSlider.value) / 100;
      settingsStore.getState().setGamepadOptions({ deadzone });
    });

    mustEl('set-reset-binds').addEventListener('click', () => {
      if (this.activeTab === 'gp-p1' || this.activeTab === 'gp-p2') {
        settingsStore.getState().resetGamepadBinds();
      } else {
        settingsStore.getState().resetKeybinds();
      }
      this.renderBinds();
    });

    this.qualitySel.addEventListener('change', () => {
      const q = this.qualitySel.value as QualityTier;
      settingsStore.getState().updateSettings({ quality: q });
      this.renderer.setQuality(q);
    });

    this.windowSel.addEventListener('change', () => {
      const w = this.windowSel.value as 'windowed' | 'borderless' | 'fullscreen';
      settingsStore.getState().updateSettings({ windowMode: w });
    });

    this.rulesetSel.addEventListener('change', () => {
      const r = this.rulesetSel.value as RulesetId;
      settingsStore.getState().updateSettings({ ruleset: r });
      this.engine.setRuleset(r);
    });

    const onPalChange = () => {
      const p1Palette = this.p1PalSel.value as PaletteId;
      const p2Palette = this.p2PalSel.value as PaletteId;
      settingsStore.getState().updateSettings({ p1Palette, p2Palette });
      this.engine.setPalettes(p1Palette, p2Palette);
      this.onSyncHud();
    };
    this.p1PalSel.addEventListener('change', onPalChange);
    this.p2PalSel.addEventListener('change', onPalChange);

    const syncAudio = () => {
      const masterVol = Number(this.masterSlider.value) / 100;
      const sfxVol = Number(this.sfxSlider.value) / 100;
      const bgmVol = Number(this.bgmSlider.value) / 100;
      const voiceVol = Number(this.voiceSlider.value) / 100;
      settingsStore.getState().updateSettings({ masterVol, sfxVol, bgmVol, voiceVol });
      this.sfx.setVolumes(masterVol, sfxVol, bgmVol, voiceVol);
    };
    this.masterSlider.addEventListener('input', syncAudio);
    this.sfxSlider.addEventListener('input', syncAudio);
    this.bgmSlider.addEventListener('input', syncAudio);
    this.voiceSlider.addEventListener('input', syncAudio);
  }

  private renderBinds(): void {
    this.bindsEl.innerHTML = '';

    if (this.activeTab === 'kb-p1' || this.activeTab === 'kb-p2') {
      const side = this.activeTab === 'kb-p1' ? 'p1' : 'p2';
      const binds = settingsStore.getState().keybinds[side];
      for (const [act, label] of KEY_BIND_LABELS) {
        const row = document.createElement('div');
        row.className = 'bind-row';

        const nameEl = document.createElement('span');
        nameEl.textContent = label;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bind-key-btn';
        btn.textContent = binds[act].toUpperCase();
        btn.addEventListener('click', () => {
          this.input.cancelGamepadCapture();
          btn.textContent = 'PRESS KEY...';
          btn.classList.add('listening');
          this.input.captureNextKey((key) => {
            settingsStore.getState().setKeybind(side, act, key);
            this.renderBinds();
          });
        });

        row.append(nameEl, btn);
        this.bindsEl.appendChild(row);
      }
      return;
    }

    const side = this.activeTab === 'gp-p1' ? 'p1' : 'p2';
    const gpBinds = settingsStore.getState().gamepad[side];
    const pads = this.input.getConnectedGamepadsInfo();
    const assigned = pads.find((p) => p.assignedSide === side);
    const profile: GamepadProfileId = assigned?.profile ?? 'standard';

    for (const [act, label] of GP_BIND_LABELS) {
      const row = document.createElement('div');
      row.className = 'bind-row';

      const nameEl = document.createElement('span');
      nameEl.textContent = label;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bind-key-btn';
      const overrideIdx = gpBinds[act];
      const effectiveIdx = overrideIdx >= 0 ? overrideIdx : defaultButtonForAction(act, profile);
      btn.textContent =
        overrideIdx >= 0
          ? formatGamepadButtonName(overrideIdx, profile)
          : effectiveIdx >= 0
            ? `AUTO (${formatGamepadButtonName(effectiveIdx, profile)})`
            : 'AUTO (L1+R1)';

      btn.addEventListener('click', () => {
        this.input.cancelKeyCapture();
        btn.textContent = 'PRESS PAD BTN...';
        btn.classList.add('listening');
        this.input.captureNextGamepadButton((btnIdx) => {
          settingsStore.getState().setGamepadBind(side, act, btnIdx);
          this.renderBinds();
        });
      });

      row.append(nameEl, btn);
      this.bindsEl.appendChild(row);
    }
  }
}
