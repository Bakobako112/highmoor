import type { Team, Vec } from "./types";

export const HALF_LENGTH = 46;
export const HALF_WIDTH = 20;

export const laneZ = (x: number) => 4.5 * Math.sin(x / 13);
export const HEARTH: Record<Team, Vec> = { 0: { x: -40, z: laneZ(-40) }, 1: { x: 40, z: laneZ(40) } };
export const WATCHFIRE: Record<Team, Vec> = { 0: { x: -25, z: laneZ(-25) + 3.6 }, 1: { x: 25, z: laneZ(25) - 3.6 } };
export const HEARTH_RADIUS = 5.5;

// standing stones, you have to walk around them
export const STONES: (Vec & { r: number; h: number })[] = [
  { x: -14, z: -11, r: 1.3, h: 5.2 }, { x: -10.5, z: -13, r: 1.0, h: 3.8 }, { x: -17, z: -13.5, r: 0.9, h: 3.2 },
  { x: 14, z: 11, r: 1.3, h: 5.2 }, { x: 10.5, z: 13, r: 1.0, h: 3.8 }, { x: 17, z: 13.5, r: 0.9, h: 3.2 },
  { x: -3, z: 8.5, r: 1.2, h: 4.6 }, { x: 3, z: -8.5, r: 1.2, h: 4.6 },
  { x: -23, z: 8.5, r: 0.9, h: 2.8 }, { x: 23, z: -8.5, r: 0.9, h: 2.8 },
  { x: -4.5, z: -10.6, r: 0.95, h: 3.4 }, { x: 4.5, z: 10.6, r: 0.95, h: 3.4 }, { x: -18.5, z: 2.6, r: 0.85, h: 3 }, { x: 18.5, z: -2.6, r: 0.85, h: 3 },
];

// tall heather. whoever stands in it can only be seen from inside, or from very close
export const HEATHER: (Vec & { r: number })[] = [{ x: -8.5, z: 4.6, r: 2.5 }, { x: 8.5, z: -4.6, r: 2.5 }, { x: -11.5, z: -8.6, r: 2.3 }, { x: 11.5, z: 8.6, r: 2.3 }];
export const heatherAt = (pos: Vec) => HEATHER.findIndex((h) => Math.hypot(pos.x - h.x, pos.z - h.z) <= h.r);

/** Is there a standing stone between these two? */
export function stoneBetween(a: Vec, b: Vec) {
  const d = direction(a, b), length = dist(a, b);
  return STONES.some((s) => { const t = (s.x - a.x) * d.x + (s.z - a.z) * d.z; return t > 0 && t < length && Math.abs((s.x - a.x) * d.z - (s.z - a.z) * d.x) < s.r; });
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

export function direction(from: Vec, to: Vec, fallback = 0): Vec {
  const d = dist(from, to);
  return d < 0.001 ? { x: Math.cos(fallback), z: Math.sin(fallback) } : { x: (to.x - from.x) / d, z: (to.z - from.z) / d };
}

export function clampTo(from: Vec, to: Vec, max: number): Vec {
  const d = dist(from, to);
  return d <= max ? { ...to } : { x: from.x + ((to.x - from.x) / d) * max, z: from.z + ((to.z - from.z) / d) * max };
}

export function keepInside(pos: Vec, radius: number, flying = false) {
  const e = Math.hypot(pos.x / (HALF_LENGTH - radius), pos.z / (HALF_WIDTH - radius));
  if (e > 1) { pos.x /= e; pos.z /= e; }
  if (flying) return;
  for (const s of STONES) {
    const d = dist(pos, s), min = s.r + radius;
    if (d < min) {
      const n = d < 0.001 ? { x: 1, z: 0 } : { x: (pos.x - s.x) / d, z: (pos.z - s.z) / d };
      pos.x = s.x + n.x * min;
      pos.z = s.z + n.z * min;
    }
  }
}
