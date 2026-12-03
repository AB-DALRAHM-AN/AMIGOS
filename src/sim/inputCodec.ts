import type { ActionType, FighterInput } from '../types/game';

export const InputBit = {
  LEFT: 1 << 0,
  RIGHT: 1 << 1,
  UP: 1 << 2,
  DOWN: 1 << 3,
  GUARD: 1 << 4,
  LIGHT: 1 << 5,
  HEAVY: 1 << 6,
  GRAB: 1 << 7,
  DASH: 1 << 8,
  PROP1: 1 << 9,
  PROP2: 1 << 10,
  ASAB: 1 << 11,
  RAGE: 1 << 12,
  TAG: 1 << 13,
  SPECIAL1: 1 << 14,
  SPECIAL2: 1 << 15,
  ULTIMATE: 1 << 16,
} as const;

export function hasBit(mask: number, bit: number): boolean {
  return (mask & bit) !== 0;
}

export function justPressed(currMask: number, prevMask: number, bit: number): boolean {
  return (currMask & bit) !== 0 && (prevMask & bit) === 0;
}

export function packInput(hold: FighterInput, taps: readonly ActionType[]): number {
  let mask = 0;
  if (hold.left) mask |= InputBit.LEFT;
  if (hold.right) mask |= InputBit.RIGHT;
  if (hold.up) mask |= InputBit.UP;
  if (hold.down) mask |= InputBit.DOWN;
  if (hold.guard) mask |= InputBit.GUARD;

  for (const act of taps) {
    switch (act) {
      case 'light':
        mask |= InputBit.LIGHT;
        break;
      case 'heavy':
        mask |= InputBit.HEAVY;
        break;
      case 'grab':
        mask |= InputBit.GRAB;
        break;
      case 'dash':
        mask |= InputBit.DASH;
        break;
      case 'throw_dumbbell':
        mask |= InputBit.PROP1;
        break;
      case 'throw_laptop':
        mask |= InputBit.PROP2;
        break;
      case 'asab_heal':
        mask |= InputBit.ASAB;
        break;
      case 'rage':
        mask |= InputBit.RAGE;
        break;
      case 'tag':
        mask |= InputBit.TAG;
        break;
      case 'special1':
        mask |= InputBit.SPECIAL1;
        break;
      case 'special2':
        mask |= InputBit.SPECIAL2;
        break;
      case 'ultimate':
        mask |= InputBit.ULTIMATE;
        break;
    }
  }
  return mask >>> 0;
}

export function unpackHoldInput(mask: number): FighterInput {
  return {
    left: hasBit(mask, InputBit.LEFT),
    right: hasBit(mask, InputBit.RIGHT),
    up: hasBit(mask, InputBit.UP),
    down: hasBit(mask, InputBit.DOWN),
    guard: hasBit(mask, InputBit.GUARD),
  };
}

export function formatInputHistoryEntry(mask: number): string {
  const dirs: string[] = [];
  if (hasBit(mask, InputBit.UP)) dirs.push('↑');
  else if (hasBit(mask, InputBit.DOWN)) dirs.push('↓');
  if (hasBit(mask, InputBit.LEFT)) dirs.push('←');
  else if (hasBit(mask, InputBit.RIGHT)) dirs.push('→');

  const btns: string[] = [];
  if (hasBit(mask, InputBit.GUARD)) btns.push('G');
  if (hasBit(mask, InputBit.LIGHT)) btns.push('L');
  if (hasBit(mask, InputBit.HEAVY)) btns.push('H');
  if (hasBit(mask, InputBit.GRAB)) btns.push('TH');
  if (hasBit(mask, InputBit.DASH)) btns.push('DS');
  if (hasBit(mask, InputBit.PROP1)) btns.push('P1');
  if (hasBit(mask, InputBit.PROP2)) btns.push('P2');
  if (hasBit(mask, InputBit.SPECIAL1)) btns.push('S1');
  if (hasBit(mask, InputBit.SPECIAL2)) btns.push('S2');
  if (hasBit(mask, InputBit.ULTIMATE)) btns.push('ULT');
  if (hasBit(mask, InputBit.ASAB)) btns.push('ASAB');
  if (hasBit(mask, InputBit.RAGE)) btns.push('RAGE');
  if (hasBit(mask, InputBit.TAG)) btns.push('TAG');

  const dirStr = dirs.join('') || '•';
  return btns.length > 0 ? `${dirStr} ${btns.join('+')}` : dirStr;
}
