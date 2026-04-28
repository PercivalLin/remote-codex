import type { Config, Language } from "./types";

export function languageOf(config: Pick<Config, "language">): Language {
  return config.language === "en" ? "en" : "zh";
}

export function isZh(config: Pick<Config, "language">): boolean {
  return languageOf(config) === "zh";
}

export function text(config: Pick<Config, "language">, zh: string, en: string): string {
  return isZh(config) ? zh : en;
}
