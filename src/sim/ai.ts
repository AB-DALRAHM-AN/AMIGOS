import type { ActionType, FighterInput, GameMode, PartyModifiers } from '../types/game';
import type { SimContext } from './combat';
import type { FighterSim } from './fighter';
import { packInput } from './inputCodec';

const EMPTY_INPUT: FighterInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  guard: false,
};

export class CpuController {
  private aiTimerFrames = 0;
  private aiHold: FighterInput = { ...EMPTY_INPUT };

  reset(): void {
    this.aiTimerFrames = 0;
    this.aiHold = { ...EMPTY_INPUT };
  }

  computeInputMask(
    ctx: SimContext,
    cpu: FighterSim,
    opp: FighterSim,
    gameMode: GameMode,
    partyMods: PartyModifiers
  ): number {
    this.aiTimerFrames--;
    const dist = Math.abs(opp.x - cpu.x);
    const towardLeft = opp.x < cpu.x;
    const hard = gameMode === 'cpu-hard' || gameMode === 'arcade';
    const taps: ActionType[] = [];

    if (this.aiTimerFrames <= 0) {
      const r = ctx.rng.next();
      this.aiTimerFrames = hard
        ? 18 + Math.floor(ctx.rng.next() * 14)
        : 32 + Math.floor(ctx.rng.next() * 20);
      this.aiHold = { ...EMPTY_INPUT };

      if (gameMode === 'tag-2v2' && cpu.hp <= cpu.maxHp * 0.28 && cpu.canUse('tag', gameMode, partyMods) && r < 0.6) {
        taps.push('tag');
      } else if (cpu.hp <= cpu.maxHp * 0.45 && cpu.canUse('asab_heal', gameMode, partyMods) && dist > 1.8 && r < 0.45) {
        taps.push('asab_heal');
      } else if (cpu.canUse('ultimate', gameMode, partyMods) && dist <= 2.9 && r < (hard ? 0.42 : 0.22)) {
        taps.push('ultimate');
      } else if (dist > 2.35) {
        if (cpu.canUse('special2', gameMode, partyMods) && r < (hard ? 0.28 : 0.16)) {
          taps.push('special2');
        } else if (cpu.canUse('throw_dumbbell', gameMode, partyMods) && r < (hard ? 0.48 : 0.32)) {
          taps.push('throw_dumbbell');
        } else if (cpu.canUse('throw_laptop', gameMode, partyMods) && r < (hard ? 0.65 : 0.44)) {
          taps.push('throw_laptop');
        } else {
          this.aiHold.left = towardLeft;
          this.aiHold.right = !towardLeft;
          if (hard && r > 0.85) taps.push('dash');
        }
      } else if (dist > 1.45) {
        if (cpu.canUse('special1', gameMode, partyMods) && r < (hard ? 0.3 : 0.16)) {
          taps.push('special1');
        } else if (r < 0.65) {
          this.aiHold.left = towardLeft;
          this.aiHold.right = !towardLeft;
        } else if (r < 0.82) {
          this.aiHold.guard = true;
        } else {
          this.aiHold.up = true;
        }
      } else {
        if (opp.isBusy() && r < (hard ? 0.52 : 0.28)) {
          this.aiHold.guard = true;
          if (hard && r < 0.2) this.aiHold.down = true;
        } else if (opp.state === 'guard' && r < (hard ? 0.35 : 0.15)) {
          taps.push('grab');
        } else if (r < 0.42) {
          taps.push('light');
        } else if (r < 0.72) {
          if (r > 0.62) this.aiHold.down = true;
          taps.push('heavy');
        } else if (cpu.canUse('special1', gameMode, partyMods) && r < 0.88) {
          taps.push('special1');
        } else {
          this.aiHold.left = !towardLeft;
          this.aiHold.right = towardLeft;
        }
      }
    }

    return packInput(this.aiHold, taps);
  }
}
