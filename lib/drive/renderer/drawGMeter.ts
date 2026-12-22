import type { GForce } from "../gForce";
import type { DirectionalG } from "../gPeaks";
import { G_TRAIL_DURATION_MS, type GTrailPoint } from "../gTrail";
import { COLORS, LABEL_FONT, NUMBER_FONT, type Circle } from "./types";

const RING_STEP_G = 0.5;
const TRAIL_DOT_INTERVAL_MS = 75;
const TRAIL_MAX_OPACITY = 0.75;

export interface GMeterOptions {
  fullScaleG: number;
  /** 外周の上下左右に描く値 */
  axisValues: DirectionalG | null;
  /** 半径に対する axisValues の文字の大きさ */
  axisValueRatio: number;
  /** axisValues が何の値かを示す見出し */
  axisLabel?: string;
}

/** ドットは車内の物体が受ける慣性力の向きに動く（減速で上、加速で下、右旋回で左） */
export function drawGMeter(
  ctx: CanvasRenderingContext2D,
  circle: Circle,
  g: GForce | null,
  trail: readonly GTrailPoint[],
  options: GMeterOptions,
): void {
  const { cx, cy, r } = circle;
  const { fullScaleG } = options;
  if (r <= 0) return;

  ctx.lineWidth = Math.max(1, r * 0.008);
  ctx.strokeStyle = COLORS.axis;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();

  const ringCount = Math.round(fullScaleG / RING_STEP_G);
  const tickSize = Math.max(9, r * 0.06);
  ctx.font = `${tickSize}px ${NUMBER_FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  const ringSpacing = r * (RING_STEP_G / fullScaleG);
  const showInnerTicks = ctx.measureText(fullScaleG.toFixed(1)).width + tickSize * 0.6 <= ringSpacing;

  for (let i = 1; i <= ringCount; i++) {
    const ringG = RING_STEP_G * i;
    const ringR = r * (ringG / fullScaleG);
    const isOuter = i === ringCount;

    ctx.strokeStyle = isOuter ? COLORS.ringOuter : COLORS.ring;
    ctx.lineWidth = isOuter ? Math.max(1.5, r * 0.012) : Math.max(1, r * 0.008);
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();
    
    if (!isOuter && !showInnerTicks) continue;
    ctx.fillStyle = COLORS.subText;
    ctx.fillText(ringG.toFixed(1), cx + ringR - tickSize * 0.3, cy + tickSize * 0.3);
  }

  drawAxisValues(ctx, circle, options);
  if (!g) return;

  const dotRadius = Math.max(6, r * 0.07);
  drawTrail(ctx, circle, trail, dotRadius, fullScaleG);

  const dot = toMeterPoint(circle, g, fullScaleG);
  ctx.fillStyle = COLORS.dot;
  ctx.beginPath();
  ctx.arc(dot.x, dot.y, dotRadius, 0, Math.PI * 2);
  ctx.fill();
}

function drawAxisValues(ctx: CanvasRenderingContext2D, circle: Circle, options: GMeterOptions): void {
  const { cx, cy, r } = circle;
  const { axisValues, axisValueRatio, axisLabel } = options;
  const size = Math.max(10, r * axisValueRatio);
  const gap = r * 0.04;
  const values: { value: number; x: number; y: number; align: CanvasTextAlign; baseline: CanvasTextBaseline }[] = [
    { value: axisValues?.braking ?? 0, x: cx, y: cy - r - gap, align: "center", baseline: "bottom" },
    { value: axisValues?.acceleration ?? 0, x: cx, y: cy + r + gap, align: "center", baseline: "top" },
    { value: axisValues?.rightTurn ?? 0, x: cx - r - gap, y: cy, align: "right", baseline: "middle" },
    { value: axisValues?.leftTurn ?? 0, x: cx + r + gap, y: cy, align: "left", baseline: "middle" },
  ];

  ctx.font = `600 ${size}px ${NUMBER_FONT}`;
  ctx.fillStyle = axisValues ? COLORS.text : COLORS.placeholder;
  for (const { value, x, y, align, baseline } of values) {
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(value.toFixed(2), x, y);
  }

  if (axisLabel) {
    ctx.fillStyle = COLORS.subText;
    ctx.font = `${Math.max(10, size * 0.7)}px ${LABEL_FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(axisLabel, cx - r, cy - r - gap);
  }
}

// 外周を超える値は外周上に張り付かせる
function toMeterPoint(circle: Circle, g: GForce, fullScaleG: number): { x: number; y: number } {
  let dx = -g.lateral / fullScaleG;
  let dy = g.longitudinal / fullScaleG;
  const len = Math.hypot(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
  }
  return { x: circle.cx + dx * circle.r, y: circle.cy + dy * circle.r };
}

// 間引く基準を絶対時刻の区切りにして、新しいサンプルが届いても既存の丸の位置が動かないようにする
// 半透明だと重なった部分だけ濃くなるため、背景色と混ぜた不透明色で塗る
function drawTrail(
  ctx: CanvasRenderingContext2D,
  circle: Circle,
  trail: readonly GTrailPoint[],
  dotRadius: number,
  fullScaleG: number,
): void {
  if (trail.length === 0) return;
  const latestT = trail[trail.length - 1].t;

  let lastSlot = Number.NaN;
  for (const point of trail) {
    const slot = Math.floor(point.t / TRAIL_DOT_INTERVAL_MS);
    if (slot === lastSlot) continue;
    lastSlot = slot;

    const freshness = 1 - (latestT - point.t) / G_TRAIL_DURATION_MS;
    if (freshness <= 0) continue;
    const { x, y } = toMeterPoint(circle, point.g, fullScaleG);
    ctx.fillStyle = mixHex(COLORS.background, COLORS.dot, TRAIL_MAX_OPACITY * freshness);
    ctx.beginPath();
    ctx.arc(x, y, dotRadius * (0.4 + 0.15 * freshness), 0, Math.PI * 2);
    ctx.fill();
  }
}

// パレットの色は #rrggbb 形式
function mixHex(from: string, to: string, ratio: number): string {
  const channel = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const mixed = [0, 1, 2].map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * ratio));
  return `rgb(${mixed.join(", ")})`;
}
