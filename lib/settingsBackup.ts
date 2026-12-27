import { driveModeSetting } from "@/lib/driveMode";
import { EXPLORED_MAP_VIEW_STORAGE_KEY } from "@/lib/exploredMapView";
import { isAppLocale, LOCALE_STORAGE_KEY, saveLocale } from "@/lib/i18n/config";
import { mapStyleSetting } from "@/lib/mapStyles";
import { routeSpeedColorsSetting, speedPaletteSetting, speedScaleSetting } from "@/lib/routeColorMode";
import { SHARE_CARD_STORAGE_KEY } from "@/lib/shareCard/options";
import { isThemeId, THEME_STORAGE_KEY, type ThemeId } from "@/lib/theme";
import { distanceUnitSetting } from "@/lib/units";

// 設定を localStorage に増やしたら、STORED_SETTINGS か RAW_SETTING_KEYS にも加える (docs/data-model.md §5)
const STORED_SETTINGS = [
  distanceUnitSetting,
  driveModeSetting,
  mapStyleSetting,
  routeSpeedColorsSetting,
  speedPaletteSetting,
  speedScaleSetting,
];

// 画面を開くたびに読み直し、壊れた値は読むときに既定値へ戻すため、文字列のまま書き戻す
const RAW_SETTING_KEYS = [EXPLORED_MAP_VIEW_STORAGE_KEY, SHARE_CARD_STORAGE_KEY];

const SETTING_KEYS = [
  LOCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  ...STORED_SETTINGS.map((setting) => setting.key),
  ...RAW_SETTING_KEYS,
];

/** localStorage のキーと、保存されていた文字列そのまま */
export type BackupSettings = Partial<Record<string, string>>;

export function collectSettings(): BackupSettings {
  const settings: BackupSettings = {};
  for (const key of SETTING_KEYS) {
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) settings[key] = value;
    } catch {
    }
  }
  return settings;
}

/** 知らないキーと文字列でない値を捨てる */
export function parseBackupSettings(value: unknown): BackupSettings {
  const settings: BackupSettings = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return settings;
  const record = value as Record<string, unknown>;
  for (const key of SETTING_KEYS) {
    const item = record[key];
    if (typeof item === "string") settings[key] = item;
  }
  return settings;
}

/** 不正な値の項目は飛ばす。テーマは next-themes の state も変える必要があるため setTheme を受け取る */
export function restoreSettings(settings: BackupSettings, setTheme: (theme: ThemeId) => void): void {
  const locale = settings[LOCALE_STORAGE_KEY];
  if (isAppLocale(locale)) saveLocale(locale);
  const theme = settings[THEME_STORAGE_KEY];
  if (isThemeId(theme)) setTheme(theme);
  for (const setting of STORED_SETTINGS) {
    const value = settings[setting.key];
    if (value !== undefined) setting.restore(value);
  }
  for (const key of RAW_SETTING_KEYS) {
    const value = settings[key];
    if (value === undefined) continue;
    try {
      window.localStorage.setItem(key, value);
    } catch {
    }
  }
}
