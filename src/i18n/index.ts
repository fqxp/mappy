import { useSettings } from '../state/settings';
import { de } from './de';
import { en, type Messages } from './en';

export type Lang = 'en' | 'de';
export type LangPref = 'browser' | Lang;

export const messages: Record<Lang, Messages> = { en, de };

/** Language names, always shown in their own language. */
export const languageNames: Record<Lang, string> = { en: 'English', de: 'Deutsch' };

/** Picks the first supported language from the browser's preference list. */
export function detectLanguage(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'de' || base === 'en') return base;
  }
  return 'en';
}

export function browserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

export function resolveLang(
  pref: LangPref,
  preferred: readonly string[] = browserLanguages(),
): Lang {
  return pref === 'browser' ? detectLanguage(preferred) : pref;
}

/** Replaces `{name}` placeholders. */
export function format(text: string, params: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

export function useT(): { t: Messages; lang: Lang } {
  const pref = useSettings((s) => s.lang);
  const lang = resolveLang(pref);
  return { t: messages[lang], lang };
}
