import type { ArenaRenderer } from '../render/arenaRenderer';
import type { GameEngine } from '../sim/engine';
import { formatInputHistoryEntry } from '../sim/inputCodec';
import type { DummyGuardMode, DummyStance, FrameDataSnapshot } from '../types/game';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

export class TrainingOverlay {
  private readonly panel = mustEl<HTMLElement>('training-panel');
  private readonly frameStatsEl = mustEl<HTMLElement>('tr-frame-stats');
  private readonly historyEl = mustEl<HTMLElement>('tr-input-history');
  private readonly btnHitbox = mustEl<HTMLButtonElement>('tr-btn-hitbox');
  private readonly btnHeal = mustEl<HTMLButtonElement>('tr-btn-heal');
  private readonly btnMeter = mustEl<HTMLButtonElement>('tr-btn-meter');
  private readonly btnCounter = mustEl<HTMLButtonElement>('tr-btn-counter');
  private readonly btnGuard = mustEl<HTMLButtonElement>('tr-btn-guard');
  private readonly btnStance = mustEl<HTMLButtonElement>('tr-btn-stance');
  private readonly btnRec = mustEl<HTMLButtonElement>('tr-btn-rec');
  private readonly btnPlay = mustEl<HTMLButtonElement>('tr-btn-play');
  private readonly btnReset = mustEl<HTMLButtonElement>('tr-btn-reset');

  private readonly history: string[] = [];
  private lastMask = -1;

  constructor(
    private readonly engine: GameEngine,
    private readonly renderer: ArenaRenderer
  ) {
    this.btnHitbox.addEventListener('click', () => {
      this.engine.trainingConfig.showHitboxes = !this.engine.trainingConfig.showHitboxes;
      this.renderer.setShowHitboxes(this.engine.trainingConfig.showHitboxes);
      this.refreshButtons();
    });

    this.btnHeal.addEventListener('click', () => {
      this.engine.trainingConfig.autoHeal = !this.engine.trainingConfig.autoHeal;
      this.refreshButtons();
    });

    this.btnMeter.addEventListener('click', () => {
      this.engine.trainingConfig.unlimitedMeter = !this.engine.trainingConfig.unlimitedMeter;
      this.refreshButtons();
    });

    this.btnCounter.addEventListener('click', () => {
      this.engine.trainingConfig.forceCounterHit = !this.engine.trainingConfig.forceCounterHit;
      this.refreshButtons();
    });

    const guardCycle: readonly DummyGuardMode[] = ['none', 'all', 'after_first'];
    this.btnGuard.addEventListener('click', () => {
      const idx = guardCycle.indexOf(this.engine.trainingConfig.dummyGuard);
      this.engine.trainingConfig.dummyGuard = guardCycle[(idx + 1) % guardCycle.length];
      this.refreshButtons();
    });

    const stanceCycle: readonly DummyStance[] = ['stand', 'crouch', 'jump', 'cpu'];
    this.btnStance.addEventListener('click', () => {
      const idx = stanceCycle.indexOf(this.engine.trainingConfig.dummyStance);
      this.engine.trainingConfig.dummyStance = stanceCycle[(idx + 1) % stanceCycle.length];
      this.refreshButtons();
    });

    this.btnRec.addEventListener('click', () => {
      this.engine.toggleTrainingRecording();
      this.refreshButtons();
    });

    this.btnPlay.addEventListener('click', () => {
      this.engine.toggleTrainingPlayback();
      this.refreshButtons();
    });

    this.btnReset.addEventListener('click', () => {
      this.engine.startRound();
    });
  }

  syncVisibility(): void {
    const show = this.engine.gameMode === 'training' && this.engine.matchState !== 'menu';
    this.panel.classList.toggle('show', show);
    if (show) {
      this.renderer.setShowHitboxes(this.engine.trainingConfig.showHitboxes);
      this.refreshButtons();
    } else if (this.engine.gameMode !== 'replay') {
      this.renderer.setShowHitboxes(false);
    }
  }

  pushInputMask(mask: number): void {
    if (this.engine.gameMode !== 'training') return;
    if (mask === this.lastMask) return;
    this.lastMask = mask;
    if (mask === 0) return;
    this.history.unshift(formatInputHistoryEntry(mask));
    if (this.history.length > 10) this.history.pop();
    this.historyEl.innerHTML = this.history.map((h) => `<span class="tr-hist-chip">${h}</span>`).join('');
  }

  showFrameData(fd: FrameDataSnapshot): void {
    if (this.engine.gameMode !== 'training') return;
    const advStr = fd.advantage >= 0 ? `+${fd.advantage}F` : `${fd.advantage}F`;
    const advCls = fd.advantage >= 0 ? 'pos' : 'neg';
    this.frameStatsEl.innerHTML =
      `<b>${fd.moveId.toUpperCase()}</b> (${fd.hitLevel}) · S:${fd.startup} A:${fd.active} R:${fd.recovery} · ` +
      `<span class="tr-adv ${advCls}">${advStr}</span> · DMG:${fd.comboDamage} (${fd.scalingPct}%)`;
  }

  private refreshButtons(): void {
    const cfg = this.engine.trainingConfig;
    this.btnHitbox.textContent = `Boxes: ${cfg.showHitboxes ? 'ON' : 'OFF'}`;
    this.btnHitbox.classList.toggle('on', cfg.showHitboxes);
    this.btnHeal.textContent = `AutoHeal: ${cfg.autoHeal ? 'ON' : 'OFF'}`;
    this.btnHeal.classList.toggle('on', cfg.autoHeal);
    this.btnMeter.textContent = `MaxMeter: ${cfg.unlimitedMeter ? 'ON' : 'OFF'}`;
    this.btnMeter.classList.toggle('on', cfg.unlimitedMeter);
    this.btnCounter.textContent = `Counter: ${cfg.forceCounterHit ? 'ON' : 'OFF'}`;
    this.btnCounter.classList.toggle('on', cfg.forceCounterHit);
    this.btnGuard.textContent = `Guard: ${cfg.dummyGuard.toUpperCase()}`;
    this.btnStance.textContent = `Dummy: ${cfg.dummyStance.toUpperCase()}`;
    this.btnRec.textContent = cfg.recording ? '⏹ Stop Rec' : '⏺ Rec Dummy';
    this.btnRec.classList.toggle('on', cfg.recording);
    this.btnPlay.textContent = cfg.playingBack ? '⏹ Stop Play' : '▶ Play Dummy';
    this.btnPlay.classList.toggle('on', cfg.playingBack);
  }
}
