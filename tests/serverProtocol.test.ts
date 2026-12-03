import { describe, expect, it } from 'vitest';
import { ClientMessageSchema, ServerMessageSchema } from '../server/protocol';

describe('Online Server Zod Protocol Schemas', () => {
  it('accepts valid client lobby and signaling messages', () => {
    expect(ClientMessageSchema.safeParse({ type: 'create_room', playerName: 'Tamer' }).success).toBe(true);
    expect(
      ClientMessageSchema.safeParse({
        type: 'select_loadout',
        charId: 'salah',
        palette: 'gold',
        stageIdx: 2,
        ruleset: 'classic',
      }).success
    ).toBe(true);
    expect(
      ServerMessageSchema.safeParse({
        type: 'match_start',
        seed: 999,
        stageIdx: 0,
        ruleset: 'classic',
        p1Char: 'tamer',
        p2Char: 'ali',
        p1Palette: 'default',
        p2Palette: 'neon',
      }).success
    ).toBe(true);
  });

  it('rejects oversized or invalid client payloads', () => {
    expect(ClientMessageSchema.safeParse({ type: 'create_room', playerName: '' }).success).toBe(false);
    expect(
      ClientMessageSchema.safeParse({
        type: 'select_loadout',
        charId: 'unknown_char',
        palette: 'gold',
      }).success
    ).toBe(false);
    expect(
      ClientMessageSchema.safeParse({
        type: 'relay_packet',
        dataB64: 'A'.repeat(600),
      }).success
    ).toBe(false);
  });
});
