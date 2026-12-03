import type { ActionType, FighterInput, PlayerSide } from '../types/game';

export type GamepadProfileId = 'standard' | 'directinput-ps';

export interface GamepadButtonLayout {
  readonly south: number; // Cross / A
  readonly east: number; // Circle / B
  readonly west: number; // Square / X
  readonly north: number; // Triangle / Y
  readonly l1: number; // LB / L1
  readonly r1: number; // RB / R1
  readonly l2: number; // LT / L2
  readonly r2: number; // RT / R2
  readonly select: number; // Select / Back / Share
  readonly start: number; // Start / Options
  readonly l3: number; // L3
  readonly r3: number; // R3
  readonly dpadUp: number;
  readonly dpadDown: number;
  readonly dpadLeft: number;
  readonly dpadRight: number;
}

export type GamepadBindAction =
  | 'guard'
  | 'light'
  | 'heavy'
  | 'grab'
  | 'dash'
  | 'prop1'
  | 'prop2'
  | 'asab'
  | 'rage'
  | 'tag'
  | 'special1'
  | 'special2'
  | 'ultimate'
  | 'pause';

/** Optional per-action button index overrides. -1 means "use auto-detected profile default". */
export type PlayerGamepadBinds = Record<GamepadBindAction, number>;

export interface GamepadConfig {
  readonly swapSlots: boolean;
  readonly deadzone: number;
  readonly p1: PlayerGamepadBinds;
  readonly p2: PlayerGamepadBinds;
}

export const DEFAULT_PLAYER_GAMEPAD_BINDS: PlayerGamepadBinds = {
  guard: -1,
  light: -1,
  heavy: -1,
  grab: -1,
  dash: -1,
  prop1: -1,
  prop2: -1,
  asab: -1,
  rage: -1,
  tag: -1,
  special1: -1,
  special2: -1,
  ultimate: -1,
  pause: -1,
};

export const DEFAULT_GAMEPAD_CONFIG: GamepadConfig = {
  swapSlots: false,
  deadzone: 0.35,
  p1: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
  p2: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
};

const STANDARD_LAYOUT: GamepadButtonLayout = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  select: 8,
  start: 9,
  l3: 10,
  r3: 11,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
};

/**
 * DirectInput PS2-style USB controllers (e.g., Twin USB Joystick VID_0810&PID_0001,
 * DragonRise, ShanWan, Generic USB Joystick) report 12 buttons on Windows Chromium:
 * 0=Triangle, 1=Circle, 2=Cross, 3=Square, 4=L2, 5=R2, 6=L1, 7=R1, 8=Select, 9=Start, 10=L3, 11=R3.
 * D-Pad is on axes[0]/axes[1] (when Analog is OFF) or POV hat axes[9] (when Analog is ON).
 */
const DIRECTINPUT_PS_LAYOUT: GamepadButtonLayout = {
  north: 0,
  east: 1,
  south: 2,
  west: 3,
  l2: 4,
  r2: 5,
  l1: 6,
  r1: 7,
  select: 8,
  start: 9,
  l3: 10,
  r3: 11,
  dpadUp: -1,
  dpadDown: -1,
  dpadLeft: -1,
  dpadRight: -1,
};

export interface GamepadNavEvent {
  readonly side: PlayerSide;
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly confirm: boolean;
  readonly back: boolean;
  readonly start: boolean;
  readonly select: boolean;
  readonly lb: boolean;
  readonly rb: boolean;
  readonly anyButton: boolean;
}

export interface GamepadSample {
  readonly connected: boolean;
  readonly hold: FighterInput;
  readonly taps: readonly ActionType[];
  readonly pausePressed: boolean;
  readonly nav: GamepadNavEvent;
}

export interface ConnectedPadInfo {
  readonly index: number;
  readonly id: string;
  readonly shortName: string;
  readonly mapping: string;
  readonly profile: GamepadProfileId;
  readonly assignedSide: PlayerSide | null;
  readonly buttonCount: number;
  readonly axisCount: number;
  readonly activeButtons: readonly number[];
  readonly activeDirs: readonly string[];
}

export interface GamepadLike {
  readonly index: number;
  readonly id: string;
  readonly connected: boolean;
  readonly mapping: string;
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly axes: readonly number[];
}

