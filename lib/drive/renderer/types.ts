import type { GForce } from "../gForce";
import type { DirectionalG } from "../gPeaks";
import type { GTrailPoint } from "../gTrail";

/** DriveController が保持し、描画ループが毎フレーム参照する */
export interface DriveFrame {
  speedMps: number | null;
  gpsAccuracyM: number | null;
  /** 端末が向いている方位（北を0とした時計回りの度）。コンパスがなければ GPS の進行方向。一度も取れていなければ null */
  headingDeg: number | null;
  /** GPS の進行方向を使っていて、停車中や GPS 途絶で headingDeg が最後に取れた値のままになっている */
  headingHeld: boolean;
  g: GForce | null;
  gTrail: readonly GTrailPoint[];
  /** 記録中だけ値が入る */
  gPeaks: DirectionalG | null;
  distanceM: number | null;
  avgMps: number | null;
  maxMps: number | null;
  recordingElapsedMs: number | null;
}

export interface DriveLabels {
  speedUnit: string;
  distance: string;
  avg: string;
  max: string;
  gpsAccuracy: string;
  gpsAccuracyUnit: string;
  gpsWaiting: string;
  gMagnitude: string;
  gPeak: string;
  degreeUnit: string;
  /** 北から時計回りの8方位 */
  directions: readonly string[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Circle {
  cx: number;
  cy: number;
  r: number;
}

export interface DrivePalette {
  background: string;
  text: string;
  subText: string;
  placeholder: string;
  ring: string;
  ringOuter: string;
  axis: string;
  dot: string;
  recording: string;
}

const DARK_PALETTE: DrivePalette = {
  background: "#000000",
  text: "#ffffff",
  subText: "#a3a3a3",
  placeholder: "#4a4a4a",
  ring: "#666666",
  ringOuter: "#c4c4c4",
  axis: "#3d3d3d",
  dot: "#ffffff",
  recording: "#ef4444",
};

const LIGHT_PALETTE: DrivePalette = {
  background: "#ffffff",
  text: "#0a0a0a",
  subText: "#666666",
  placeholder: "#bdbdbd",
  ring: "#949494",
  ringOuter: "#4a4a4a",
  axis: "#d4d4d4",
  dot: "#0a0a0a",
  recording: "#dc2626",
};

/** 描画関数が参照する配色（描画ループは毎フレーム描き直すので、setDrivePalette で差し替えるとすぐ反映される） */
export const COLORS: DrivePalette = { ...DARK_PALETTE };

export function setDrivePalette(theme: "light" | "dark"): void {
  Object.assign(COLORS, theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE);
}

const LABEL_FONT_FALLBACK = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", Meiryo, sans-serif';
const NUMBER_FONT_FALLBACK = 'ui-monospace, Menlo, Consolas, "Roboto Mono", monospace';

export let LABEL_FONT = LABEL_FONT_FALLBACK;
export let NUMBER_FONT = NUMBER_FONT_FALLBACK;

/**
 * next/font が <html> に定義したフォント名を取得し、Canvas で使えるよう読み込む
 * sampleText は Noto Sans JP の分割ファイルのうち必要な文字を含むものを読み込むために渡す
 */
export async function loadCanvasFonts(sampleText: string): Promise<void> {
  const root = getComputedStyle(document.documentElement);
  const geistSans = root.getPropertyValue("--font-geist-sans").trim();
  const notoSansJP = root.getPropertyValue("--font-noto-sans-jp").trim();
  const chivoMono = root.getPropertyValue("--font-chivo-mono").trim();

  const labelFamilies = [geistSans, notoSansJP].filter((family) => family !== "");
  if (labelFamilies.length > 0) LABEL_FONT = `${labelFamilies.join(", ")}, ${LABEL_FONT_FALLBACK}`;
  if (chivoMono) NUMBER_FONT = `${chivoMono}, ${NUMBER_FONT_FALLBACK}`;

  await Promise.all([
    document.fonts.load(`16px ${LABEL_FONT}`, sampleText),
    document.fonts.load(`600 16px ${NUMBER_FONT}`, "0123456789.m"),
  ]).catch(() => undefined);
}
