import { createStoredSetting, useStoredSetting } from "@/lib/storedSetting";

export const driveModes = ["street", "circuit"] as const;
/** 走行画面の表示だけを切り替える。記録するデータはどのモードでも同じ */
export type DriveMode = (typeof driveModes)[number];

export const defaultDriveMode: DriveMode = "street";
export const driveModeSetting = createStoredSetting("vertia.driveMode", driveModes, defaultDriveMode);
export const saveDriveMode = driveModeSetting.save;

export function useDriveMode(): DriveMode {
  return useStoredSetting(driveModeSetting);
}
