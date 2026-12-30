import { z } from 'zod';
import { create } from 'zustand';

/** Per-browser preferences (not part of a project). */
export const SETTINGS_KEY = 'mappy:settings';

const settingsSchema = z.object({
  lang: z.enum(['browser', 'en', 'de']).catch('browser'),
  theme: z.enum(['system', 'light', 'dark']).catch('system'),
});

export type Settings = z.infer<typeof settingsSchema>;
export type ThemePref = Settings['theme'];

export const defaultSettings: Settings = { lang: 'browser', theme: 'system' };

/** localStorage can be missing or throw (private mode, blocked site data). */
export function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadSettings(storage: Storage | undefined): Settings {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    return settingsSchema.parse(raw ? JSON.parse(raw) : {});
  } catch {
    return { ...defaultSettings };
  }
}

export function saveSettings(storage: Storage | undefined, settings: Settings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Not fatal: the setting just isn't remembered.
  }
}

type SettingsStore = Settings & {
  setLang: (lang: Settings['lang']) => void;
  setTheme: (theme: ThemePref) => void;
};

export const useSettings = create<SettingsStore>()((set, get) => {
  const persist = () => saveSettings(safeStorage(), { lang: get().lang, theme: get().theme });
  return {
    ...loadSettings(safeStorage()),
    setLang: (lang) => {
      set({ lang });
      persist();
    },
    setTheme: (theme) => {
      set({ theme });
      persist();
    },
  };
});
