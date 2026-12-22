/** 北から時計回りに45度ごと */
export const DIRECTION_KEYS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

export function directionKey(deg: number): (typeof DIRECTION_KEYS)[number] {
  const count = DIRECTION_KEYS.length;
  const index = Math.round(deg / (360 / count)) % count;
  return DIRECTION_KEYS[(index + count) % count];
}
