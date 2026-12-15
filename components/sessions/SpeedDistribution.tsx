"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { GpsPoint } from "@/lib/db/schema";
import { useSpeedPalette } from "@/lib/routeColorMode";
import { SPEED_PALETTES } from "@/lib/routeSpeed";
import { computeSpeedDistribution } from "@/lib/speedDistribution";
import { speedUnitOf, useDistanceUnit } from "@/lib/units";

// 地図の凡例の目盛りと同じ位置の色を使い、4色の差をできるだけ大きくする
const BAND_COLOR_INDEXES = [0, 3, 6, 9] as const;
// 上の行の左から右、下の行の左から右と読んだときに遅い順になるよう、列には区間を1つおきに入れる
const LEGEND_COLUMNS = [
  [0, 2],
  [1, 3],
] as const;

export function SpeedDistribution({ points }: { points: GpsPoint[] }) {
  const t = useTranslations("sessions.detail.speedDistribution");
  const tUnits = useTranslations("units");
  const unit = useDistanceUnit();
  const palette = SPEED_PALETTES[useSpeedPalette()];
  const distribution = useMemo(() => computeSpeedDistribution(points, unit), [points, unit]);
  if (!distribution) return null;

  const { thresholds, percentages } = distribution;
  const speedUnit = tUnits(speedUnitOf[unit]);
  const lastIndex = percentages.length - 1;
  const bands = percentages.map((percentage, index) => ({
    percentage,
    color: palette[BAND_COLOR_INDEXES[index]],
    label:
      index === 0
        ? t("below", { max: thresholds[0], unit: speedUnit })
        : index === lastIndex
          ? t("above", { min: thresholds[index - 1], unit: speedUnit })
          : t("between", { min: thresholds[index - 1], max: thresholds[index], unit: speedUnit }),
  }));

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-muted-foreground">{t("title")}</h2>
      <div className="flex flex-col gap-4 rounded-2xl bg-card p-4">
        <div className="flex gap-1" aria-hidden>
          {bands.map(
            ({ percentage, color }) =>
              percentage > 0 && (
                <span
                  key={color}
                  className="h-1.5 min-w-1.5 basis-0 rounded-full"
                  style={{ flexGrow: percentage, backgroundColor: color }}
                />
              ),
          )}
        </div>
        <div className="grid grid-cols-2">
          {LEGEND_COLUMNS.map((column, columnIndex) => (
            <ul
              key={columnIndex}
              className={`flex min-w-0 flex-col gap-2 ${columnIndex === 0 ? "pr-3" : "pl-3"}`}
            >
              {column.map((bandIndex) => {
                const band = bands[bandIndex];
                return (
                  <li key={bandIndex} className="flex items-center gap-2 text-sm">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: band.color }} />
                    <span className="min-w-0 flex-1 truncate tabular-nums">{band.label}</span>
                    <span className="font-mono font-semibold">{t("percent", { value: band.percentage })}</span>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
