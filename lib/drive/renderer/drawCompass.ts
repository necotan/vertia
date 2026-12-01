import { COLORS, LABEL_FONT, NUMBER_FONT, type DriveFrame, type DriveLabels, type Rect } from "./types";

// コンパスの細かな揺れや GPS の約1秒ごとの飛びを、この時定数で追従させてならす
const SMOOTHING_TIME_CONSTANT_MS = 200;
const TICK_STEP_DEG = 5;
const LABEL_STEP_DEG = 15;
const DIRECTION_STEP_DEG = 45;
// 広く見せると目盛りが流れすぎて現在の方位を読み取りにくいため、中心の前後この角度までに絞る
const MAX_HALF_SPAN_DEG = 35;
// lucide の chevron-up (viewBox 24, "m18 15-6-6-6 6")。lib/drive では React を使えないため Canvas に同じ形を描く
const CHEVRON_POINTS: readonly (readonly [number, number])[] = [[6, 15], [12, 9], [18, 15]];
const CHEVRON_APEX_Y = 9;
const LUCIDE_VIEWBOX = 24;
const LUCIDE_STROKE_WIDTH = 2;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const normalizeDeg = (deg: number) => ((deg % 360) + 360) % 360;
// -180 以上 180 未満で、from から to への最短の回転量
const shortestDelta = (from: number, to: number) => normalizeDeg(to - from + 180) - 180;

/** 画面上部に横に流れる方位テープ。表示中の角度をフレーム間で保持するためクラスにしている */
export class CompassTape {
  private shownDeg: number | null = null;
  private lastDrawAt = 0;

  draw(ctx: CanvasRenderingContext2D, rect: Rect, frame: DriveFrame, labels: DriveLabels): void {
    if (rect.w <= 0 || rect.h <= 0) return;
    const deg = this.advance(frame.headingDeg);
    const known = deg !== null;
    const center = deg ?? 0;

    const labelSize = clamp(rect.h * 0.24, 10, 14);
    const readoutSize = clamp(rect.h * 0.28, 12, 17);
    const cx = rect.x + rect.w / 2;
    const pxPerDeg = clamp(rect.w / 120, 2.2, 4);
    const halfSpanDeg = Math.min(rect.w / 2 / pxPerDeg, MAX_HALF_SPAN_DEG);
    const labelY = rect.y + labelSize / 2;
    const tickTop = rect.y + labelSize + rect.h * 0.06;
    const majorLen = rect.h * 0.18;
    const minorLen = rect.h * 0.1;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1.5;
    const first = Math.ceil((center - halfSpanDeg) / TICK_STEP_DEG) * TICK_STEP_DEG;
    for (let d = first; d <= center + halfSpanDeg; d += TICK_STEP_DEG) {
      const offset = d - center;
      // 端に向かって薄くし、テープの切れ目を目立たせない
      ctx.globalAlpha = Math.max(0, 1 - (Math.abs(offset) / halfSpanDeg) ** 2);
      const x = cx + offset * pxPerDeg;
      const tickDeg = normalizeDeg(d);
      const major = tickDeg % LABEL_STEP_DEG === 0;

      ctx.strokeStyle = known ? COLORS.subText : COLORS.placeholder;
      ctx.beginPath();
      ctx.moveTo(x, tickTop);
      ctx.lineTo(x, tickTop + (major ? majorLen : minorLen));
      ctx.stroke();

      if (tickDeg % DIRECTION_STEP_DEG === 0) {
        const isNorth = tickDeg === 0;
        ctx.fillStyle = !known ? COLORS.placeholder : isNorth ? COLORS.recording : COLORS.text;
        ctx.font = `600 ${labelSize}px ${LABEL_FONT}`;
        ctx.fillText(labels.directions[tickDeg / DIRECTION_STEP_DEG] ?? "", x, labelY);
      } else if (major) {
        ctx.fillStyle = known ? COLORS.subText : COLORS.placeholder;
        ctx.font = `${labelSize * 0.85}px ${NUMBER_FONT}`;
        ctx.fillText(String(tickDeg), x, labelY);
      }
    }
    ctx.globalAlpha = 1;

    this.drawChevron(ctx, cx, tickTop + majorLen + 3, clamp(rect.h * 0.32, 14, 20), known);

    // 権限の確認中や方位の取得前に仮の値を見せると実際の方位と誤解されるため、値が届くまで描かない
    if (deg !== null) this.drawReadout(ctx, cx, rect.y + rect.h, readoutSize, deg, frame.headingHeld, labels);
  }

  private drawChevron(ctx: CanvasRenderingContext2D, cx: number, apexY: number, size: number, known: boolean): void {
    const scale = size / LUCIDE_VIEWBOX;
    const x0 = cx - size / 2;
    const y0 = apexY - CHEVRON_APEX_Y * scale;
    ctx.strokeStyle = known ? COLORS.text : COLORS.placeholder;
    ctx.lineWidth = LUCIDE_STROKE_WIDTH * scale;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    CHEVRON_POINTS.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x0 + x * scale, y0 + y * scale);
      else ctx.lineTo(x0 + x * scale, y0 + y * scale);
    });
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
  }

  private advance(target: number | null): number | null {
    const now = performance.now();
    const dt = now - this.lastDrawAt;
    this.lastDrawAt = now;
    if (target === null || this.shownDeg === null) {
      this.shownDeg = target;
      return target;
    }
    const k = 1 - Math.exp(-Math.max(0, dt) / SMOOTHING_TIME_CONSTANT_MS);
    this.shownDeg = normalizeDeg(this.shownDeg + shortestDelta(this.shownDeg, target) * k);
    return this.shownDeg;
  }

  // 数字・度・方位を1つの塊として中央に揃えるため、幅を測ってから左から順に描く
  private drawReadout(
    ctx: CanvasRenderingContext2D,
    cx: number,
    bottom: number,
    size: number,
    deg: number,
    held: boolean,
    labels: DriveLabels,
  ): void {
    const rounded = Math.round(deg) % 360;
    const value = String(rounded);
    const direction = labels.directions[Math.round(rounded / DIRECTION_STEP_DEG) % labels.directions.length] ?? "";
    const valueFont = `600 ${size}px ${NUMBER_FONT}`;
    const labelFont = `${size * 0.85}px ${LABEL_FONT}`;
    const gap = size * 0.4;

    ctx.font = valueFont;
    const valueW = ctx.measureText(value).width;
    ctx.font = labelFont;
    const unitW = ctx.measureText(labels.degreeUnit).width;
    const directionW = ctx.measureText(direction).width;
    let x = cx - (valueW + unitW + gap + directionW) / 2;

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const y = bottom - size * 0.15;
    ctx.fillStyle = held ? COLORS.subText : COLORS.text;
    ctx.font = valueFont;
    ctx.fillText(value, x, y);
    x += valueW;
    ctx.fillStyle = COLORS.subText;
    ctx.font = labelFont;
    ctx.fillText(labels.degreeUnit, x, y);
    x += unitW + gap;
    ctx.fillText(direction, x, y);
  }
}
