import type { GpsPoint } from "@/lib/db/schema";
import { GPS_ACCURACY_LIMIT_M, resolveSpeed, STATIONARY_SPEED_MPS } from "@/lib/drive/liveStats";
import { MAX_INTERVAL_MS } from "@/lib/speedDistribution";

/** 停車していた時間を除いた時間（ms）。使えるGPS点が2つ未満なら null */
export function computeMovingTimeMs(points: GpsPoint[]): number | null {
  const accepted = points.filter((p) => p.accuracy <= GPS_ACCURACY_LIMIT_M);
  if (accepted.length < 2) return null;
  let total = 0;
  for (let i = 1; i < accepted.length; i++) {
    const previous = accepted[i - 1];
    const point = accepted[i];
    const ms = point.t - previous.t;
    // トンネルなどで途切れた区間は、復帰した瞬間の速度では途中の様子が分からないため、進んだ距離から求める
    const speed = resolveSpeed(previous, ms > MAX_INTERVAL_MS ? { ...point, speed: null } : point);
    if (speed !== null && speed >= STATIONARY_SPEED_MPS) total += ms;
  }
  return total;
}
