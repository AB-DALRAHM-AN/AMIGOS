import { z } from 'zod';

export const CharacterIdSchema = z.enum(['abdelrahman', 'ali', 'salah', 'tamer']);
export const RulesetIdSchema = z.enum(['classic', 'turbo-anime', 'party-chaos']);
export const PaletteIdSchema = z.enum(['default', 'gold', 'neon', 'emerald', 'crimson']);

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create_room'),
    playerName: z.string().min(1).max(24),
  }),
  z.object({
    type: z.literal('join_room'),
    roomCode: z.string().min(4).max(16),
    playerName: z.string().min(1).max(24),
  }),
  z.object({
    type: z.literal('quick_match'),
    playerName: z.string().min(1).max(24),
  }),
  z.object({
    type: z.literal('leave_room'),
  }),
  z.object({
    type: z.literal('select_loadout'),
    charId: CharacterIdSchema,
    palette: PaletteIdSchema,
    stageIdx: z.number().int().min(0).max(20).optional(),
    ruleset: RulesetIdSchema.optional(),
  }),
  z.object({
    type: z.literal('ready'),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal('rtc_signal'),
    payload: z.object({
      kind: z.enum(['offer', 'answer', 'ice']),
      data: z.string().max(16384),
    }),
  }),
  z.object({
    type: z.literal('relay_packet'),
    dataB64: z.string().min(1).max(512),
  }),
  z.object({
    type: z.literal('rematch'),
  }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const RoomPlayerSchema = z.object({
  side: z.enum(['p1', 'p2', 'spectator']),
  name: z.string(),
  charId: CharacterIdSchema,
  palette: PaletteIdSchema,
  ready: z.boolean(),
});

export type RoomPlayerInfo = z.infer<typeof RoomPlayerSchema>;

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('error'),
    message: z.string(),
  }),
  z.object({
    type: z.literal('searching'),
  }),
  z.object({
    type: z.literal('room_state'),
    roomCode: z.string(),
    yourSide: z.enum(['p1', 'p2', 'spectator']),
    stageIdx: z.number().int(),
    ruleset: RulesetIdSchema,
    players: z.array(RoomPlayerSchema),
  }),
  z.object({
    type: z.literal('match_start'),
    seed: z.number().int(),
    stageIdx: z.number().int(),
    ruleset: RulesetIdSchema,
    p1Char: CharacterIdSchema,
    p2Char: CharacterIdSchema,
    p1Palette: PaletteIdSchema,
    p2Palette: PaletteIdSchema,
  }),
  z.object({
    type: z.literal('rtc_signal'),
    fromSide: z.enum(['p1', 'p2']),
    payload: z.object({
      kind: z.enum(['offer', 'answer', 'ice']),
      data: z.string(),
    }),
  }),
  z.object({
    type: z.literal('relay_packet'),
    dataB64: z.string(),
  }),
  z.object({
    type: z.literal('peer_left'),
    side: z.enum(['p1', 'p2', 'spectator']),
  }),
]);

export type ServerMessage = z.infer<typeof ServerMessageSchema>;
