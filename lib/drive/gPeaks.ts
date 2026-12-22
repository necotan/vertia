import type { GForce } from "./gForce";

/** 車両の動きの向きごとのG。すべて0以上 */
export interface DirectionalG {
  braking: number;
  acceleration: number;
  rightTurn: number;
  leftTurn: number;
}

export function toDirectionalG(g: GForce): DirectionalG {
  return {
    braking: Math.max(0, -g.longitudinal),
    acceleration: Math.max(0, g.longitudinal),
    rightTurn: Math.max(0, g.lateral),
    leftTurn: Math.max(0, -g.lateral),
  };
}

/** peaks が null なら g だけから求める */
export function mergeGPeaks(peaks: DirectionalG | null, g: GForce): DirectionalG {
  const current = toDirectionalG(g);
  if (!peaks) return current;
  return {
    braking: Math.max(peaks.braking, current.braking),
    acceleration: Math.max(peaks.acceleration, current.acceleration),
    rightTurn: Math.max(peaks.rightTurn, current.rightTurn),
    leftTurn: Math.max(peaks.leftTurn, current.leftTurn),
  };
}