const EMPTY_HOLD: FighterInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  guard: false,
};

function makeEmptyNav(side: PlayerSide): GamepadNavEvent {
  return {
    side,
    up: false,
    down: false,
    left: false,
    right: false,
    confirm: false,
    back: false,
    start: false,
    select: false,
    lb: false,
    rb: false,
    anyButton: false,
  };
}

export function detectGamepadProfile(gp: Pick<GamepadLike, 'id' | 'mapping' | 'buttons'>): GamepadProfileId {
  if (gp.mapping === 'standard') {
    return 'standard';
  }
  const lower = gp.id.toLowerCase();
  if (
    lower.includes('0810') ||
    lower.includes('twin usb') ||
    lower.includes('generic usb') ||
    lower.includes('usb joystick') ||
    lower.includes('usb gamepad') ||
    lower.includes('dragonrise') ||
    lower.includes('shanwan') ||
    lower.includes('0079') ||
    lower.includes('0e8f')
  ) {
    return 'directinput-ps';
  }
  // Most non-standard Windows DirectInput pads have <= 12 buttons and use PS2-style numbering.
  if (gp.buttons.length <= 13) {
    return 'directinput-ps';
  }
  return 'standard';
}

export function getProfileLayout(profile: GamepadProfileId): GamepadButtonLayout {
  return profile === 'directinput-ps' ? DIRECTINPUT_PS_LAYOUT : STANDARD_LAYOUT;
}

export function getShortGamepadName(id: string): string {
  const cleaned = id
    .replace(/\s*\(STANDARD GAMEPAD[^)]*\)/gi, '')
    .replace(/\s*\(Vendor:\s*[0-9a-f]+\s*Product:\s*[0-9a-f]+\)/gi, '')
    .trim();
  if (cleaned.length <= 28) return cleaned || 'USB Controller';
  return cleaned.slice(0, 26) + '…';
}

export function formatGamepadButtonName(btnIdx: number, profile: GamepadProfileId): string {
  if (btnIdx < 0) return 'AUTO';
  const layout = getProfileLayout(profile);
  if (profile === 'directinput-ps') {
    if (btnIdx === layout.north) return '△ / B0';
    if (btnIdx === layout.east) return '○ / B1';
    if (btnIdx === layout.south) return '✕ / B2';
    if (btnIdx === layout.west) return '□ / B3';
    if (btnIdx === layout.l2) return 'L2 / B4';
    if (btnIdx === layout.r2) return 'R2 / B5';
    if (btnIdx === layout.l1) return 'L1 / B6';
    if (btnIdx === layout.r1) return 'R1 / B7';
    if (btnIdx === layout.select) return 'SEL / B8';
    if (btnIdx === layout.start) return 'START / B9';
    if (btnIdx === layout.l3) return 'L3 / B10';
    if (btnIdx === layout.r3) return 'R3 / B11';
  } else {
    if (btnIdx === layout.south) return 'A / ✕';
    if (btnIdx === layout.east) return 'B / ○';
    if (btnIdx === layout.west) return 'X / □';
    if (btnIdx === layout.north) return 'Y / △';
    if (btnIdx === layout.l1) return 'LB / L1';
    if (btnIdx === layout.r1) return 'RB / R1';
    if (btnIdx === layout.l2) return 'LT / L2';
    if (btnIdx === layout.r2) return 'RT / R2';
    if (btnIdx === layout.select) return 'BACK / SEL';
    if (btnIdx === layout.start) return 'START';
    if (btnIdx === layout.l3) return 'L3';
    if (btnIdx === layout.r3) return 'R3';
  }
  return `BTN ${btnIdx}`;
}

export interface PovDirections {
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
}

const POV_NEUTRAL: PovDirections = { up: false, down: false, left: false, right: false };

/**
 * Decodes Chromium's Windows DirectInput 8-way POV hat axis (typically axes[9]).
 * Values are encoded in 8 steps from -1.0 (Up) to +1.0 (Up-Left) in increments of 2/7 (~0.2857).
 * Centered/neutral is > 1.05 (typically ~3.2857 or ~1.2857).
 * Using a tight tolerance (0.09) around each 2/7 step ensures a resting 0.0 axis never false-triggers.
 */
