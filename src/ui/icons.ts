import { CHAMPIONS } from "../sim/champions";

// one picture for every ability. your own art goes in public/art/<champion>/
export const ICONS: Record<string, string> = Object.fromEntries(CHAMPIONS.flatMap(({ id }) => ["passive", "q", "w", "e", "r"].map((k) => [`${id}-${k}`, `art/${id}/${k}.webp`])));
