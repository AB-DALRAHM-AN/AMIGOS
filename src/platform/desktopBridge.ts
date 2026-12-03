import type { ZodType } from 'zod';

export type WindowMode = 'windowed' | 'borderless' | 'fullscreen';

export interface DesktopRuntimeInfo {
  readonly isDesktop: boolean;
  readonly os: string;
  readonly appVersion: string;
  readonly runtime?: 'electron' | 'tauri' | 'web';
}

interface ElectronDesktopBridge {
  getRuntimeInfo(): Promise<DesktopRuntimeInfo>;
  setWindowMode(mode: WindowMode): Promise<void>;
  saveUserData(key: string, json: string): Promise<void>;
  loadUserData(key: string): Promise<string | null>;
}

interface TauriInternals {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}

interface WindowWithDesktop extends Window {
  __AMIGOS_DESKTOP__?: ElectronDesktopBridge;
  __TAURI_INTERNALS__?: TauriInternals;
}

function getElectron(): ElectronDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as WindowWithDesktop;
  return w.__AMIGOS_DESKTOP__ ?? null;
}

function getTauri(): TauriInternals | null {
  if (typeof window === 'undefined') return null;
  const w = window as WindowWithDesktop;
  return w.__TAURI_INTERNALS__ && typeof w.__TAURI_INTERNALS__.invoke === 'function'
    ? w.__TAURI_INTERNALS__
    : null;
}

export function isDesktopApp(): boolean {
  return getElectron() !== null || getTauri() !== null;
}

export async function getRuntimeInfo(): Promise<DesktopRuntimeInfo> {
  const electron = getElectron();
  if (electron) {
    try {
      return await electron.getRuntimeInfo();
    } catch {
      return { isDesktop: true, os: 'windows', appVersion: '1.0.0', runtime: 'electron' };
    }
  }

  const tauri = getTauri();
  if (tauri) {
    try {
      const info = await tauri.invoke<DesktopRuntimeInfo>('get_runtime_info');
      return { ...info, runtime: 'tauri' };
    } catch {
      return { isDesktop: true, os: 'desktop', appVersion: '1.0.0', runtime: 'tauri' };
    }
  }
  return { isDesktop: false, os: 'web', appVersion: '1.0.0', runtime: 'web' };
}

export async function setWindowMode(mode: WindowMode): Promise<void> {
  const electron = getElectron();
  if (electron) {
    try {
      await electron.setWindowMode(mode);
      return;
    } catch {
      // Fall back silently
    }
  }

  const tauri = getTauri();
  if (tauri) {
    try {
      await tauri.invoke<void>('set_window_mode', { mode });
      return;
    } catch {
      // Fall back silently
    }
  }

  if (typeof document === 'undefined') return;
  try {
    if (mode === 'fullscreen' && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else if (mode !== 'fullscreen' && document.fullscreenElement) {
      await document.exitFullscreen();
    }
  } catch {
    // Browser fullscreen requires user gesture
  }
}

const STORAGE_PREFIX = 'amigos_v2_';

export async function saveJson(key: string, value: unknown): Promise<void> {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '');
  const payload = JSON.stringify(value);

  const electron = getElectron();
  if (electron) {
    try {
      await electron.saveUserData(safeKey, payload);
      return;
    } catch {
      // Fall back to localStorage
    }
  }

  const tauri = getTauri();
  if (tauri) {
    try {
      await tauri.invoke<void>('save_user_data', { key: safeKey, json: payload });
      return;
    } catch {
      // Fall back to localStorage
    }
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(`${STORAGE_PREFIX}${safeKey}`, payload);
  }
}

export async function loadJson<T>(key: string, schema: ZodType<T>, fallback: T): Promise<T> {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '');
  let raw: string | null = null;

  const electron = getElectron();
  if (electron) {
    try {
      raw = await electron.loadUserData(safeKey);
    } catch {
      raw = null;
    }
  }

  const tauri = getTauri();
  if (raw === null && tauri) {
    try {
      raw = await tauri.invoke<string | null>('load_user_data', { key: safeKey });
    } catch {
      raw = null;
    }
  }

  if (raw === null && typeof window !== 'undefined' && window.localStorage) {
    raw = window.localStorage.getItem(`${STORAGE_PREFIX}${safeKey}`);
  }
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const res = schema.safeParse(parsed);
    return res.success ? res.data : fallback;
  } catch {
    return fallback;
  }
}