export function decodePovHat(val: number): PovDirections {
  if (!Number.isFinite(val) || Math.abs(val) > 1.08) {
    return POV_NEUTRAL;
  }
  const tol = 0.09;
  if (Math.abs(val - -1.0) <= tol) return { up: true, down: false, left: false, right: false };
  if (Math.abs(val - -5 / 7) <= tol) return { up: true, down: false, left: false, right: true };
  if (Math.abs(val - -3 / 7) <= tol) return { up: false, down: false, left: false, right: true };
  if (Math.abs(val - -1 / 7) <= tol) return { up: false, down: true, left: false, right: true };
  if (Math.abs(val - 1 / 7) <= tol) return { up: false, down: true, left: false, right: false };
  if (Math.abs(val - 3 / 7) <= tol) return { up: false, down: true, left: true, right: false };
  if (Math.abs(val - 5 / 7) <= tol) return { up: false, down: false, left: true, right: false };
  if (Math.abs(val - 1.0) <= tol) return { up: true, down: false, left: true, right: false };
  return POV_NEUTRAL;
}

function readDirections(
  gp: GamepadLike,
  currButtons: readonly boolean[],
  layout: GamepadButtonLayout,
  deadzone: number
): PovDirections {
  const dzX = Math.max(0.15, Math.min(0.75, deadzone));
  const dzY = Math.max(0.25, Math.min(0.8, deadzone + 0.1));

  const axX = gp.axes[0] ?? 0;
  const axY = gp.axes[1] ?? 0;

  let left = axX < -dzX;
  let right = axX > dzX;
  let up = axY < -dzY;
  let down = axY > dzY;

  if (layout.dpadUp >= 0 && currButtons[layout.dpadUp]) up = true;
  if (layout.dpadDown >= 0 && currButtons[layout.dpadDown]) down = true;
  if (layout.dpadLeft >= 0 && currButtons[layout.dpadLeft]) left = true;
  if (layout.dpadRight >= 0 && currButtons[layout.dpadRight]) right = true;

  // DirectInput POV hat switch is reported on axes[9] in Chromium on Windows
  if (gp.mapping !== 'standard' && gp.axes.length >= 10) {
    const pov = decodePovHat(gp.axes[9] ?? 3.2857);
    if (pov.up) up = true;
    if (pov.down) down = true;
    if (pov.left) left = true;
    if (pov.right) right = true;
  }

  return { up, down, left, right };
}

function resolveButtonIndex(
  overrideIdx: number,
  fallbackIdx: number
): number {
  return overrideIdx >= 0 ? overrideIdx : fallbackIdx;
}

interface DirRepeatState {
  dir: 'up' | 'down' | 'left' | 'right' | null;
  heldSec: number;
  repeatAccSec: number;
}

const NAV_REPEAT_DELAY_SEC = 0.34;
const NAV_REPEAT_INTERVAL_SEC = 0.14;

export class GamepadPoller {
  private readonly prevButtonsByPad = new Map<number, boolean[]>();
  private readonly navRepeatByPad = new Map<number, DirRepeatState>();
  private captureCb: ((btnIdx: number, padIndex: number, profile: GamepadProfileId) => void) | null = null;
  private capturePrevButtons = new Map<number, boolean[]>();

  constructor(
    private readonly getGamepadsFn: () => readonly (GamepadLike | null)[] = () =>
      typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
        ? Array.from(navigator.getGamepads())
        : []
  ) {}

  captureNextButton(cb: (btnIdx: number, padIndex: number, profile: GamepadProfileId) => void): void {
    this.captureCb = cb;
    this.capturePrevButtons.clear();
    for (const gp of this.getConnectedGamepads()) {
      this.capturePrevButtons.set(
        gp.index,
        gp.buttons.map((b) => b.pressed || b.value > 0.45)
      );
    }
  }

  cancelButtonCapture(): void {
    this.captureCb = null;
    this.capturePrevButtons.clear();
  }

  isCapturingButton(): boolean {
    return this.captureCb !== null;
  }

  getConnectedGamepads(): GamepadLike[] {
    const raw = this.getGamepadsFn();
    const active: GamepadLike[] = [];
    for (const gp of raw) {
      if (gp && gp.connected) {
        active.push(gp);
      }
    }
    active.sort((a, b) => a.index - b.index);
    return active;
  }

