import { useSyncExternalStore } from "react";

export type StoredSetting<T extends string, F extends T | null = T> = {
  key: string;
  read: () => T | F;
  save: (value: T) => void;
  /** バックアップにあった文字列を保存する。選択肢にない値は無視する */
  restore: (stored: string) => void;
  subscribe: (onChange: () => void) => () => void;
  getServerSnapshot: () => T | F;
};

/**
 * 選択肢から1つを選ぶ設定を localStorage に置く。未保存や不正な値のときは fallback になる。
 * 作った設定は lib/settingsBackup.ts の STORED_SETTINGS にも加える (docs/data-model.md §5)
 */
export function createStoredSetting<T extends string, F extends T | null = T>(
  key: string,
  values: readonly T[],
  fallback: F,
): StoredSetting<T, F> {
  // storage イベントは変更した本人のタブには届かないため、同じタブへは独自のイベントで知らせる
  const changeEvent = `${key}:change`;
  const parse = (stored: string | null) => values.find((value) => value === stored);

  const save = (value: T) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
    }
    window.dispatchEvent(new CustomEvent(changeEvent));
  };

  return {
    key,
    read: () => {
      try {
        return parse(window.localStorage.getItem(key)) ?? fallback;
      } catch {
        return fallback;
      }
    },
    save,
    restore: (stored) => {
      const value = parse(stored);
      if (value !== undefined) save(value);
    },
    subscribe: (onChange) => {
      window.addEventListener(changeEvent, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(changeEvent, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    getServerSnapshot: () => fallback,
  };
}

export function useStoredSetting<T extends string, F extends T | null>(setting: StoredSetting<T, F>): T | F {
  return useSyncExternalStore(setting.subscribe, setting.read, setting.getServerSnapshot);
}
