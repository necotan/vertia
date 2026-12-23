"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { recoverInterruptedSessions } from "@/lib/db/sessionRepository";
import { DIRECTION_KEYS } from "@/lib/directions";
import { DriveController, initialDriveUiState, type DriveUiState } from "@/lib/drive/DriveController";
import { DriveRenderer } from "@/lib/drive/renderer/DriveRenderer";
import type { DriveLayout } from "@/lib/drive/renderer/layout";
import { setDrivePalette, type DriveLabels } from "@/lib/drive/renderer/types";
import { useDriveMode } from "@/lib/driveMode";
import { speedUnitOf, useDistanceUnit } from "@/lib/units";

export function DriveScreen() {
  const t = useTranslations("drive");
  const tCommon = useTranslations("common");
  const tUnits = useTranslations("units");
  const unit = useDistanceUnit();
  const mode = useDriveMode();
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<DriveController | null>(null);
  const rendererRef = useRef<DriveRenderer | null>(null);
  const [ui, setUi] = useState<DriveUiState>(initialDriveUiState);
  const [layout, setLayout] = useState<DriveLayout | null>(null);

  const labels = useMemo<DriveLabels>(
    () => ({
      speedUnit: tUnits(speedUnitOf[unit]),
      distance: t("canvas.distance", { unit: tUnits(unit) }),
      avg: t("canvas.avg"),
      max: t("canvas.max"),
      gpsAccuracy: t("canvas.gpsAccuracy"),
      gpsAccuracyUnit: tUnits("m"),
      gpsWaiting: t("canvas.gpsWaiting"),
      gMagnitude: t("canvas.gMagnitude"),
      degreeUnit: tUnits("degree"),
      directions: DIRECTION_KEYS.map((key) => tCommon(`directions.${key}`)),
    }),
    [t, tCommon, tUnits, unit],
  );
  const { phase, error, wakeLock } = ui;
  // 記録前は統計にまだ値がないため、同じ枠に案内文を出す
  let message: string | null = null;
  if (phase === "idle" || phase === "starting") message = t("startHint");
  else if (phase === "calibrating") message = t("calibrating");
  const statsVisible = message === null;

  const labelsRef = useRef(labels);
  const unitRef = useRef(unit);
  const modeRef = useRef(mode);
  const statsVisibleRef = useRef(statsVisible);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme) setDrivePalette(resolvedTheme === "dark" ? "dark" : "light");
  }, [resolvedTheme]);

  useEffect(() => {
    labelsRef.current = labels;
    rendererRef.current?.setLabels(labels);
  }, [labels]);

  useEffect(() => {
    unitRef.current = unit;
    rendererRef.current?.setUnit(unit);
  }, [unit]);

  useEffect(() => {
    modeRef.current = mode;
    rendererRef.current?.setMode(mode);
  }, [mode]);

  // 案内文と統計が1フレームでも重ならないよう、ブラウザの描画前に切り替える
  useLayoutEffect(() => {
    statsVisibleRef.current = statsVisible;
    rendererRef.current?.setStatsVisible(statsVisible);
  }, [statsVisible]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new DriveController(setUi);
    const renderer = new DriveRenderer(canvas, controller.getFrame, labelsRef.current, setLayout);
    controllerRef.current = controller;
    rendererRef.current = renderer;
    renderer.setUnit(unitRef.current);
    renderer.setMode(modeRef.current);
    renderer.setStatsVisible(statsVisibleRef.current);
    // next-themes のテーマが確定する前の最初のフレームも正しい配色で描くよう、<html> のクラスから決めておく
    setDrivePalette(document.documentElement.classList.contains("dark") ? "dark" : "light");
    renderer.start();
    void recoverInterruptedSessions();

    return () => {
      renderer.stop();
      void controller.dispose();
      controllerRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  const busy = phase === "starting" || phase === "saving";
  const canLeave = phase !== "recording" && phase !== "saving";

  useEffect(() => {
    if (error) toast.error(t(`errors.${error}`));
  }, [error, t, toast]);

  useEffect(() => {
    if (wakeLock === "failed" || wakeLock === "unsupported") toast.info(t(`wakeLock.${wakeLock}`));
  }, [wakeLock, t, toast]);

  return (
    <div className="drive-screen absolute inset-0 flex flex-col bg-white text-foreground dark:bg-black [padding:env(safe-area-inset-top)_env(safe-area-inset-right)_env(safe-area-inset-bottom)_env(safe-area-inset-left)]">
      <div className="relative min-h-0 flex-1">
        <canvas ref={canvasRef} className="absolute inset-0 block size-full touch-none" />

        {canLeave && layout && (
          <div style={{ top: layout.top.y, height: layout.top.h }} className="absolute left-4 flex items-center">
            <BackLink href="/" label={tCommon("back")} />
          </div>
        )}

        {message && layout && (
          <p
            role="status"
            style={{ left: layout.stats.x, top: layout.stats.y, width: layout.stats.w, height: layout.stats.h }}
            className="absolute flex items-center justify-center text-center text-sm text-muted-foreground"
          >
            {message}
          </p>
        )}
      </div>

      <div className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3 px-4 pb-4">
        <span />

        <div className="flex justify-center">
          {(phase === "idle" || phase === "error" || phase === "starting" || phase === "calibrating") && (
            <Button
              variant="primary"
              onClick={() => void controllerRef.current?.start()}
              disabled={phase === "starting" || phase === "calibrating"}
              className="w-full max-w-xs"
            >
              {t("start")}
            </Button>
          )}
          {phase === "ready" && (
            <Button
              variant="primary"
              onClick={() => void controllerRef.current?.startRecording()}
              className="w-full max-w-xs"
            >
              {t("recordStart")}
            </Button>
          )}
          {(phase === "recording" || phase === "saving") && (
            <Button
              variant="outline"
              onClick={() => void controllerRef.current?.stopRecording()}
              disabled={busy}
              className="w-full max-w-xs"
            >
              {phase === "saving" ? t("saving") : t("recordStop")}
            </Button>
          )}
        </div>

        {phase === "ready" ? (
          <button
            type="button"
            onClick={() => controllerRef.current?.recalibrate()}
            aria-label={t("recalibrate")}
            title={t("recalibrate")}
            className="flex size-12 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <RotateCcw className="size-5" />
          </button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
