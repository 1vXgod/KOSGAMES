import type { Language } from '@kosgames/shared';

const locales: Record<Language, string> = { en: 'en-GB', sq: 'sq-AL' };

export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(locales[language]).format(value);
}

export function formatDate(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(locales[language], { dateStyle: 'long' }).format(new Date(iso));
}
