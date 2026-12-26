import { useAtomValue } from 'jotai';
import { appStateAtom } from '@src/state/store';
import type { LocalePreference, ResolvedLocale } from '@src/types/sink';
import { getBrowserLanguage } from '@src/util/browser';
import { en, type TranslationDict, type TranslationKey } from './locales/en';
import { zhCN } from './locales/zh-CN';

const DICTS: Record<ResolvedLocale, TranslationDict> = {
  en,
  'zh-CN': zhCN,
};

export function resolveLocale(pref: LocalePreference = 'auto'): ResolvedLocale {
  if (pref === 'en' || pref === 'zh-CN') return pref;
  const lang = (getBrowserLanguage() || 'en').toLowerCase();
  if (lang.startsWith('zh')) return 'zh-CN';
  return 'en';
}

export function translate(
  locale: ResolvedLocale,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const dict = DICTS[locale] || en;
  let text = dict[key] ?? en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

export function useI18n() {
  const state = useAtomValue(appStateAtom);
  const locale = resolveLocale(state.preferences.locale);
  const t = (key: TranslationKey, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
  return { locale, localePref: state.preferences.locale, t };
}

export type { TranslationKey, TranslationDict };
export { en, zhCN };
