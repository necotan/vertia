import { type SpeedPaletteId, speedPaletteIds, type SpeedScaleId, speedScaleIds } from "@/lib/routeSpeed";
import { createStoredSetting, useStoredSetting } from "@/lib/storedSetting";

export const routeSpeedColorsSetting = createStoredSetting("vertia.routeSpeedColors", ["on", "off"], "on");

export function saveRouteSpeedColors(enabled: boolean): void {
  routeSpeedColorsSetting.save(enabled ? "on" : "off");
}

export function useRouteSpeedColors(): boolean {
  return useStoredSetting(routeSpeedColorsSetting) === "on";
}

export const speedPaletteSetting = createStoredSetting("vertia.speedPalette", speedPaletteIds, "blue");
export const saveSpeedPalette = speedPaletteSetting.save;

export function useSpeedPalette(): SpeedPaletteId {
  return useStoredSetting(speedPaletteSetting);
}

export const speedScaleSetting = createStoredSetting("vertia.speedScale", speedScaleIds, "relative");
export const saveSpeedScale = speedScaleSetting.save;

export function useSpeedScale(): SpeedScaleId {
  return useStoredSetting(speedScaleSetting);
}
