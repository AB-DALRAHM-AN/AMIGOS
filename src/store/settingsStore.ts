import { z } from 'zod';
import { createStore } from 'zustand/vanilla';
import {
  DEFAULT_GAMEPAD_CONFIG,
  DEFAULT_PLAYER_GAMEPAD_BINDS,
  type GamepadBindAction,
  type GamepadConfig,
  type PlayerGamepadBinds,
} from '../input/gamepad';
import { isDesktopApp, loadJson, saveJson, setWindowMode, type WindowMode } from '../platform/desktopBridge';
import type { PaletteId, QualityTier, ReplayData, RulesetId } from '../types/game';
import { ReplaySchema } from '../sim/replay';

export interface PlayerKeybinds {
  left: string;
  right: string;
  up: string;
  down: string;
  guard: string;
  light: string;
  heavy: string;
  grab: string;
  dash: string;
  prop1: string;
  prop2: string;
  asab: string;
  rage: string;
  tag: string;
  special1: string;
  special2: string;
  ultimate: string;
}

export interface KeybindsConfig {
  p1: PlayerKeybinds;
  p2: PlayerKeybinds;
}

export interface ProfileStats {
  wins: number;
  losses: number;
  arcadeClears: number;
  bestCombo: number;
  bestArcadeScore: number;
}

export interface SettingsData {
  quality: QualityTier;
  windowMode: WindowMode;
  fpsCap: 60 | 120 | 0;
  masterVol: number;
  sfxVol: number;
  bgmVol: number;
  voiceVol: number;
  ruleset: RulesetId;
  p1Palette: PaletteId;
  p2Palette: PaletteId;
  playerName: string;
  onlineServerUrl: string;
  inputDelayFrames: number;
  keybinds: KeybindsConfig;
  gamepad: GamepadConfig;
  stats: ProfileStats;
}

const PlayerGamepadBindsSchema = z.object({
  guard: z.number().int().min(-1).max(31),
  light: z.number().int().min(-1).max(31),
  heavy: z.number().int().min(-1).max(31),
  grab: z.number().int().min(-1).max(31),
  dash: z.number().int().min(-1).max(31),
  prop1: z.number().int().min(-1).max(31),
  prop2: z.number().int().min(-1).max(31),
  asab: z.number().int().min(-1).max(31),
  rage: z.number().int().min(-1).max(31),
  tag: z.number().int().min(-1).max(31),
  special1: z.number().int().min(-1).max(31),
  special2: z.number().int().min(-1).max(31),
  ultimate: z.number().int().min(-1).max(31),
  pause: z.number().int().min(-1).max(31),
});

const GamepadConfigSchema = z.object({
  swapSlots: z.boolean(),
  deadzone: z.number().min(0.15).max(0.75),
  p1: PlayerGamepadBindsSchema,
  p2: PlayerGamepadBindsSchema,
});

const PlayerKeybindsSchema = z.object({
  left: z.string(),
  right: z.string(),
  up: z.string(),
  down: z.string(),
  guard: z.string(),
  light: z.string(),
  heavy: z.string(),
  grab: z.string(),
  dash: z.string(),
  prop1: z.string(),
  prop2: z.string(),
  asab: z.string(),
  rage: z.string(),
  tag: z.string(),
  special1: z.string(),
  special2: z.string(),
  ultimate: z.string(),
});

const SettingsSchema = z.object({
  quality: z.enum(['low', 'medium', 'high', 'ultra']),
  windowMode: z.enum(['windowed', 'borderless', 'fullscreen']),
  fpsCap: z.union([z.literal(60), z.literal(120), z.literal(0)]),
  masterVol: z.number().min(0).max(1),
  sfxVol: z.number().min(0).max(1),
  bgmVol: z.number().min(0).max(1),
  voiceVol: z.number().min(0).max(1),
  ruleset: z.enum(['classic', 'turbo-anime', 'party-chaos']),
  p1Palette: z.enum(['default', 'gold', 'neon', 'emerald', 'crimson']),
  p2Palette: z.enum(['default', 'gold', 'neon', 'emerald', 'crimson']),
  playerName: z.string().min(1).max(20),
  onlineServerUrl: z.string().min(1).max(200),
  inputDelayFrames: z.number().int().min(0).max(4),
  keybinds: z.object({
    p1: PlayerKeybindsSchema,
    p2: PlayerKeybindsSchema,
  }),
  gamepad: GamepadConfigSchema.default(() => ({
    swapSlots: DEFAULT_GAMEPAD_CONFIG.swapSlots,
    deadzone: DEFAULT_GAMEPAD_CONFIG.deadzone,
    p1: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
    p2: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
  })),
  stats: z.object({
    wins: z.number().int().nonnegative(),
    losses: z.number().int().nonnegative(),
    arcadeClears: z.number().int().nonnegative(),
    bestCombo: z.number().int().nonnegative(),
    bestArcadeScore: z.number().int().nonnegative(),
  }),
});

