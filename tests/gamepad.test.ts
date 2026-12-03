import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAMEPAD_CONFIG,
  DEFAULT_PLAYER_GAMEPAD_BINDS,
  GamepadPoller,
  decodePovHat,
  detectGamepadProfile,
  type GamepadConfig,
  type GamepadLike,
} from '../src/input/gamepad';

function makeButtons(count: number, pressedIndices: readonly number[] = []): { pressed: boolean; value: number }[] {
  const set = new Set(pressedIndices);
  return Array.from({ length: count }, (_, i) => ({
    pressed: set.has(i),
    value: set.has(i) ? 1 : 0,
  }));
}

function makeTwinUsbPad(
  index: number,
  pressed: readonly number[] = [],
  axes: readonly number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
): GamepadLike {
  return {
    index,
    id: 'Twin USB Joystick (Vendor: 0810 Product: 0001)',
    connected: true,
    mapping: '',
    buttons: makeButtons(12, pressed),
    axes,
  };
}

function makeStandardPad(
  index: number,
  pressed: readonly number[] = [],
  axes: readonly number[] = [0, 0, 0, 0]
): GamepadLike {
  return {
    index,
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
    connected: true,
    mapping: 'standard',
    buttons: makeButtons(17, pressed),
    axes,
  };
}

describe('GamepadPoller & DirectInput / Twin USB support', () => {
  it('detects standard vs DirectInput Twin USB (0810:0001) profiles', () => {
    expect(detectGamepadProfile(makeStandardPad(0))).toBe('standard');
    expect(detectGamepadProfile(makeTwinUsbPad(0))).toBe('directinput-ps');
  });

  it('decodes 8-way DirectInput POV hat axes accurately without false-triggering on 0.0', () => {
    expect(decodePovHat(3.285714)).toEqual({ up: false, down: false, left: false, right: false });
    expect(decodePovHat(0.0)).toEqual({ up: false, down: false, left: false, right: false });
    expect(decodePovHat(-1.0)).toEqual({ up: true, down: false, left: false, right: false });
    expect(decodePovHat(-5 / 7)).toEqual({ up: true, down: false, left: false, right: true });
    expect(decodePovHat(-3 / 7)).toEqual({ up: false, down: false, left: false, right: true });
    expect(decodePovHat(-1 / 7)).toEqual({ up: false, down: true, left: false, right: true });
    expect(decodePovHat(1 / 7)).toEqual({ up: false, down: true, left: false, right: false });
    expect(decodePovHat(3 / 7)).toEqual({ up: false, down: true, left: true, right: false });
    expect(decodePovHat(5 / 7)).toEqual({ up: false, down: false, left: true, right: false });
    expect(decodePovHat(1.0)).toEqual({ up: true, down: false, left: true, right: false });
  });

  it('maps Twin USB Joystick (0810:0001) buttons and POV hat D-pad correctly', () => {
    let pads: (GamepadLike | null)[] = [null, makeTwinUsbPad(1, [3, 6], [0, 0, 0, 0, 0, 0, 0, 0, 0, 5 / 7])];
    const poller = new GamepadPoller(() => pads);

    const s1 = poller.pollSide('p1', DEFAULT_GAMEPAD_CONFIG);
    expect(s1.connected).toBe(true);
    expect(s1.hold.left).toBe(true); // POV hat Left (+5/7)
    expect(s1.hold.guard).toBe(true); // Button 6 = L1 on Twin USB
    expect(s1.taps).toContain('light'); // Button 3 = Square on Twin USB
    expect(s1.pausePressed).toBe(false);

    // Holding the same button on the next frame does not re-fire tap, while Start (btn 9) triggers pause
    pads = [null, makeTwinUsbPad(1, [3, 6, 9], [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714])];
    const s2 = poller.pollSide('p1', DEFAULT_GAMEPAD_CONFIG);
    expect(s2.taps).not.toContain('light');
    expect(s2.pausePressed).toBe(true);
    expect(s2.nav.start).toBe(true);
  });

  it('handles sparse gamepad slots and P1/P2 slot swapping', () => {
    const padA = makeTwinUsbPad(1, [0]); // Triangle -> heavy
    const padB = makeStandardPad(3, [2]); // X -> light
    const poller = new GamepadPoller(() => [null, padA, null, padB]);

    const p1 = poller.pollSide('p1', DEFAULT_GAMEPAD_CONFIG);
    const p2 = poller.pollSide('p2', DEFAULT_GAMEPAD_CONFIG);
    expect(p1.taps).toContain('heavy');
    expect(p2.taps).toContain('light');

    // Swapping slots assigns padB to P1 and padA to P2
    const swappedCfg: GamepadConfig = { ...DEFAULT_GAMEPAD_CONFIG, swapSlots: true };
    const info = poller.getConnectedPadsInfo(swappedCfg);
    expect(info.find((p) => p.index === 1)?.assignedSide).toBe('p2');
    expect(info.find((p) => p.index === 3)?.assignedSide).toBe('p1');
  });

  it('supports custom button overrides and button capture for remapping', () => {
    let pads: (GamepadLike | null)[] = [makeTwinUsbPad(0, [])];
    const poller = new GamepadPoller(() => pads);

    let capturedBtn = -1;
    poller.captureNextButton((btnIdx) => {
      capturedBtn = btnIdx;
    });

    // No button pressed yet
    expect(poller.pollButtonCapture()).toBe(true);
    expect(capturedBtn).toBe(-1);

    // Press button 5 -> captured!
    pads = [makeTwinUsbPad(0, [5])];
    expect(poller.pollButtonCapture()).toBe(true);
    expect(capturedBtn).toBe(5);
    expect(poller.isCapturingButton()).toBe(false);

    // Custom override: map light to button 5
    const customCfg: GamepadConfig = {
      ...DEFAULT_GAMEPAD_CONFIG,
      p1: { ...DEFAULT_PLAYER_GAMEPAD_BINDS, light: 5 },
    };
    // Release then press button 5
    pads = [makeTwinUsbPad(0, [])];
    poller.pollSide('p1', customCfg);
    pads = [makeTwinUsbPad(0, [5])];
    const sample = poller.pollSide('p1', customCfg);
    expect(sample.taps).toContain('light');
  });
});
