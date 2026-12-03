import { packInput } from '../sim/inputCodec';
import type { GameEngine } from '../sim/engine';
import { settingsStore } from '../store/settingsStore';
import type { ActionType, FighterInput, PlayerSide } from '../types/game';
import {
  GamepadPoller,
  type ConnectedPadInfo,
  type GamepadNavEvent,
  type GamepadProfileId,
} from './gamepad';

export interface InputCallbacks {
  onEscape(): void;
  onBanterSkip(): boolean;
  onGamepadNav?(nav: GamepadNavEvent): void;
  onGamepadConnectionChange?(): void;
}

type HoldDir = keyof FighterInput;

const EMPTY_HOLD: FighterInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  guard: false,
};

export function detectTouchDevice(): boolean {
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || navigator.maxTouchPoints > 0;
}

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly codes = new Set<string>();
  private readonly touchHold: FighterInput = { ...EMPTY_HOLD };
  private readonly latestGamepadHold: Record<PlayerSide, FighterInput> = {
    p1: { ...EMPTY_HOLD },
    p2: { ...EMPTY_HOLD },
  };
  private pendingP1Taps: ActionType[] = [];
  private pendingP2Taps: ActionType[] = [];
  private pendingTouchClash = false;
  private rebindCaptureCb: ((key: string) => void) | null = null;
  private readonly gamepads = new GamepadPoller();

  constructor(
    private readonly engine: GameEngine,
    canvasEl: HTMLCanvasElement,
    private readonly callbacks: InputCallbacks
  ) {
    this.bindKeyboard();
    this.bindTouchControls(canvasEl);
    this.bindGamepadEvents();
  }

  captureNextKey(cb: (key: string) => void): void {
    this.rebindCaptureCb = cb;
  }

  cancelKeyCapture(): void {
    this.rebindCaptureCb = null;
  }

  captureNextGamepadButton(cb: (btnIdx: number, padIndex: number, profile: GamepadProfileId) => void): void {
    this.gamepads.captureNextButton(cb);
  }

  cancelGamepadCapture(): void {
    this.gamepads.cancelButtonCapture();
  }

  getConnectedGamepadsInfo(): ConnectedPadInfo[] {
    return this.gamepads.getConnectedPadsInfo(settingsStore.getState().gamepad);
  }

  consumeTouchClash(): boolean {
    const v = this.pendingTouchClash;
    this.pendingTouchClash = false;
    return v;
  }

  /**
   * Polls all connected controllers once per animation frame so that:
   * 1) Taps are buffered into pendingP1Taps / pendingP2Taps and never dropped on >60Hz monitors.
   * 2) Menu navigation, banter skip, pause, KO rematch, and Settings remapping work seamlessly.
   */
  pollFrame(dtSec: number): void {
    if (this.gamepads.pollButtonCapture()) {
      this.latestGamepadHold.p1 = { ...EMPTY_HOLD };
      this.latestGamepadHold.p2 = { ...EMPTY_HOLD };
      return;
    }

    const gpCfg = settingsStore.getState().gamepad;
    const p1 = this.gamepads.pollSide('p1', gpCfg, dtSec);
    const p2 = this.gamepads.pollSide('p2', gpCfg, dtSec);

    this.latestGamepadHold.p1 = p1.hold;
    this.latestGamepadHold.p2 = p2.hold;

    if (this.engine.matchState === 'fighting' && !this.engine.isPaused) {
      if (p1.pausePressed || p2.pausePressed) {
        this.callbacks.onEscape();
        return;
      }
      if (p1.taps.length > 0) {
        this.pendingP1Taps.push(...p1.taps);
      }
      if (p2.taps.length > 0 && this.engine.isTwoPlayerMode()) {
        this.pendingP2Taps.push(...p2.taps);
      }
      return;
    }

    // Outside active fighting: banter skip, pause menu, main menu, or KO screen
    if ((p1.nav.anyButton || p2.nav.anyButton) && this.callbacks.onBanterSkip()) {
      return;
    }

    if (this.callbacks.onGamepadNav) {
      if (p1.connected) this.callbacks.onGamepadNav(p1.nav);
      if (p2.connected) this.callbacks.onGamepadNav(p2.nav);
    }
  }

  sampleMask(side: PlayerSide): number {
    const binds = settingsStore.getState().keybinds[side];
    const gpHold = this.latestGamepadHold[side];

    const isDown = (k: string): boolean => {
      const low = k.toLowerCase();
      return this.keys.has(low) || this.codes.has(k);
    };

    const hold: FighterInput =
      side === 'p1'
        ? {
            left: isDown(binds.left) || this.touchHold.left || gpHold.left,
            right: isDown(binds.right) || this.touchHold.right || gpHold.right,
            up: isDown(binds.up) || this.touchHold.up || gpHold.up,
            down: isDown(binds.down) || this.touchHold.down || gpHold.down,
            guard: isDown(binds.guard) || this.touchHold.guard || gpHold.guard,
          }
        : {
            left: isDown(binds.left) || gpHold.left,
            right: isDown(binds.right) || gpHold.right,
            up: isDown(binds.up) || gpHold.up,
            down: isDown(binds.down) || gpHold.down,
            guard: isDown(binds.guard) || gpHold.guard,
          };

    const taps = side === 'p1' ? this.pendingP1Taps : this.pendingP2Taps;
    if (side === 'p1') this.pendingP1Taps = [];
    else this.pendingP2Taps = [];

    return packInput(hold, taps);
  }

  private clearAll(): void {
    this.keys.clear();
    this.codes.clear();
    this.touchHold.left = false;
    this.touchHold.right = false;
    this.touchHold.up = false;
    this.touchHold.down = false;
    this.touchHold.guard = false;
    this.latestGamepadHold.p1 = { ...EMPTY_HOLD };
    this.latestGamepadHold.p2 = { ...EMPTY_HOLD };
  }

  private bindGamepadEvents(): void {
    const notify = () => {
      this.callbacks.onGamepadConnectionChange?.();
    };
    window.addEventListener('gamepadconnected', notify);
    window.addEventListener('gamepaddisconnected', notify);
  }

  private bindKeyboard(): void {
    window.addEventListener('blur', () => this.clearAll());

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      const k = e.key.toLowerCase();
      if (this.rebindCaptureCb) {
        e.preventDefault();
        const cb = this.rebindCaptureCb;
        this.rebindCaptureCb = null;
        cb(k);
        return;
      }

      this.keys.add(k);
      this.codes.add(e.code);

      if (e.repeat) return;

      if (k === 'escape' && this.engine.matchState !== 'menu') {
        this.callbacks.onEscape();
        return;
      }

      if (this.callbacks.onBanterSkip()) return;
      if (this.engine.isPaused || this.engine.matchState !== 'fighting') return;

      const { p1, p2 } = settingsStore.getState().keybinds;
      this.collectTapForKey(k, e.code, p1, this.pendingP1Taps);
      if (this.engine.isTwoPlayerMode()) {
        this.collectTapForKey(k, e.code, p2, this.pendingP2Taps);
      }
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.keys.delete(e.key.toLowerCase());
      this.codes.delete(e.code);
    });
  }

  private collectTapForKey(
    k: string,
    code: string,
    binds: ReturnType<typeof settingsStore.getState>['keybinds']['p1'],
    out: ActionType[]
  ): void {
    const match = (b: string): boolean => b.toLowerCase() === k || b === code;
    if (match(binds.light)) out.push('light');
    if (match(binds.heavy)) out.push('heavy');
    if (match(binds.grab)) out.push('grab');
    if (match(binds.dash)) out.push('dash');
    if (match(binds.prop1)) out.push('throw_dumbbell');
    if (match(binds.prop2)) out.push('throw_laptop');
    if (match(binds.asab)) out.push('asab_heal');
    if (match(binds.rage)) out.push('rage');
    if (match(binds.tag)) out.push('tag');
    if (match(binds.special1)) out.push('special1');
    if (match(binds.special2)) out.push('special2');
    if (match(binds.ultimate)) out.push('ultimate');
  }

  private bindTouchControls(canvasEl: HTMLCanvasElement): void {
    document.querySelectorAll<HTMLElement>('[data-hold]').forEach((btn) => {
      const dir = btn.dataset.hold as HoldDir | undefined;
      if (!dir) return;

      const on = (e: PointerEvent) => {
        e.preventDefault();
        if (btn.setPointerCapture) {
          try {
            btn.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic events
          }
        }
        this.touchHold[dir] = true;
        btn.classList.add('active');
      };

      const off = (e: PointerEvent) => {
        e.preventDefault();
        this.touchHold[dir] = false;
        btn.classList.remove('active');
      };

      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('lostpointercapture', off);
    });

    document.querySelectorAll<HTMLElement>('[data-tap]').forEach((btn) => {
      const act = btn.dataset.tap as ActionType | undefined;
      if (!act) return;

      btn.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        btn.classList.add('active');
        window.setTimeout(() => btn.classList.remove('active'), 110);
        if (this.engine.matchState === 'fighting' && !this.engine.isPaused) {
          this.pendingP1Taps.push(act);
        }
      });
    });

    canvasEl.addEventListener('pointerdown', (e: PointerEvent) => {
      if (this.engine.clashState && this.engine.matchState === 'fighting' && !this.engine.isPaused) {
        e.preventDefault();
        this.pendingTouchClash = true;
      }
    });
  }
}