const ReplaysListSchema = z.array(ReplaySchema).max(20);

export const DEFAULT_KEYBINDS: KeybindsConfig = {
  p1: {
    left: 'a',
    right: 'd',
    up: 'w',
    down: 's',
    guard: 'f',
    light: 'j',
    heavy: 'k',
    grab: 'g',
    dash: 'l',
    prop1: 'e',
    prop2: 'q',
    asab: 'h',
    rage: 'r',
    tag: 't',
    special1: 'u',
    special2: 'i',
    ultimate: 'o',
  },
  p2: {
    left: 'arrowleft',
    right: 'arrowright',
    up: 'arrowup',
    down: 'arrowdown',
    guard: '3',
    light: '1',
    heavy: '2',
    grab: 'enter',
    dash: 'shift',
    prop1: '7',
    prop2: '8',
    asab: '9',
    rage: '0',
    tag: '-',
    special1: '4',
    special2: '5',
    ultimate: '6',
  },
};

export function createDefaultSettings(): SettingsData {
  return {
    quality: isDesktopApp() ? 'ultra' : 'medium',
    windowMode: 'windowed',
    fpsCap: 0,
    masterVol: 0.85,
    sfxVol: 0.9,
    bgmVol: 0.55,
    voiceVol: 0.85,
    ruleset: 'classic',
    p1Palette: 'default',
    p2Palette: 'default',
    playerName: 'AmigoPlayer',
    onlineServerUrl: 'ws://127.0.0.1:8787',
    inputDelayFrames: 2,
    keybinds: {
      p1: { ...DEFAULT_KEYBINDS.p1 },
      p2: { ...DEFAULT_KEYBINDS.p2 },
    },
    gamepad: {
      swapSlots: DEFAULT_GAMEPAD_CONFIG.swapSlots,
      deadzone: DEFAULT_GAMEPAD_CONFIG.deadzone,
      p1: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
      p2: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
    },
    stats: {
      wins: 0,
      losses: 0,
      arcadeClears: 0,
      bestCombo: 0,
      bestArcadeScore: 0,
    },
  };
}

export interface SettingsStoreState extends SettingsData {
  replays: ReplayData[];
  loaded: boolean;
  hydrate(): Promise<void>;
  updateSettings(patch: Partial<SettingsData>): void;
  setKeybind(side: 'p1' | 'p2', action: keyof PlayerKeybinds, key: string): void;
  resetKeybinds(): void;
  setGamepadBind(side: 'p1' | 'p2', action: GamepadBindAction, buttonIdx: number): void;
  setGamepadOptions(patch: Partial<Pick<GamepadConfig, 'swapSlots' | 'deadzone'>>): void;
  resetGamepadBinds(): void;
  recordMatchResult(won: boolean, maxCombo: number, arcadeCleared: boolean, arcadeScore: number): void;
  addReplay(replay: ReplayData): void;
  deleteReplay(index: number): void;
}

