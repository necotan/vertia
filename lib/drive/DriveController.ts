import type { SessionCalibration, SessionWeather, Vec3 } from "@/lib/db/schema";
import { detectDriveCapabilities, isDriveSupported } from "@/lib/sensors/capabilities";
import { subscribeCompass } from "@/lib/sensors/compass";
import { watchGeolocation, type GeoErrorKind, type GeoFix } from "@/lib/sensors/geolocation";
import {
  requestMotionPermission,
  subscribeMotion,
  waitForMotionData,
  type MotionPermissionResult,
  type MotionSample,
} from "@/lib/sensors/motion";
import { WakeLockKeeper, type WakeLockStatus } from "@/lib/sensors/wakeLock";
import { WeatherWatcher } from "@/lib/weather/WeatherWatcher";
import { ForwardEstimator } from "./forwardEstimator";
import { createCalibration, GForceLowPass, GravityAverager, toGForce, type Calibration } from "./gForce";
import { mergeGPeaks } from "./gPeaks";
import { GTrail } from "./gTrail";
import { resolveHeading } from "./heading";
import { G_DISPLAY_TIME_CONSTANT_MS, LiveStats, resolveSpeed } from "./liveStats";
import { SessionRecorder } from "./recorder";
import type { DriveFrame } from "./renderer/types";

export type DrivePhase = "idle" | "starting" | "calibrating" | "ready" | "recording" | "saving" | "error";

export type DriveErrorCode =
  | "unsupported"
  | "motionDenied"
  | "motionUnavailable"
  | "geolocationDenied"
  | "geolocationUnavailable"
  | "saveFailed";

export interface DriveUiState {
  phase: DrivePhase;
  error: DriveErrorCode | null;
  wakeLock: WakeLockStatus;
}

export const initialDriveUiState: DriveUiState = { phase: "idle", error: null, wakeLock: "idle" };

const MOTION_CHECK_TIMEOUT_MS = 2000;
const CALIBRATION_DURATION_MS = 1500;
const CALIBRATION_MIN_SAMPLES = 20;
// この時間GPSの更新がなければ速度表示を無効にする
const GPS_STALE_MS = 5000;
// コンパスの値がこの時間届かなければ、GPS の進行方向に切り替える
const COMPASS_STALE_MS = 2000;

/** 高頻度の値は frame に保持し、React には粗い状態変化だけを通知する */
export class DriveController {
  private ui: DriveUiState = initialDriveUiState;
  private readonly gTrail = new GTrail();
  private readonly frame: DriveFrame = {
    speedMps: null,
    gpsAccuracyM: null,
    headingDeg: null,
    headingHeld: false,
    g: null,
    gTrail: this.gTrail.points,
    gPeaks: null,
    distanceM: null,
    avgMps: null,
    maxMps: null,
    recordingElapsedMs: null,
  };
  private readonly wakeLock: WakeLockKeeper;
  private readonly lowPass = new GForceLowPass(G_DISPLAY_TIME_CONSTANT_MS);
  private readonly stats = new LiveStats();
  private calibration: Calibration | null = null;
  private forwardEstimator: ForwardEstimator | null = null;
  private averager: GravityAverager | null = null;
  private calibrationStartedAt = 0;
  private lastFix: GeoFix | null = null;
  private lastFixReceivedAt = 0;
  private lastCompassAt = 0;
  private recorder: SessionRecorder | null = null;
  private weather: WeatherWatcher | null = null;
  private unsubscribeMotion: (() => void) | null = null;
  private unsubscribeGeo: (() => void) | null = null;
  private unsubscribeCompass: (() => void) | null = null;
  private disposed = false;

  constructor(private readonly onUiChange: (state: DriveUiState) => void) {
    this.wakeLock = new WakeLockKeeper((wakeLock) => this.setUi({ wakeLock }));
  }

  readonly getFrame = (): DriveFrame => {
    const now = Date.now();
    if (this.lastFix && now - this.lastFixReceivedAt > GPS_STALE_MS) {
      this.frame.speedMps = null;
      this.frame.gpsAccuracyM = null;
    }
    if (this.compassStale(now) && now - this.lastFixReceivedAt > GPS_STALE_MS) this.frame.headingHeld = true;
    this.frame.recordingElapsedMs = this.recorder ? now - this.recorder.startedAt : null;
    return this.frame;
  };

