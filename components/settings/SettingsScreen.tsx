"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { driveModes, saveDriveMode, useDriveMode } from "@/lib/driveMode";
import { locales, saveLocale } from "@/lib/i18n/config";
import { saveSpeedPalette, saveSpeedScale, useSpeedPalette, useSpeedScale } from "@/lib/routeColorMode";
import { SPEED_PALETTES, speedPaletteIds, speedScaleIds } from "@/lib/routeSpeed";
import { themes } from "@/lib/theme";
import { distanceUnits, saveDistanceUnit, useDistanceUnit } from "@/lib/units";
import { BackupSection } from "./BackupSection";

type Option = { value: string; label: string; colors?: readonly string[] };

function SegmentedControl({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option[];
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors ${
                selected
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {option.colors && (
                <span aria-hidden className="flex h-2 w-10 overflow-hidden rounded-full">
                  {option.colors.map((color) => (
                    <span key={color} className="flex-1" style={{ backgroundColor: color }} />
                  ))}
                </span>
              )}
              {option.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SettingsScreen() {
  const t = useTranslations("settings");
  const tLanguage = useTranslations("languageOptions");
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  const distanceUnit = useDistanceUnit();
  const driveMode = useDriveMode();
  const speedPalette = useSpeedPalette();
  const speedScale = useSpeedScale();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-8 px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top)+2.5rem)] sm:px-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>

      <SegmentedControl
        label={t("language")}
        options={locales.map((value) => ({ value, label: tLanguage(value) }))}
        value={locale}
        onChange={(value) => {
          const next = locales.find((l) => l === value);
          if (next) saveLocale(next);
        }}
      />

      <SegmentedControl
        label={t("theme")}
        options={themes.map((value) => ({ value, label: t(`themeOptions.${value}`) }))}
        value={theme}
        onChange={setTheme}
      />

      <SegmentedControl
        label={t("distanceUnit")}
        options={distanceUnits.map((value) => ({ value, label: t(`distanceUnitOptions.${value}`) }))}
        value={distanceUnit}
        onChange={(value) => {
          const next = distanceUnits.find((u) => u === value);
          if (next) saveDistanceUnit(next);
        }}
      />

      <SegmentedControl
        label={t("driveMode")}
        options={driveModes.map((value) => ({ value, label: t(`driveModeOptions.${value}`) }))}
        value={driveMode}
        onChange={(value) => {
          const next = driveModes.find((m) => m === value);
          if (next) saveDriveMode(next);
        }}
      />

      <SegmentedControl
        label={t("speedPalette")}
        options={speedPaletteIds.map((value) => ({
          value,
          label: t(`speedPaletteOptions.${value}`),
          colors: SPEED_PALETTES[value],
        }))}
        value={speedPalette}
        onChange={(value) => {
          const next = speedPaletteIds.find((p) => p === value);
          if (next) saveSpeedPalette(next);
        }}
      />

      <SegmentedControl
        label={t("speedScale")}
        options={speedScaleIds.map((value) => ({ value, label: t(`speedScaleOptions.${value}`) }))}
        value={speedScale}
        onChange={(value) => {
          const next = speedScaleIds.find((s) => s === value);
          if (next) saveSpeedScale(next);
        }}
      />

      <BackupSection />
    </main>
  );
}
