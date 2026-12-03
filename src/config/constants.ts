export const SIM_FPS = 60;
export const FIXED_DT = 1 / SIM_FPS;
export const MAX_FRAME_DT = 0.05;

export const GROUND_Y = 0.08;
export const ARENA_MIN_X = -3.6;
export const ARENA_MAX_X = 3.6;
export const GRAVITY = 13.0;
export const JUMP_HORIZONTAL_SPEED = 2.0;
export const PAINT_SLOW_SPEED = 1.45;
export const BOOST_SPEED = 2.85;

export const PUSHBOX_MIN_DIST = 0.82;
export const PUSHBOX_MAX_DY = 0.9;
export const CORNER_THRESHOLD = 0.12;

export const SP1_COST = 34;
export const SP1_CD_FRAMES = 5 * SIM_FPS;
export const SP2_COST = 50;
export const SP2_CD_FRAMES = Math.round(6.5 * SIM_FPS);
export const ULT_COST = 100;

export const THROW_DUMBBELL_CD_FRAMES = 4 * SIM_FPS;
export const THROW_LAPTOP_CD_FRAMES = Math.round(4.5 * SIM_FPS);
export const TAG_CD_FRAMES = Math.round(4.5 * SIM_FPS);
export const TAG_INVULN_FRAMES = 27;
export const TAG_PARTNER_REGEN_PER_FRAME = 22 / SIM_FPS;

export const PARRY_FLASH_FRAMES = 18;
export const PARRY_STUN_FRAMES = 28;
export const PARRY_METER_GAIN = 14;
export const BUFFER_WINDOW_FRAMES = 11;
export const THROW_TECH_WINDOW_FRAMES = 8;

export const MAX_GUARD_GAUGE = 100;
export const GUARD_REGEN_PER_FRAME = 0.14;
export const GUARD_CRUSH_FRAMES = 46;

export const DASH_FWD_FRAMES = 14;
export const DASH_BWD_FRAMES = 16;
export const DASH_BWD_INVULN_FRAMES = 10;
export const DOUBLE_TAP_WINDOW_FRAMES = 14;
export const BACK_ROLL_FRAMES = 20;

export const ASAB_HEAL_FRAMES = 33;
export const ASAB_HEAL_TRIGGER_FRAME = 15;
export const ASAB_HEAL_RATIO = 0.25;

export const RAGE_DURATION_FRAMES = Math.round(7.5 * SIM_FPS);
export const CRITICAL_RAGE_RATIO = 0.35;
export const RAGE_DMG_MULT = 1.25;
export const COUNTER_DMG_MULT = 1.15;

export const ULT_RANGE_X = 3.2;
export const ULT_RANGE_Y = 1.35;
export const ULT_BLOCK_CHIP_MULT = 0.3;
export const NORMAL_BLOCK_CHIP_MULT = 0.2;

export const ROUND_DURATION_SEC = 99;
export const ROUND_TIMER_FRAMES = ROUND_DURATION_SEC * SIM_FPS;
export const INTRO_FRAMES = 69;
export const ROUND_OVER_FRAMES = 138;
export const ROUNDS_TO_WIN = 2;

export const CLASH_DURATION_SEC = 2.0;
export const CLASH_MASH_DELTA = 1.35;
export const CLASH_MAX_BALANCE = 10;

export const MIN_COMBO_SCALING = 0.25;
export const COMBO_SCALING_STEP = 0.1;

export const DEFAULT_TINT = 0xffffff;
export const MIRROR_P2_TINT = 0x99ddff;

export const ARCADE_LADDER_LENGTH = 4;

export function resolveAssetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${cleanPath}`;
}