  start(): Promise<void> {
    if (this.ui.phase !== "idle" && this.ui.phase !== "error") return Promise.resolve();
    const permission = requestMotionPermission();
    void this.wakeLock.enable();
    return this.startAfterPermission(permission);
  }

  recalibrate(): void {
    if (this.ui.phase !== "ready") return;
    this.beginCalibration();
  }

  async startRecording(): Promise<void> {
    if (this.ui.phase !== "ready" || !this.calibration) return;
    const startedAt = Date.now();
    let recorder: SessionRecorder;
    try {
      recorder = await SessionRecorder.start(this.sessionCalibration(this.calibration), startedAt, () =>
        this.setUi({ error: "saveFailed" }),
      );
    } catch {
      this.setUi({ error: "saveFailed" });
      return;
    }
    this.recorder = recorder;
    // まだ取得できていなければ、記録中に届いた時点で handleWeather が書き込む
    const weather = this.weather?.current;
    if (weather) recorder.setWeather(weather);
    this.stats.start(startedAt);
    this.setUi({ phase: "recording", error: null });
  }

  async stopRecording(): Promise<void> {
    const recorder = this.recorder;
    if (this.ui.phase !== "recording" || !recorder) return;
    this.setUi({ phase: "saving" });
    const endedAt = Date.now();
    this.recorder = null;
    try {
      await recorder.stop(endedAt);
      this.setUi({ phase: "ready" });
    } catch {
      this.setUi({ phase: "ready", error: "saveFailed" });
    }
    this.frame.gPeaks = null;
    this.frame.distanceM = null;
    this.frame.avgMps = null;
    this.frame.maxMps = null;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.stopSensors();
    await this.wakeLock.disable();
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder) await recorder.stop(Date.now()).catch(() => undefined);
  }

  private async startAfterPermission(permission: Promise<MotionPermissionResult>): Promise<void> {
    this.setUi({ phase: "starting", error: null });

    if (!isDriveSupported(detectDriveCapabilities())) return this.fail("unsupported");
    const result = await permission;
    if (result === "unsupported") return this.fail("unsupported");
    if (result === "denied") return this.fail("motionDenied");
    if (!(await waitForMotionData(MOTION_CHECK_TIMEOUT_MS))) return this.fail("motionUnavailable");
    if (this.disposed) return;

    this.weather = new WeatherWatcher(this.handleWeather);
    this.unsubscribeGeo = watchGeolocation(this.handleFix, this.handleGeoError);
    this.unsubscribeMotion = subscribeMotion(this.handleMotion);
    this.unsubscribeCompass = subscribeCompass(this.handleCompass);
    this.beginCalibration();
  }

  private beginCalibration(): void {
    this.averager = new GravityAverager();
    this.forwardEstimator = null;
    this.calibrationStartedAt = 0;
    this.lowPass.reset();
    this.frame.g = null;
    this.gTrail.clear();
    this.setUi({ phase: "calibrating" });
  }

  private readonly handleMotion = (sample: MotionSample): void => {
    if (this.averager) {
      if (this.calibrationStartedAt === 0) this.calibrationStartedAt = sample.t;
      this.averager.add(sample.ax, sample.ay, sample.az);
      const elapsed = sample.t - this.calibrationStartedAt;
      if (elapsed >= CALIBRATION_DURATION_MS && this.averager.count >= CALIBRATION_MIN_SAMPLES) {
        const gravity = this.averager.result();
        const calibration = gravity ? createCalibration(gravity) : null;
        if (calibration) {
          this.calibration = calibration;
          this.forwardEstimator = new ForwardEstimator(calibration);
          this.averager = null;
          this.setUi({ phase: "ready" });
        } else {
          this.beginCalibration();
        }
      }
      return;
    }

    if (!this.calibration) return;
    const hadForward = this.forwardEstimator?.forward != null;
    const forward = this.forwardEstimator?.update(sample, this.frame.speedMps) ?? null;
    if (forward) {
      this.applyForward(this.calibration, forward);
      // 仮の前方で分けた最大Gは前後と左右が混ざっているため、推定できた時点で取り直す
      if (!hadForward) this.frame.gPeaks = null;
    }

    const g = this.lowPass.update(toGForce(this.calibration, sample.ax, sample.ay, sample.az), sample.t);
    this.frame.g = g;
    this.gTrail.add(g, sample.t);
    if (this.recorder) {
      this.frame.gPeaks = mergeGPeaks(this.frame.gPeaks, g);
      this.recorder.addMotion(sample);
    }
  };

  private applyForward(current: Calibration, forward: Vec3): void {
    const calibration = createCalibration(current.gravity, forward);
    if (!calibration) return;
    this.calibration = calibration;
    this.recorder?.setCalibration(this.sessionCalibration(calibration));
  }

  private sessionCalibration(calibration: Calibration): SessionCalibration {
    return { gravity: calibration.gravity, forward: this.forwardEstimator?.forward ?? null };
  }

  private readonly handleFix = (fix: GeoFix): void => {
    const speed = resolveSpeed(this.lastFix, fix);
    const heading = resolveHeading(this.lastFix, fix, speed);
    this.lastFix = fix;
    // コンパスがない端末だけ GPS の進行方向を使う。停車中は向きが取れないため、最後の向きを残して保持中として表示する
    if (this.compassStale(Date.now())) {
      if (heading !== null) {
        this.frame.headingDeg = heading;
        this.frame.headingHeld = false;
      } else {
        this.frame.headingHeld = true;
      }
    }
    this.lastFixReceivedAt = Date.now();
    this.frame.speedMps = speed;
    this.frame.gpsAccuracyM = fix.accuracy;
    if (this.ui.error === "geolocationUnavailable") this.setUi({ error: null });
    this.weather?.update(fix.lat, fix.lng);

    if (this.recorder) {
      this.recorder.addFix(fix);
      this.stats.addFix(fix);
      const s = this.stats.snapshot(Date.now());
      this.frame.distanceM = s.distanceM;
      this.frame.avgMps = s.avgSpeedMps;
      this.frame.maxMps = s.maxSpeedMps;
    }
  };

  private readonly handleCompass = (deg: number): void => {
    this.lastCompassAt = Date.now();
    this.frame.headingDeg = deg;
    this.frame.headingHeld = false;
  };

  private compassStale(now: number): boolean {
    return now - this.lastCompassAt > COMPASS_STALE_MS;
  }

  // 記録開始に間に合わなかった場合も、届いた時点で記録に書き込む
  private readonly handleWeather = (weather: SessionWeather): void => {
    this.recorder?.setWeather(weather);
  };

  private readonly handleGeoError = (kind: GeoErrorKind): void => {
    if (kind === "denied") {
      void this.failWhileRunning("geolocationDenied");
    } else if (kind === "unavailable" && !this.lastFix) {
      this.setUi({ error: "geolocationUnavailable" });
    }
  };

  private async failWhileRunning(code: DriveErrorCode): Promise<void> {
    if (this.recorder) await this.stopRecording();
    this.fail(code);
  }

  private fail(code: DriveErrorCode): void {
    this.stopSensors();
    void this.wakeLock.disable();
    this.setUi({ phase: "error", error: code });
  }

  private stopSensors(): void {
    this.unsubscribeMotion?.();
    this.unsubscribeGeo?.();
    this.unsubscribeCompass?.();
    this.unsubscribeMotion = null;
    this.unsubscribeGeo = null;
    this.unsubscribeCompass = null;
    this.lastCompassAt = 0;
    this.weather?.dispose();
    this.weather = null;
    this.averager = null;
    this.calibration = null;
    this.forwardEstimator = null;
    this.lastFix = null;
    this.frame.speedMps = null;
    this.frame.gpsAccuracyM = null;
    this.frame.headingDeg = null;
    this.frame.headingHeld = false;
    this.frame.g = null;
    this.gTrail.clear();
  }

  private setUi(patch: Partial<DriveUiState>): void {
    if (this.disposed) return;
    this.ui = { ...this.ui, ...patch };
    this.onUiChange(this.ui);
  }
}
