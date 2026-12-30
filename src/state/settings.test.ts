import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, SETTINGS_KEY, saveSettings, useSettings } from './settings';
import { effectiveTheme } from './theme';

describe('settings persistence', () => {
  it('round-trips through storage', () => {
    saveSettings(localStorage, { lang: 'de', theme: 'dark' });
    expect(loadSettings(localStorage)).toEqual({ lang: 'de', theme: 'dark' });
  });

  it('uses defaults when nothing is stored', () => {
    expect(loadSettings(localStorage)).toEqual(defaultSettings);
    expect(loadSettings(undefined)).toEqual(defaultSettings);
  });

  it('survives corrupt or partly invalid data', () => {
    localStorage.setItem(SETTINGS_KEY, '{not json');
    expect(loadSettings(localStorage)).toEqual(defaultSettings);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lang: 'fr', theme: 'dark' }));
    expect(loadSettings(localStorage)).toEqual({ lang: 'browser', theme: 'dark' });
  });

  it('survives a storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(loadSettings(broken)).toEqual(defaultSettings);
    expect(() => saveSettings(broken, defaultSettings)).not.toThrow();
  });

  it('store setters persist', () => {
    useSettings.getState().setLang('de');
    useSettings.getState().setTheme('light');
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toEqual({
      lang: 'de',
      theme: 'light',
    });
  });
});

describe('effectiveTheme', () => {
  it('follows the system only for "system"', () => {
    expect(effectiveTheme('system', true)).toBe('dark');
    expect(effectiveTheme('system', false)).toBe('light');
    expect(effectiveTheme('light', true)).toBe('light');
    expect(effectiveTheme('dark', false)).toBe('dark');
  });
});
