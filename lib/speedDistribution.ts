import type { GpsPoint } from "@/lib/db/schema";
import { GPS_ACCURACY_LIMIT_M, resolveSpeed } from "@/lib/drive/liveStats";
import { smoothSpeeds } from "@/lib/routeSpeed";
import { type DistanceUnit, mpsToUnit } from "@/lib/units";

export const SPEED_DISTRIBUTION_BAND_COUNT = 4;

// 区間の境界をきりのよい値にそろえる刻み（最小の区間幅も兼ねる）
const BAND_STEP: Record<DistanceUnit, number> = { km: 10, mi: 5 };
/** 点の間隔がこれより長ければ、測位が途切れていて途中の速度は分からないとみなす（走行画面が表示を戻すまでの時間と同じ） */
export const MAX_INTERVAL_MS = 5000;

export interface SpeedDistribution {
  /** 区間の境界（表示単位）。区間は `< [0]`、`[0]-[1]`、`[1]-[2]`、`>= [2]` */
  thresholds: number[];
  durationsMs: number[];
  /** 合計が必ず 100 になる整数の割合 */
  percentages: number[];
}

/** 記録の最高速度を4等分した区間ごとに、その速度で走っていた時間の割合を求める。速度の分かる区間がなければ null */
export function computeSpeedDistribution(points: GpsPoint[], unit: DistanceUnit): SpeedDistribution | null {
  const accepted = points.filter((p) => p.accuracy <= GPS_ACCURACY_LIMIT_M);
  // 地図の塗り分けと同じく平滑化し、GPS のスパイクで最高速度が跳ねて区間が引き伸ばされないようにする
  const speeds = smoothSpeeds(accepted.map((point, index) => resolveSpeed(accepted[index - 1] ?? null, point)));
  const intervals = accepted
    .slice(1)
    .map((point, index) => ({
      ms: point.t - accepted[index].t,
      speed: mpsToUnit((speeds[index] + speeds[index + 1]) / 2, unit),
    }))
    .filter(({ ms }) => ms > 0 && ms <= MAX_INTERVAL_MS);
  if (intervals.length === 0) return null;

  const top = intervals.reduce((max, { speed }) => Math.max(max, speed), 0);
  const unitStep = BAND_STEP[unit];
  const step = Math.max(unitStep, Math.round(top / SPEED_DISTRIBUTION_BAND_COUNT / unitStep) * unitStep);
  const thresholds = Array.from({ length: SPEED_DISTRIBUTION_BAND_COUNT - 1 }, (_, index) => step * (index + 1));

  const durationsMs = Array<number>(SPEED_DISTRIBUTION_BAND_COUNT).fill(0);
  for (const { ms, speed } of intervals) {
    durationsMs[thresholds.filter((threshold) => speed >= threshold).length] += ms;
  }

  return { thresholds, durationsMs, percentages: toPercentages(durationsMs) };
}

// 四捨五入では合計が 99 や 101 になるため、切り捨てた残りを端数の大きい順に配る
function toPercentages(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  const exact = values.map((value) => (value / total) * 100);
  const result = exact.map(Math.floor);
  let remaining = 100 - result.reduce((sum, value) => sum + value, 0);
  const order = exact.map((value, index) => ({ index, fraction: value - Math.floor(value) }));
  order.sort((a, b) => b.fraction - a.fraction);
  for (const { index } of order) {
    if (remaining <= 0) break;
    result[index] += 1;
    remaining -= 1;
  }
  return result;
}
