import { DRIVE_MODE_STORAGE_KEY, isDriveMode, saveDriveMode } from "@/lib/driveMode";
import { EXPLORED_MAP_VIEW_STORAGE_KEY } from "@/lib/exploredMapView";
import { isAppLocale, LOCALE_STORAGE_KEY, saveLocale } from "@/lib/i18n/config";
import { isMapStyleId, MAP_STYLE_STORAGE_KEY, saveMapStyle } from "@/lib/mapStyles";
import {
  isSpeedPaletteId,
  isSpeedScaleId,
  ROUTE_SPEED_COLORS_STORAGE_KEY,
  saveRouteSpeedColors,
  saveSpeedPalette,
  saveSpeedScale,
  SPEED_PALETTE_STORAGE_KEY,
  SPEED_SCALE_STORAGE_KEY,
} from "@/lib/routeColorMode";
import { SHARE_CARD_STORAGE_KEY } from "@/lib/shareCard/options";
import { isThemeId, THEME_STORAGE_KEY, type ThemeId } from "@/lib/theme";
import { DISTANCE_UNIT_STORAGE_KEY, isDistanceUnit, saveDistanceUnit } from "@/lib/units";

// 設定を localStorage に増やしたら、ここにも加える (docs/data-model.md §4)
const SETTING_KEYS = [
  LOCALE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  DISTANCE_UNIT_STORAGE_KEY,
  DRIVE_MODE_STORAGE_KEY,
  MAP_STYLE_STORAGE_KEY,
  EXPLORED_MAP_VIEW_STORAGE_KEY,
  ROUTE_SPEED_COLORS_STORAGE_KEY,
  SPEED_PALETTE_STORAGE_KEY,
  SPEED_SCALE_STORAGE_KEY,
  SHARE_CARD_STORAGE_KEY,
] as const;

/** localStorage のキーと、保存されていた文字列そのまま */
export type BackupSettings = Partial<Record<(typeof SETTING_KEYS)[number], string>>;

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
  const distanceUnit = settings[DISTANCE_UNIT_STORAGE_KEY];
  if (isDistanceUnit(distanceUnit)) saveDistanceUnit(distanceUnit);
  const driveMode = settings[DRIVE_MODE_STORAGE_KEY];
  if (isDriveMode(driveMode)) saveDriveMode(driveMode);
  const mapStyle = settings[MAP_STYLE_STORAGE_KEY];
  if (isMapStyleId(mapStyle)) saveMapStyle(mapStyle);
  const routeSpeedColors = settings[ROUTE_SPEED_COLORS_STORAGE_KEY];
  if (routeSpeedColors === "on" || routeSpeedColors === "off") saveRouteSpeedColors(routeSpeedColors === "on");
  const speedPalette = settings[SPEED_PALETTE_STORAGE_KEY];
  if (isSpeedPaletteId(speedPalette)) saveSpeedPalette(speedPalette);
  const speedScale = settings[SPEED_SCALE_STORAGE_KEY];
  if (isSpeedScaleId(speedScale)) saveSpeedScale(speedScale);

  // この2つは画面を開くたびに読み直し、壊れた値は読むときに既定値へ戻すため、文字列のまま書き戻す
  for (const key of [EXPLORED_MAP_VIEW_STORAGE_KEY, SHARE_CARD_STORAGE_KEY] as const) {
    const value = settings[key];
    if (value === undefined) continue;
    try {
      window.localStorage.setItem(key, value);
    } catch {
    }
  }
}
