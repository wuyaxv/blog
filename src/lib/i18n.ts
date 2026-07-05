import { config } from "../config";

type TranslationKeys =
  | "blog" | "about" | "toc" | "contact" | "email"
  | "colophon" | "backToBlog" | "allRightsReserved"
  | "pageNotFound" | "backHome";

type Translation = Record<TranslationKeys, string>;

const zh = config.i18n.translations.zh as Translation;
const en = config.i18n.translations.en as Translation;

export function t(key: TranslationKeys, lang: string): string {
  return lang === "zh" ? zh[key] : en[key];
}

export function detectLang(cookieLang: string | null): string {
  if (cookieLang === "zh" || cookieLang === "en") return cookieLang;
  return config.i18n.default_lang;
}

export { zh, en };
export type { Translation, TranslationKeys };
