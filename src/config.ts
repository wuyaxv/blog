import { parse } from "yaml";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface SiteConfig {
  title: string;
  description: string;
  favicon: string;
  og_image: string;
}

export interface ThemeConfig {
  default: "light" | "dark";
}

export interface SeoConfig {
  robots: string;
  twitter_card: string;
}

export interface FontsConfig {
  google: string;
  lxgw_cdn: string;
  katex_cdn: string;
  font_awesome_cdn: string;
}

export interface I18nConfig {
  default_lang: string;
  cookie_name: string;
  cookie_max_age_seconds: number;
  translations: Record<string, Record<string, string>>;
}

export interface NavLink {
  i18n_key: string;
  href: string;
}

export interface NavConfig {
  links: NavLink[];
}

export interface AboutConfig {
  bio_zh: string[];
  bio_en: string[];
}

export interface Contact {
  platform: string;
  url: string;
  label: string;
  icon: string;
  custom_svg: string;
}

export interface FooterConfig {
  copyright_holder: string;
  blog_url: string;
  extra?: string;
}

export interface TrackingConfig {
  enabled: boolean;
}

export interface ShareConfig {
  /** Origin used ONLY for the Vercel host restriction; share links stay relative. */
  url: string;
  /** Content path prefixes the share domain may serve (everything else 404s). */
  paths: string[];
}

export interface AppConfig {
  site: SiteConfig;
  theme: ThemeConfig;
  seo: SeoConfig;
  fonts: FontsConfig;
  i18n: I18nConfig;
  nav: NavConfig;
  about: AboutConfig;
  contacts: Contact[];
  footer: FooterConfig;
  tracking: TrackingConfig;
  share?: Partial<ShareConfig>;
}

function loadConfig(): AppConfig {
  const yamlPath = resolve(process.cwd(), "config.yaml");
  const raw = readFileSync(yamlPath, "utf-8");
  return parse(raw) as AppConfig;
}

export const config = loadConfig();

export const site = config.site;
export const theme = config.theme;
export const seo = config.seo;
export const fonts = config.fonts;
export const i18n = config.i18n;
export const nav = config.nav;
export const about = config.about;
export const contacts = config.contacts;
export const footer = config.footer;
export const tracking = config.tracking;

export const share: ShareConfig = {
  url: (config.share?.url ?? "").trim().replace(/\/+$/, ""),
  paths:
    config.share?.paths && config.share.paths.length > 0
      ? config.share.paths
      : ["/share/", "/*/share/"],
};

export function i18nMap(): Record<string, Record<string, string>> {
  return config.i18n.translations;
}

export function defaultLang(): string {
  return config.i18n.default_lang;
}
