import { CHARACTER_MANIFEST, STAGE_MANIFEST } from '../content/manifest';
import { parseReplayJson } from '../sim/replay';
import { settingsStore } from '../store/settingsStore';
import type { ReplayData } from '../types/game';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

export interface ReplayModalCallbacks {
  onWatchReplay(replay: ReplayData): void;
  onExitReplay(): void;
  onReplayTogglePause(): boolean;
  onReplayCycleSpeed(): number;
  onReplayToggleBoxes(): boolean;
}

export class ReplayModal {
  private readonly modal = mustEl<HTMLElement>('replay-modal');
  private readonly listEl = mustEl<HTMLElement>('replay-list');
  private readonly importArea = mustEl<HTMLTextAreaElement>('replay-import-json');
  private readonly importStatus = mustEl<HTMLElement>('replay-import-status');
  private readonly barEl = mustEl<HTMLElement>('replay-bar');
  private readonly progressEl = mustEl<HTMLElement>('replay-progress');
  private readonly btnPause = mustEl<HTMLButtonElement>('rep-btn-pause');
  private readonly btnSpeed = mustEl<HTMLButtonElement>('rep-btn-speed');
  private readonly btnBoxes = mustEl<HTMLButtonElement>('rep-btn-boxes');

  constructor(private readonly callbacks: ReplayModalCallbacks) {
    mustEl('btn-open-replays').addEventListener('click', () => this.open());
    mustEl('rep-close-btn').addEventListener('click', () => this.close());
    mustEl('rep-import-btn').addEventListener('click', () => this.handleImport());
    mustEl('rep-btn-exit').addEventListener('click', () => {
      this.setBarVisible(false);
      this.callbacks.onExitReplay();
    });

    this.btnPause.addEventListener('click', () => {
      const paused = this.callbacks.onReplayTogglePause();
      this.btnPause.textContent = paused ? '▶ Play' : '⏸ Pause';
    });

    this.btnSpeed.addEventListener('click', () => {
      const spd = this.callbacks.onReplayCycleSpeed();
      this.btnSpeed.textContent = `${spd}×`;
    });

    this.btnBoxes.addEventListener('click', () => {
      const on = this.callbacks.onReplayToggleBoxes();
      this.btnBoxes.textContent = `Boxes: ${on ? 'ON' : 'OFF'}`;
    });
  }

  open(): void {
    this.renderList();
    this.modal.classList.add('show');
  }

  close(): void {
    this.modal.classList.remove('show');
  }

  setBarVisible(visible: boolean): void {
    this.barEl.classList.toggle('show', visible);
    if (visible) {
      this.btnPause.textContent = '⏸ Pause';
      this.btnSpeed.textContent = '1×';
    }
  }

  updateProgress(frame: number, total: number): void {
    const pct = total > 0 ? Math.min(100, Math.round((frame / total) * 100)) : 0;
    this.progressEl.textContent = `Frame ${frame}/${total} (${pct}%)`;
  }

  private handleImport(): void {
    const parsed = parseReplayJson(this.importArea.value);
    if (!parsed) {
      this.importStatus.textContent = '❌ Invalid replay JSON schema.';
      return;
    }
    settingsStore.getState().addReplay(parsed);
    this.importArea.value = '';
    this.importStatus.textContent = '✅ Replay imported!';
    this.renderList();
  }

  private renderList(): void {
    const replays = settingsStore.getState().replays;
    this.listEl.innerHTML = '';
    if (replays.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'replay-empty';
      empty.textContent = 'No saved replays yet. Finish a local or online match to auto-save!';
      this.listEl.appendChild(empty);
      return;
    }

    replays.forEach((rep, idx) => {
      const row = document.createElement('div');
      row.className = 'replay-row';
      const p1Name = CHARACTER_MANIFEST[rep.p1Char].name.split(' ')[0];
      const p2Name = CHARACTER_MANIFEST[rep.p2Char].name.split(' ')[0];
      const stName = STAGE_MANIFEST[rep.stageIdx]?.title ?? 'Arena';
      const secs = Math.round(rep.frames.length / 60);

      const info = document.createElement('div');
      info.className = 'replay-info';
      info.innerHTML = `<b>${p1Name} vs ${p2Name}</b> · ${stName} · ${secs}s · Winner: ${rep.winnerSide.toUpperCase()}`;

      const actions = document.createElement('div');
      actions.className = 'replay-actions';

      const watchBtn = document.createElement('button');
      watchBtn.type = 'button';
      watchBtn.className = 'pill-btn selected';
      watchBtn.textContent = '▶ Watch';
      watchBtn.addEventListener('click', () => {
        this.close();
        this.setBarVisible(true);
        this.callbacks.onWatchReplay(rep);
      });

      const exportBtn = document.createElement('button');
      exportBtn.type = 'button';
      exportBtn.className = 'pill-btn';
      exportBtn.textContent = '📋 Copy JSON';
      exportBtn.addEventListener('click', () => {
        if (navigator.clipboard) {
          void navigator.clipboard.writeText(JSON.stringify(rep));
          this.importStatus.textContent = '📋 Replay JSON copied to clipboard!';
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'pill-btn';
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', () => {
        settingsStore.getState().deleteReplay(idx);
        this.renderList();
      });

      actions.append(watchBtn, exportBtn, delBtn);
      row.append(info, actions);
      this.listEl.appendChild(row);
    });
  }
}
