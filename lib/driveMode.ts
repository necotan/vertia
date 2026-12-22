import { useSyncExternalStore } from "react";

export const driveModes = ["street", "circuit"] as const;
/** 走行画面の表示だけを切り替える。記録するデータはどのモードでも同じ */
export type DriveMode = (typeof driveModes)[number];

export const defaultDriveMode: DriveMode = "street";
export const DRIVE_MODE_STORAGE_KEY = "vertia.driveMode";
const DRIVE_MODE_CHANGE_EVENT = "vertia:drive-mode-change";

export function isDriveMode(value: unknown): value is DriveMode {
  return typeof value === "string" && (driveModes as readonly string[]).includes(value);
}

export function detectDriveMode(): DriveMode {
  try {
    const stored = window.localStorage.getItem(DRIVE_MODE_STORAGE_KEY);
    if (isDriveMode(stored)) return stored;
  } catch {
  }
  return defaultDriveMode;
}

export function saveDriveMode(mode: DriveMode): void {
  try {
    window.localStorage.setItem(DRIVE_MODE_STORAGE_KEY, mode);
  } catch {
  }
  window.dispatchEvent(new CustomEvent(DRIVE_MODE_CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(DRIVE_MODE_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(DRIVE_MODE_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getServerSnapshot(): DriveMode {
  return defaultDriveMode;
}

export function useDriveMode(): DriveMode {
  return useSyncExternalStore(subscribe, detectDriveMode, getServerSnapshot);
}
