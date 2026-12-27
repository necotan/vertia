import { createStoredSetting, useStoredSetting } from "@/lib/storedSetting";

export const distanceUnits = ["km", "mi"] as const;
export type DistanceUnit = (typeof distanceUnits)[number];

export const speedUnitOf = { km: "kmh", mi: "mph" } as const satisfies Record<DistanceUnit, string>;
export const temperatureUnitOf = { km: "celsius", mi: "fahrenheit" } as const satisfies Record<DistanceUnit, string>;
export const windSpeedUnitOf = { km: "mps", mi: "mph" } as const satisfies Record<DistanceUnit, string>;

export const defaultDistanceUnit: DistanceUnit = "km";
export const distanceUnitSetting = createStoredSetting("vertia.distanceUnit", distanceUnits, defaultDistanceUnit);
export const saveDistanceUnit = distanceUnitSetting.save;

const METERS_PER_UNIT: Record<DistanceUnit, number> = { km: 1000, mi: 1609.344 };

export function metersToUnit(meters: number, unit: DistanceUnit): number {
  return meters / METERS_PER_UNIT[unit];
}

export function mpsToUnit(mps: number, unit: DistanceUnit): number {
  return (mps * 3600) / METERS_PER_UNIT[unit];
}

export function celsiusToUnit(celsius: number, unit: DistanceUnit): number {
  return unit === "mi" ? celsius * 1.8 + 32 : celsius;
}

/** 風速は距離の単位が km のとき m/s のまま、mi のとき mph に換算する */
export function windSpeedToUnit(mps: number, unit: DistanceUnit): number {
  return unit === "mi" ? mpsToUnit(mps, unit) : mps;
}

export function useDistanceUnit(): DistanceUnit {
  return useStoredSetting(distanceUnitSetting);
}
