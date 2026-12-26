// how fair is it? npx vite-node tests/balance.ts [matches per pair]
import { champion, CHAMPIONS } from "../src/sim/champions";
import { playMatch } from "./play";

// every four of the champions, split in two every way, on both sides
const ALL = CHAMPIONS.map((c) => c.id);
const FOURS = ALL.flatMap((a, i) => ALL.slice(i + 1).flatMap((b, j) => ALL.slice(i + j + 2).flatMap((c, k) => ALL.slice(i + j + k + 3).map((d) => [a, b, c, d]))));
const MATCHES = FOURS.flatMap(([a, b, c, d]) => [[[a, b], [c, d]], [[a, c], [b, d]], [[a, d], [b, c]]].flatMap(([x, y]) => [[x, y], [y, x]]));
const each = Number(process.argv[2] ?? 8);
// try numbers without editing files: npx vite-node tests/balance.ts 8 '{"maren":{"perGold":{"damage":3}}}'
for (const [id, change] of Object.entries(JSON.parse(process.argv[3] ?? "{}") as Record<string, Record<string, object>>)) for (const [key, v] of Object.entries(change)) Object.assign((champion(id) as unknown as Record<string, object>)[key], v);
const solo: Record<string, [number, number]> = {};
const wins: Record<string, [number, number]> = {}, sums: Record<string, number[]> = {};
let minutes = 0, played = 0, unfinished = 0;
for (const [a, b] of MATCHES) {
  for (let seed = 1; seed <= each; seed++) {
    const m = playMatch([a, b], ["fierce", "fierce"], seed * 13 + a[0].length * 7 + b[1].length + Number(process.argv[4] ?? 0));
    played++; minutes += m.minutes;
    if (m.winner === null) unfinished++;
    for (const [team, pair] of [a, b].entries()) { const w = (wins[pair.join(" + ")] ??= [0, 0]); w[1]++; if (m.winner === team) w[0]++; }
    for (const h of m.heroes) { const w = (solo[h.id] ??= [0, 0]); w[1]++; if (h.team === m.winner) w[0]++; const s = (sums[h.id] ??= [0, 0, 0, 0, 0, 0, 0]); [1, h.kills, h.deaths, h.assists, h.lanterns, h.level, h.gold].forEach((v, i) => { s[i] += v; }); }
  }
}
console.log(`${played} matches, ${(minutes / played).toFixed(1)} minutes each, ${unfinished} unfinished`);
for (const [pair, [won, of]] of Object.entries(wins)) if (process.argv[5]) console.log(pair.padEnd(16), `${Math.round((won / of) * 100)}% won`);
console.log("alone:", Object.entries(solo).map(([id, [won, of]]) => `${id} ${Math.round((won / of) * 100)}%`).join("  "));
for (const [id, [n, ...rest]] of Object.entries(sums)) console.log(id.padEnd(6), "kills deaths assists lanterns level gold:", rest.map((v) => (v / n).toFixed(1)).join("  "));
