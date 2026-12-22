import type { DriveMode } from "@/lib/driveMode";
import type { Circle, Rect } from "./types";

export interface DriveLayout {
  top: Rect;
  /** 方位テープを出さないモードでは null */
  compass: Rect | null;
  speed: Rect;
  gMeter: Circle;
  stats: Rect;
  hint: Rect;
}

function hintBelow(stats: Rect, width: number, height: number): Rect {
  const y = stats.y + stats.h;
  return { x: 0, y, w: width, h: Math.max(0, height - y) };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const G_METER_SIZE_RATIO = 0.85;

interface ModeLayout {
  showCompass: boolean;
  /** 縦画面で、速度とGメーターの高さの合計に対する速度の割合 */
  speedHeightRatio: number;
  /** 横画面で、左右の列の幅の合計に対する速度側の割合 */
  speedWidthRatio: number;
  /** 半径に対する、Gメーターの左右の外側に描く数値の幅 */
  axisValueWidthRatio: number;
  /** 枠に収まる最大の大きさに対するGメーターの割合 */
  meterScale: number;
}

const MODE_LAYOUTS: Record<DriveMode, ModeLayout> = {
  street: { showCompass: true, speedHeightRatio: 0.45, speedWidthRatio: 0.58, axisValueWidthRatio: 0.3, meterScale: 1 },
  circuit: { showCompass: false, speedHeightRatio: 0.3, speedWidthRatio: 0.5, axisValueWidthRatio: 0.45, meterScale: 0.92 },
};

const COMPASS_MAX_W = 480;
// iOS Safari はステータスバー直下の約30pxにぼかしを重ねるため、それより下から描く
const CONTENT_TOP = 32;
const COMPASS_H = 52;

const TOP_BAR_H = 44;

const HINT_AREA_H = 60;

export function computeLayout(width: number, height: number, mode: DriveMode): DriveLayout {
  const { showCompass, speedHeightRatio, speedWidthRatio, axisValueWidthRatio, meterScale } = MODE_LAYOUTS[mode];
  const shortSide = Math.min(width, height);
  const pad = clamp(shortSide * 0.04, 8, 32);
  const isLandscape = width > height;
  // 横画面は高さが足りず速度が小さくなるため、方位テープを上部バーの左右の表示の間に置いて1行にまとめる
  const topY = showCompass && !isLandscape ? CONTENT_TOP + COMPASS_H + 4 : CONTENT_TOP;
  const top: Rect = { x: pad, y: topY, w: width - pad * 2, h: TOP_BAR_H };

  const statsH = clamp(shortSide * 0.14, 52, 110);
  const stats: Rect = { x: pad, y: height - statsH - HINT_AREA_H, w: width - pad * 2, h: statsH };

  const bodyW = width - pad * 2;
  const compassW = Math.min(bodyW, COMPASS_MAX_W);
  const compass: Rect | null = showCompass
    ? { x: (width - compassW) / 2, y: CONTENT_TOP, w: compassW, h: COMPASS_H }
    : null;
  const meterRadius = (w: number, h: number) =>
    Math.max(0, Math.min((Math.min(w, h) / 2) * G_METER_SIZE_RATIO, w / 2 / (1 + axisValueWidthRatio))) * meterScale;
  const bodyTop = top.y + top.h + pad;
  const bodyH = Math.max(0, stats.y - pad - bodyTop);

  if (isLandscape) {
    const speedW = (bodyW - pad) * speedWidthRatio;
    const meterW = bodyW - pad - speedW;
    const columnH = Math.max(0, stats.y + stats.h - bodyTop);
    const speed: Rect = { x: pad, y: bodyTop, w: speedW, h: Math.max(0, columnH - statsH - pad) };
    const columnStats: Rect = { x: pad, y: stats.y, w: speedW, h: statsH };
    const r = meterRadius(meterW, columnH);
    const gMeter: Circle = { cx: pad + speedW + pad + meterW / 2, cy: bodyTop + columnH / 2, r };
    return { top, compass, speed, gMeter, stats: columnStats, hint: hintBelow(columnStats, width, height) };
  }

  const bottomSpace = clamp(shortSide * 0.08, 24, 64);
  const portraitBodyH = Math.max(0, bodyH - bottomSpace);
  const speedH = Math.max(0, portraitBodyH - pad) * speedHeightRatio;
  const speed: Rect = { x: pad, y: bodyTop, w: bodyW, h: speedH };
  const meterTop = bodyTop + speedH + pad;
  const meterH = Math.max(0, portraitBodyH - speedH - pad);
  const r = meterRadius(bodyW, meterH);
  const lift = clamp(shortSide * 0.04, 12, 32);
  const statsLift = lift + clamp(shortSide * 0.04, 12, 32);
  const gMeter: Circle = { cx: width / 2, cy: meterTop + meterH / 2 - lift, r };
  const liftedStats: Rect = { ...stats, y: stats.y - statsLift };
  return { top, compass, speed, gMeter, stats: liftedStats, hint: hintBelow(liftedStats, width, height) };
}
