import type { ServerMessage } from '../../server/protocol';
import { CHARACTER_MANIFEST, ROSTER_ORDER } from '../content/manifest';
import { OnlineClient } from '../netcode/onlineClient';
import { RollbackManager } from '../netcode/rollbackManager';
import type { GameEngine } from '../sim/engine';
import { settingsStore } from '../store/settingsStore';
import type { CharacterId, NetworkStats, PlayerSide } from '../types/game';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

export interface OnlineModalCallbacks {
  onStartOnlineMatch(msg: Extract<ServerMessage, { type: 'match_start' }>, localSide: PlayerSide, rollback: RollbackManager): void;
  onOnlinePeerLeft(): void;
}

export class OnlineModal {
  private readonly modal = mustEl<HTMLElement>('online-modal');
  private readonly nameInput = mustEl<HTMLInputElement>('onl-name');
  private readonly urlInput = mustEl<HTMLInputElement>('onl-url');
  private readonly codeInput = mustEl<HTMLInputElement>('onl-room-code');
  private readonly delayInput = mustEl<HTMLInputElement>('onl-delay');
  private readonly delayValEl = mustEl<HTMLElement>('onl-delay-val');
  private readonly charSelect = mustEl<HTMLSelectElement>('onl-char');
  private readonly statusEl = mustEl<HTMLElement>('onl-status');
  private readonly roomBoxEl = mustEl<HTMLElement>('onl-room-box');
  private readonly roomCodeBadge = mustEl<HTMLElement>('onl-code-badge');
  private readonly playersEl = mustEl<HTMLElement>('onl-players');
  private readonly readyBtn = mustEl<HTMLButtonElement>('onl-ready-btn');
  private readonly netHudPill = mustEl<HTMLElement>('net-hud-pill');

  readonly client: OnlineClient;
  private rollback: RollbackManager | null = null;
  private yourSide: 'p1' | 'p2' | 'spectator' = 'p1';
  private isReady = false;
  private pingTimer: number | null = null;

  constructor(
    private readonly engine: GameEngine,
    private readonly callbacks: OnlineModalCallbacks
  ) {
    this.populateChars();
    this.client = new OnlineClient({
      onStatus: (st) => this.setStatus(st),
      onError: (msg) => this.setStatus(`❌ ${msg}`),
      onRoomState: (msg) => this.handleRoomState(msg),
      onMatchStart: (msg) => this.handleMatchStart(msg),
      onPacket: (bytes) => this.rollback?.receivePacket(bytes),
      onPeerLeft: () => {
        this.stopPing();
        this.rollback = null;
        this.netHudPill.classList.remove('show');
        this.setStatus('⚠️ Rival left the room.');
        this.callbacks.onOnlinePeerLeft();
      },
    });
    this.bindEvents();
    this.syncInputsFromStore();
  }

  open(): void {
    this.syncInputsFromStore();
    this.modal.classList.add('show');
  }

  close(): void {
    this.modal.classList.remove('show');
  }

  getRollback(): RollbackManager | null {
    return this.rollback;
  }

  disconnect(): void {
    this.stopPing();
    this.rollback = null;
    this.netHudPill.classList.remove('show');
    this.client.disconnect();
  }

  updateNetHud(): void {
    if (!this.rollback || this.engine.gameMode !== 'online' || this.engine.matchState === 'menu') {
      this.netHudPill.classList.remove('show');
      return;
    }
    const st: NetworkStats = this.rollback.getStats();
    this.netHudPill.classList.add('show');
    const desync = st.desyncDetected ? ' · ⚠️ DESYNC' : '';
    this.netHudPill.textContent = `🌐 ${st.transportMode.toUpperCase()} · ${st.pingMs}ms · RB:${st.rollbackFrames}f${desync}`;
  }

  private populateChars(): void {
    for (const cid of ROSTER_ORDER) {
      const opt = document.createElement('option');
      opt.value = cid;
      opt.textContent = CHARACTER_MANIFEST[cid].name;
      this.charSelect.appendChild(opt);
    }
  }

  private syncInputsFromStore(): void {
    const s = settingsStore.getState();
    this.nameInput.value = s.playerName;
    this.urlInput.value = s.onlineServerUrl;
    this.delayInput.value = String(s.inputDelayFrames);
    this.delayValEl.textContent = `${s.inputDelayFrames}f`;
    this.charSelect.value = this.engine.selectedP1;
  }