export const settingsStore = createStore<SettingsStoreState>((set, get) => ({
  ...createDefaultSettings(),
  replays: [],
  loaded: false,

  async hydrate(): Promise<void> {
    const def = createDefaultSettings();
    const loadedSettings = await loadJson('settings', SettingsSchema, def);
    const loadedReplays = await loadJson('replays', ReplaysListSchema, []);
    set({ ...loadedSettings, replays: loadedReplays, loaded: true });
    if (loadedSettings.windowMode !== 'windowed') {
      void setWindowMode(loadedSettings.windowMode);
    }
  },

  updateSettings(patch: Partial<SettingsData>): void {
    set((prev) => {
      const next: SettingsData = {
        quality: patch.quality ?? prev.quality,
        windowMode: patch.windowMode ?? prev.windowMode,
        fpsCap: patch.fpsCap ?? prev.fpsCap,
        masterVol: patch.masterVol ?? prev.masterVol,
        sfxVol: patch.sfxVol ?? prev.sfxVol,
        bgmVol: patch.bgmVol ?? prev.bgmVol,
        voiceVol: patch.voiceVol ?? prev.voiceVol,
        ruleset: patch.ruleset ?? prev.ruleset,
        p1Palette: patch.p1Palette ?? prev.p1Palette,
        p2Palette: patch.p2Palette ?? prev.p2Palette,
        playerName: patch.playerName ?? prev.playerName,
        onlineServerUrl: patch.onlineServerUrl ?? prev.onlineServerUrl,
        inputDelayFrames: patch.inputDelayFrames ?? prev.inputDelayFrames,
        keybinds: patch.keybinds ?? prev.keybinds,
        gamepad: patch.gamepad ?? prev.gamepad,
        stats: patch.stats ?? prev.stats,
      };
      void saveJson('settings', next);
      if (patch.windowMode !== undefined) {
        void setWindowMode(patch.windowMode);
      }
      return next;
    });
  },

  setKeybind(side: 'p1' | 'p2', action: keyof PlayerKeybinds, key: string): void {
    const clean = key.toLowerCase();
    const prev = get();
    const updated: KeybindsConfig = {
      p1: { ...prev.keybinds.p1 },
      p2: { ...prev.keybinds.p2 },
    };
    updated[side][action] = clean;
    prev.updateSettings({ keybinds: updated });
  },

  resetKeybinds(): void {
    get().updateSettings({
      keybinds: {
        p1: { ...DEFAULT_KEYBINDS.p1 },
        p2: { ...DEFAULT_KEYBINDS.p2 },
      },
    });
  },

  setGamepadBind(side: 'p1' | 'p2', action: GamepadBindAction, buttonIdx: number): void {
    const prev = get();
    const updated: GamepadConfig = {
      swapSlots: prev.gamepad.swapSlots,
      deadzone: prev.gamepad.deadzone,
      p1: { ...prev.gamepad.p1 },
      p2: { ...prev.gamepad.p2 },
    };
    const nextSide: PlayerGamepadBinds = { ...updated[side], [action]: buttonIdx };
    if (side === 'p1') {
      prev.updateSettings({ gamepad: { ...updated, p1: nextSide } });
    } else {
      prev.updateSettings({ gamepad: { ...updated, p2: nextSide } });
    }
  },

  setGamepadOptions(patch: Partial<Pick<GamepadConfig, 'swapSlots' | 'deadzone'>>): void {
    const prev = get();
    prev.updateSettings({
      gamepad: {
        ...prev.gamepad,
        swapSlots: patch.swapSlots ?? prev.gamepad.swapSlots,
        deadzone: patch.deadzone ?? prev.gamepad.deadzone,
      },
    });
  },

  resetGamepadBinds(): void {
    const prev = get();
    prev.updateSettings({
      gamepad: {
        swapSlots: prev.gamepad.swapSlots,
        deadzone: DEFAULT_GAMEPAD_CONFIG.deadzone,
        p1: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
        p2: { ...DEFAULT_PLAYER_GAMEPAD_BINDS },
      },
    });
  },

  recordMatchResult(won: boolean, maxCombo: number, arcadeCleared: boolean, arcadeScore: number): void {
    const prev = get().stats;
    get().updateSettings({
      stats: {
        wins: prev.wins + (won ? 1 : 0),
        losses: prev.losses + (won ? 0 : 1),
        arcadeClears: prev.arcadeClears + (arcadeCleared ? 1 : 0),
        bestCombo: Math.max(prev.bestCombo, maxCombo),
        bestArcadeScore: Math.max(prev.bestArcadeScore, arcadeScore),
      },
    });
  },

  addReplay(replay: ReplayData): void {
    set((prev) => {
      const next = [replay, ...prev.replays].slice(0, 15);
      void saveJson('replays', next);
      return { replays: next };
    });
  },

  deleteReplay(index: number): void {
    set((prev) => {
      const next = prev.replays.filter((_, i) => i !== index);
      void saveJson('replays', next);
      return { replays: next };
    });
  },
}));
