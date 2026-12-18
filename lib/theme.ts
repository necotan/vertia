export const themes = ["system", "light", "dark"] as const;
export type ThemeId = (typeof themes)[number];

// next-themes の既定の保存キー (AppProviders で storageKey を指定していないため)
export const THEME_STORAGE_KEY = "theme";

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (themes as readonly string[]).includes(value);
}
