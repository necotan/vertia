import { defaultDriveMode, type DriveMode } from "@/lib/driveMode";
import { defaultDistanceUnit, metersToUnit, mpsToUnit, type DistanceUnit } from "@/lib/units";
import { toDirectionalG } from "../gPeaks";
import { drawGMeter, type GMeterOptions } from "./drawGMeter";
import { CompassTape } from "./drawCompass";
import { drawGpsAccuracy } from "./drawGpsAccuracy";
import { drawRecordingTime } from "./drawRecordingTime";
import { drawSpeed } from "./drawSpeed";
import { drawStats, type StatItem } from "./drawStats";
import { computeLayout, type DriveLayout } from "./layout";
export type { DriveLayout } from "./layout";
import { COLORS, loadCanvasFonts, type DriveFrame, type DriveLabels } from "./types";

// 街乗りのGは大きくても0.5G程度で、サーキットと同じ外周ではドットがほとんど動かない
const FULL_SCALE_G: Record<DriveMode, number> = { street: 1, circuit: 1.5 };

/** React の再レンダリングを介さず、requestAnimationFrame で Canvas に直接描画する */
export class DriveRenderer {
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;
  private cssWidth = 0;
  private cssHeight = 0;
  private dpr = 1;
  private layout: DriveLayout | null = null;
  private unit: DistanceUnit = defaultDistanceUnit;
  private mode: DriveMode = defaultDriveMode;
  private readonly compass = new CompassTape();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly getFrame: () => DriveFrame,
    private labels: DriveLabels,
    private readonly onLayoutChange: (layout: DriveLayout) => void,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D context is not available");
    this.ctx = ctx;
    this.resizeObserver = new ResizeObserver(() => this.resize());
  }

  start(): void {
    void loadCanvasFonts(Object.values(this.labels).join(""));
    this.resizeObserver.observe(this.canvas);
    this.resize();
    if (this.rafId === null) this.rafId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.resizeObserver.disconnect();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  setLabels(labels: DriveLabels): void {
    this.labels = labels;
  }

  setUnit(unit: DistanceUnit): void {
    this.unit = unit;
  }

  setMode(mode: DriveMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.layout) this.updateLayout();
  }

  private toSpeed(mps: number | null): number | null {
    return mps === null ? null : mpsToUnit(mps, this.unit);
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = rect.width;
    this.cssHeight = rect.height;
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));
    this.updateLayout();
  }

  private updateLayout(): void {
    this.layout = computeLayout(this.cssWidth, this.cssHeight, this.mode);
    this.onLayoutChange(this.layout);
  }

  private readonly loop = (): void => {
    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const { ctx, layout } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    if (!layout) return;

    const frame = this.getFrame();
    drawRecordingTime(ctx, layout.top, frame.recordingElapsedMs);
    drawGpsAccuracy(ctx, layout.top, frame, this.labels);
    if (layout.compass) this.compass.draw(ctx, layout.compass, frame, this.labels);
    drawSpeed(ctx, layout.speed, this.toSpeed(frame.speedMps), this.labels);
    drawGMeter(ctx, layout.gMeter, frame.g, frame.gTrail, this.gMeterOptions(frame));
    drawStats(ctx, layout.stats, this.statItems(frame));
  }

  private gMeterOptions(frame: DriveFrame): GMeterOptions {
    const fullScaleG = FULL_SCALE_G[this.mode];
    if (this.mode === "circuit") {
      return { fullScaleG, axisValues: frame.gPeaks, axisValueRatio: 0.16, axisLabel: this.labels.gPeak };
    }
    return { fullScaleG, axisValues: frame.g && toDirectionalG(frame.g), axisValueRatio: 0.1 };
  }

  private statItems(frame: DriveFrame): StatItem[] {
    const { labels } = this;
    const avg: StatItem = { label: labels.avg, value: this.toSpeed(frame.avgMps), digits: 0 };
    const max: StatItem = { label: labels.max, value: this.toSpeed(frame.maxMps), digits: 0 };
    if (this.mode === "circuit") {
      const magnitude = frame.g && Math.hypot(frame.g.lateral, frame.g.longitudinal);
      return [avg, max, { label: labels.gMagnitude, value: magnitude, digits: 2 }];
    }
    const distance = frame.distanceM === null ? null : metersToUnit(frame.distanceM, this.unit);
    return [{ label: labels.distance, value: distance, digits: 1 }, avg, max];
  }
}