  getAssignedPad(side: PlayerSide, config: GamepadConfig): GamepadLike | null {
    const connected = this.getConnectedGamepads();
    if (connected.length === 0) return null;
    if (connected.length === 1) {
      if (config.swapSlots) {
        return side === 'p2' ? connected[0] : null;
      }
      return side === 'p1' ? connected[0] : null;
    }
    if (config.swapSlots) {
      return side === 'p1' ? connected[1] : connected[0];
    }
    return side === 'p1' ? connected[0] : connected[1];
  }

  getConnectedPadsInfo(config: GamepadConfig): ConnectedPadInfo[] {
    const connected = this.getConnectedGamepads();
    const p1Pad = this.getAssignedPad('p1', config);
    const p2Pad = this.getAssignedPad('p2', config);

    return connected.map((gp) => {
      const profile = detectGamepadProfile(gp);
      const layout = getProfileLayout(profile);
      const curr = gp.buttons.map((b) => b.pressed || b.value > 0.45);
      const activeButtons: number[] = [];
      for (let i = 0; i < curr.length; i++) {
        if (curr[i]) activeButtons.push(i);
      }
      const dirs = readDirections(gp, curr, layout, config.deadzone);
      const activeDirs: string[] = [];
      if (dirs.up) activeDirs.push('↑');
      if (dirs.down) activeDirs.push('↓');
      if (dirs.left) activeDirs.push('←');
      if (dirs.right) activeDirs.push('→');

      const assignedSide: PlayerSide | null =
        p1Pad && p1Pad.index === gp.index ? 'p1' : p2Pad && p2Pad.index === gp.index ? 'p2' : null;

      return {
        index: gp.index,
        id: gp.id,
        shortName: getShortGamepadName(gp.id),
        mapping: gp.mapping || 'directinput',
        profile,
        assignedSide,
        buttonCount: gp.buttons.length,
        axisCount: gp.axes.length,
        activeButtons,
        activeDirs,
      };
    });
  }

  /**
   * Checks if a button capture is active; if a newly pressed button is detected on any
   * connected pad, invokes the capture callback and returns true (suppressing normal input).
   */
  pollButtonCapture(): boolean {
    if (!this.captureCb) return false;
    const connected = this.getConnectedGamepads();
    for (const gp of connected) {
      const prev = this.capturePrevButtons.get(gp.index) ?? [];
      const curr = gp.buttons.map((b) => b.pressed || b.value > 0.45);
      for (let i = 0; i < curr.length; i++) {
        if (curr[i] && !prev[i]) {
          const cb = this.captureCb;
          this.captureCb = null;
          this.capturePrevButtons.clear();
          this.prevButtonsByPad.set(gp.index, curr);
          cb(i, gp.index, detectGamepadProfile(gp));
          return true;
        }
      }
      this.capturePrevButtons.set(gp.index, curr);
    }
    return true;
  }