  private bindEvents(): void {
    mustEl('btn-open-online').addEventListener('click', () => this.open());
    mustEl('onl-close-btn').addEventListener('click', () => this.close());

    this.delayInput.addEventListener('input', () => {
      const v = Number(this.delayInput.value);
      this.delayValEl.textContent = `${v}f`;
      settingsStore.getState().updateSettings({ inputDelayFrames: v });
    });

    const ensureConnected = async (): Promise<boolean> => {
      const playerName = this.nameInput.value.trim() || 'Amigo';
      const onlineServerUrl = this.urlInput.value.trim() || 'ws://127.0.0.1:8787';
      settingsStore.getState().updateSettings({ playerName, onlineServerUrl });
      if (this.client.isConnected()) return true;
      this.setStatus('Connecting...');
      try {
        await this.client.connect(onlineServerUrl);
        return true;
      } catch {
        return false;
      }
    };

    mustEl('onl-create-btn').addEventListener('click', () => {
      void ensureConnected().then((ok) => {
        if (ok) this.client.createRoom(settingsStore.getState().playerName);
      });
    });

    mustEl('onl-join-btn').addEventListener('click', () => {
      const code = this.codeInput.value.trim();
      if (!code) {
        this.setStatus('❌ Enter a room code first.');
        return;
      }
      void ensureConnected().then((ok) => {
        if (ok) this.client.joinRoom(code, settingsStore.getState().playerName);
      });
    });

    mustEl('onl-quick-btn').addEventListener('click', () => {
      void ensureConnected().then((ok) => {
        if (ok) this.client.quickMatch(settingsStore.getState().playerName);
      });
    });

    mustEl('onl-leave-btn').addEventListener('click', () => {
      this.client.leaveRoom();
      this.roomBoxEl.style.display = 'none';
      this.isReady = false;
      this.setStatus('Left room.');
    });

    this.charSelect.addEventListener('change', () => {
      const cid = this.charSelect.value as CharacterId;
      const s = settingsStore.getState();
      this.client.selectLoadout(cid, this.yourSide === 'p2' ? s.p2Palette : s.p1Palette, this.engine.currentStageIdx, s.ruleset);
    });

    this.readyBtn.addEventListener('click', () => {
      this.isReady = !this.isReady;
      const cid = this.charSelect.value as CharacterId;
      const s = settingsStore.getState();
      this.client.selectLoadout(cid, this.yourSide === 'p2' ? s.p2Palette : s.p1Palette, this.engine.currentStageIdx, s.ruleset);
      this.client.setReady(this.isReady);
      this.readyBtn.textContent = this.isReady ? '✅ READY (CANCEL)' : '⚡ READY UP';
    });
  }

  private setStatus(msg: string): void {
    this.statusEl.textContent = msg;
  }

  private handleRoomState(msg: Extract<ServerMessage, { type: 'room_state' }>): void {
    this.yourSide = msg.yourSide;
    this.roomBoxEl.style.display = 'flex';
    this.roomCodeBadge.textContent = `ROOM: ${msg.roomCode} (${msg.yourSide.toUpperCase()})`;
    this.playersEl.innerHTML = msg.players
      .map(
        (p) =>
          `<div class="onl-player-row"><b>${p.side.toUpperCase()}</b> ${p.name} · ${CHARACTER_MANIFEST[p.charId].name.split(' ')[0]} · ${
            p.ready ? '✅ READY' : '⏳'
          }</div>`
      )
      .join('');
    this.setStatus(msg.players.length >= 2 ? 'Rival connected! Ready up to fight.' : 'Share Room Code with a friend.');
  }

  private handleMatchStart(msg: Extract<ServerMessage, { type: 'match_start' }>): void {
    this.isReady = false;
    this.readyBtn.textContent = '⚡ READY UP';
    this.close();
    const localSide: PlayerSide = this.yourSide === 'p2' ? 'p2' : 'p1';
    const delay = settingsStore.getState().inputDelayFrames;
    this.rollback = new RollbackManager(this.engine, localSide, delay, this.client);
    this.startPing();
    this.callbacks.onStartOnlineMatch(msg, localSide, this.rollback);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.rollback?.sendPing();
      this.updateNetHud();
    }, 1000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
