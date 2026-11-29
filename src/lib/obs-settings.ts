import { useSyncExternalStore } from 'react';
import { ObsOutputSettings } from '@/types/cam-studio';

export const DEFAULT_OBS_SETTINGS: ObsOutputSettings = {
  audio: true,
  labels: false,
  fx: true,
  cc: true,
  fit: 'contain',
  standby: 'transparent',
};

const KEY = 'camstudio.obsSettings';
let cache: { raw: string | null; value: ObsOutputSettings } = {
  raw: null,
  value: DEFAULT_OBS_SETTINGS,
};
const listeners = new Set<() => void>();

function readObsSettings(): ObsOutputSettings {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== cache.raw) {
    let value = DEFAULT_OBS_SETTINGS;
    try {
      const parsed = JSON.parse(raw || '{}');
      value = {
        ...DEFAULT_OBS_SETTINGS,
        ...parsed,
        fit: parsed.fit === 'cover' ? 'cover' : 'contain',
        standby:
          parsed.standby === 'black' || parsed.standby === 'slate'
            ? parsed.standby
            : 'transparent',
      };
    } catch {}
    cache = { raw, value };
  }
  return cache.value;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function saveObsSettings(patch: Partial<ObsOutputSettings>) {
  const next = { ...readObsSettings(), ...patch };
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(KEY, raw);
    cache = { raw, value: next };
  } catch {
    cache = { raw: cache.raw, value: next };
  }
  listeners.forEach(l => l());
}

export const useObsSettings = () =>
  useSyncExternalStore(subscribe, readObsSettings, () => DEFAULT_OBS_SETTINGS);
