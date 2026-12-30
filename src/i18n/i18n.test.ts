import { describe, expect, it } from 'vitest';
import { de } from './de';
import { en } from './en';
import { detectLanguage, format, resolveLang } from './index';

function keyPaths(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keyPaths(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

function textAt(obj: object, path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
  return typeof value === 'string' ? value : '';
}

describe('translations', () => {
  it('German has exactly the English keys', () => {
    expect(keyPaths(de).sort()).toEqual(keyPaths(en).sort());
  });

  it('German texts are not empty and keep placeholders', () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const path of keyPaths(de)) {
      const text = textAt(de, path);
      expect(text.trim(), path).not.toBe('');
      expect(placeholders(text), path).toEqual(placeholders(textAt(en, path)));
    }
  });
});

describe('detectLanguage', () => {
  it('picks the first supported language', () => {
    expect(detectLanguage(['fr-FR', 'de-AT', 'en'])).toBe('de');
    expect(detectLanguage(['en-GB', 'de'])).toBe('en');
  });

  it('falls back to English', () => {
    expect(detectLanguage(['fr', 'it'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });

  it('respects an explicit choice over the browser', () => {
    expect(resolveLang('en', ['de-DE'])).toBe('en');
    expect(resolveLang('browser', ['de-DE'])).toBe('de');
  });
});

describe('format', () => {
  it('replaces known placeholders and keeps unknown ones', () => {
    expect(format('Version {version} {x}', { version: '1.0' })).toBe('Version 1.0 {x}');
  });
});
