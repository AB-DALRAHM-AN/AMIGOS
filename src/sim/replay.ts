import { z } from 'zod';
import type { CharacterId, PartyModifiers, PlayerSide, ReplayData, RulesetId } from '../types/game';

const CharacterIdSchema = z.enum(['abdelrahman', 'ali', 'salah', 'tamer']);
const RulesetSchema = z.enum(['classic', 'turbo-anime', 'party-chaos']);
const PartyModsSchema = z.object({
  bighead: z.boolean(),
  sudden: z.boolean(),
  turbo: z.boolean(),
});

export const ReplaySchema = z.object({
  version: z.literal(1),
  createdAt: z.string(),
  seed: z.number().int(),
  p1Char: CharacterIdSchema,
  p2Char: CharacterIdSchema,
  stageIdx: z.number().int().min(0).max(20),
  ruleset: RulesetSchema,
  partyMods: PartyModsSchema,
  winnerSide: z.enum(['p1', 'p2', 'draw']),
  frames: z.array(z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()])).max(60 * 60 * 15),
});

export function parseReplayJson(raw: string): ReplayData | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const res = ReplaySchema.safeParse(parsed);
    return res.success ? res.data : null;
  } catch {
    return null;
  }
}

export class ReplayRecorder {
  private frames: [number, number][] = [];
  private active = false;
  private seed = 1;
  private p1Char: CharacterId = 'tamer';
  private p2Char: CharacterId = 'abdelrahman';
  private stageIdx = 0;
  private ruleset: RulesetId = 'classic';
  private partyMods: PartyModifiers = { bighead: false, sudden: false, turbo: false };

  start(
    seed: number,
    p1Char: CharacterId,
    p2Char: CharacterId,
    stageIdx: number,
    ruleset: RulesetId,
    partyMods: PartyModifiers
  ): void {
    this.frames = [];
    this.active = true;
    this.seed = seed;
    this.p1Char = p1Char;
    this.p2Char = p2Char;
    this.stageIdx = stageIdx;
    this.ruleset = ruleset;
    this.partyMods = { ...partyMods };
  }

  recordFrame(p1Mask: number, p2Mask: number): void {
    if (!this.active) return;
    if (this.frames.length >= 60 * 60 * 15) return;
    this.frames.push([p1Mask >>> 0, p2Mask >>> 0]);
  }

  finish(winnerSide: PlayerSide | 'draw'): ReplayData | null {
    if (!this.active || this.frames.length === 0) return null;
    this.active = false;
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      seed: this.seed,
      p1Char: this.p1Char,
      p2Char: this.p2Char,
      stageIdx: this.stageIdx,
      ruleset: this.ruleset,
      partyMods: { ...this.partyMods },
      winnerSide,
      frames: this.frames,
    };
  }

  cancel(): void {
    this.active = false;
    this.frames = [];
  }
}

export class ReplayPlayer {
  private cursor = 0;
  speed = 1;
  paused = false;

  constructor(readonly data: ReplayData) {}

  reset(): void {
    this.cursor = 0;
    this.paused = false;
  }

  isFinished(): boolean {
    return this.cursor >= this.data.frames.length;
  }

  getProgress(): { readonly frame: number; readonly total: number } {
    return { frame: this.cursor, total: this.data.frames.length };
  }

  nextFrame(): readonly [number, number] | null {
    if (this.cursor >= this.data.frames.length) return null;
    const entry = this.data.frames[this.cursor];
    this.cursor++;
    return entry;
  }
}
