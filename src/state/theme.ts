import { useEffect, useSyncExternalStore } from 'react';
import { type ThemePref, useSettings } from './settings';

const QUERY = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia?.(QUERY);
  mq?.addEventListener('change', onChange);
  return () => mq?.removeEventListener('change', onChange);
}

function systemPrefersDark(): boolean {
  return window.matchMedia?.(QUERY).matches ?? false;
}

export function effectiveTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
  if (pref === 'system') return systemDark ? 'dark' : 'light';
  return pref;
}

/** The theme actually shown, following the system unless the user picked one. */
export function useEffectiveTheme(): 'light' | 'dark' {
  const pref = useSettings((s) => s.theme);
  const systemDark = useSyncExternalStore(subscribe, systemPrefersDark, () => false);
  return effectiveTheme(pref, systemDark);
}

/** Writes an explicit choice to <html data-theme>; "system" leaves it to the CSS media query. */
export function useApplyTheme(): void {
  const pref = useSettings((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (pref === 'system') delete root.dataset.theme;
    else root.dataset.theme = pref;
  }, [pref]);
}
