import { bearingDeg, haversineMeters } from "@/lib/geo";
import type { GeoFix } from "@/lib/sensors/geolocation";

// 低速では GPS の進行方向が位置の揺らぎで大きくぶれるため使わない（徒歩での動作確認も通るよう歩行速度より少し低くしている）
const MIN_HEADING_SPEED_MPS = 1;
// 端末が進行方向を返さない場合の代替。2点の距離がこれより短いと位置の誤差で向きが定まらない
const MIN_BEARING_DISTANCE_M = 5;

type HeadingFix = Pick<GeoFix, "lat" | "lng" | "heading">;

/** 進行方向（北を0とした時計回りの度）。停車中など向きが定まらないときは null */
export function resolveHeading(previous: HeadingFix | null, fix: HeadingFix, speedMps: number | null): number | null {
  if (speedMps === null || speedMps < MIN_HEADING_SPEED_MPS) return null;
  if (fix.heading !== null) return ((fix.heading % 360) + 360) % 360;
  if (!previous) return null;
  if (haversineMeters(previous.lat, previous.lng, fix.lat, fix.lng) < MIN_BEARING_DISTANCE_M) return null;
  return bearingDeg(previous.lat, previous.lng, fix.lat, fix.lng);
}
