type CompassOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toHeading = (east: number, north: number) => (((Math.atan2(east, north) * 180) / Math.PI) % 360 + 360) % 360;

// 地球座標 (x: 東, y: 北, z: 上) での端末の向きを alpha・beta・gamma (Z-X'-Y'') から求める
// 画面を自分に向けて立てた状態では背面 (-z) が前方になるが、平らに置くと -z は真下を向き方位が定まらないため、上端 (+y) を使う
function headingFromAngles(alpha: number, beta: number, gamma: number): number {
  const [ca, sa] = [Math.cos(toRad(alpha)), Math.sin(toRad(alpha))];
  const [cb, sb] = [Math.cos(toRad(beta)), Math.sin(toRad(beta))];
  const [cg, sg] = [Math.cos(toRad(gamma)), Math.sin(toRad(gamma))];
  const backEast = -ca * sg - sa * sb * cg;
  const backNorth = -sa * sg + ca * sb * cg;
  const topEast = -sa * cb;
  const topNorth = ca * cb;
  return Math.hypot(backEast, backNorth) >= Math.hypot(topEast, topNorth)
    ? toHeading(backEast, backNorth)
    : toHeading(topEast, topNorth);
}

function compassHeading(event: CompassOrientationEvent): number | null {
  // iOS は alpha が北基準でないため、OS が求めた方位を使う。精度が負なら未較正
  const { webkitCompassHeading: ios, webkitCompassAccuracy: accuracy } = event;
  if (typeof ios === "number" && Number.isFinite(ios) && (accuracy === undefined || accuracy >= 0)) return ios;
  if (!event.absolute || event.alpha === null || event.beta === null || event.gamma === null) return null;
  return headingFromAngles(event.alpha, event.beta, event.gamma);
}

/** 端末が向いている方位（北を0とした時計回りの度）。iOS は requestMotionPermission で許可を得てから呼ぶこと */
export function subscribeCompass(onHeading: (deg: number) => void): () => void {
  const handler = (event: Event) => {
    const heading = compassHeading(event as CompassOrientationEvent);
    if (heading !== null) onHeading(heading);
  };
  // Android Chrome の deviceorientation は alpha が北基準でないため absolute 版を使う。iOS には absolute 版がない
  const type = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
  window.addEventListener(type, handler);
  return () => window.removeEventListener(type, handler);
}