  pollSide(side: PlayerSide, config: GamepadConfig, dtSec = 1 / 60): GamepadSample {
    const gp = this.getAssignedPad(side, config);
    if (!gp) {
      return {
        connected: false,
        hold: { ...EMPTY_HOLD },
        taps: [],
        pausePressed: false,
        nav: makeEmptyNav(side),
      };
    }

    const profile = detectGamepadProfile(gp);
    const layout = getProfileLayout(profile);
    const binds = config[side];

    const prev = this.prevButtonsByPad.get(gp.index) ?? [];
    const curr = gp.buttons.map((b) => b.pressed || b.value > 0.45);
    const isDown = (idx: number): boolean => idx >= 0 && Boolean(curr[idx]);
    const pressedNow = (idx: number): boolean => idx >= 0 && Boolean(curr[idx] && !prev[idx]);

    const dirs = readDirections(gp, curr, layout, config.deadzone);

    const guardIdx = resolveButtonIndex(binds.guard, layout.l1);
    const lightIdx = resolveButtonIndex(binds.light, layout.west);
    const heavyIdx = resolveButtonIndex(binds.heavy, layout.north);
    const grabIdx = resolveButtonIndex(binds.grab, layout.south);
    const special1Idx = resolveButtonIndex(binds.special1, layout.east);
    const dashIdx = resolveButtonIndex(binds.dash, layout.r1);
    const special2Idx = resolveButtonIndex(binds.special2, layout.l2);
    const ultimateIdx = resolveButtonIndex(binds.ultimate, layout.r2);
    const prop1Idx = resolveButtonIndex(binds.prop1, layout.l3);
    const prop2Idx = resolveButtonIndex(binds.prop2, layout.r3);
    const asabIdx = resolveButtonIndex(binds.asab, layout.select);
    const pauseIdx = resolveButtonIndex(binds.pause, layout.start);
    const rageIdx = binds.rage; // default: L1+R1 chord unless explicitly bound
    const tagIdx = binds.tag; // default: Select (also triggers tag in 2v2 tag mode)

    const hold: FighterInput = {
      left: dirs.left,
      right: dirs.right,
      up: dirs.up,
      down: dirs.down,
      guard: isDown(guardIdx),
    };

    const taps: ActionType[] = [];
    if (pressedNow(lightIdx)) taps.push('light');
    if (pressedNow(heavyIdx)) taps.push('heavy');
    if (pressedNow(grabIdx)) taps.push('grab');
    if (pressedNow(special1Idx)) taps.push('special1');
    if (pressedNow(dashIdx)) taps.push('dash');
    if (pressedNow(special2Idx)) taps.push('special2');
    if (pressedNow(ultimateIdx)) taps.push('ultimate');
    if (pressedNow(prop1Idx)) taps.push('throw_dumbbell');
    if (pressedNow(prop2Idx)) taps.push('throw_laptop');
    if (pressedNow(asabIdx)) taps.push('asab_heal');

    if (rageIdx >= 0) {
      if (pressedNow(rageIdx)) taps.push('rage');
    } else if (
      isDown(layout.l1) &&
      isDown(layout.r1) &&
      (pressedNow(layout.l1) || pressedNow(layout.r1))
    ) {
      taps.push('rage');
    }

    if (tagIdx >= 0) {
      if (pressedNow(tagIdx)) taps.push('tag');
    } else if (pressedNow(layout.select)) {
      taps.push('tag');
    }

    const pausePressed = pressedNow(pauseIdx);

    // Directional repeat for menu navigation
    const primaryDir: DirRepeatState['dir'] = dirs.left
      ? 'left'
      : dirs.right
        ? 'right'
        : dirs.up
          ? 'up'
          : dirs.down
            ? 'down'
            : null;

    let rep = this.navRepeatByPad.get(gp.index);
    if (!rep) {
      rep = { dir: null, heldSec: 0, repeatAccSec: 0 };
      this.navRepeatByPad.set(gp.index, rep);
    }

    let navDirFire: DirRepeatState['dir'] = null;
    if (primaryDir === null) {
      rep.dir = null;
      rep.heldSec = 0;
      rep.repeatAccSec = 0;
    } else if (primaryDir !== rep.dir) {
      rep.dir = primaryDir;
      rep.heldSec = 0;
      rep.repeatAccSec = 0;
      navDirFire = primaryDir;
    } else {
      rep.heldSec += dtSec;
      if (rep.heldSec >= NAV_REPEAT_DELAY_SEC) {
        rep.repeatAccSec += dtSec;
        if (rep.repeatAccSec >= NAV_REPEAT_INTERVAL_SEC) {
          rep.repeatAccSec -= NAV_REPEAT_INTERVAL_SEC;
          navDirFire = primaryDir;
        }
      }
    }

    let anyButton = false;
    for (let i = 0; i < curr.length; i++) {
      if (curr[i] && !prev[i]) {
        anyButton = true;
        break;
      }
    }

    const nav: GamepadNavEvent = {
      side,
      up: navDirFire === 'up',
      down: navDirFire === 'down',
      left: navDirFire === 'left',
      right: navDirFire === 'right',
      confirm: pressedNow(layout.south),
      back: pressedNow(layout.east),
      start: pressedNow(layout.start),
      select: pressedNow(layout.select),
      lb: pressedNow(layout.l1),
      rb: pressedNow(layout.r1),
      anyButton,
    };

    this.prevButtonsByPad.set(gp.index, curr);
    return {
      connected: true,
      hold,
      taps,
      pausePressed,
      nav,
    };
  }
}
