// how fair is it? npx vite-node tests/balance.ts [matches per pair]
import { champion } from "../src/sim/champions";
import { playMatch } from "./play";

const PAIRS = [["alina", "oru"], ["maren", "oru"], ["alina", "maren"]];
const each = Number(process.argv[2] ?? 8);
// try numbers without editing files: npx vite-node tests/balance.ts 8 '{"maren":{"perGold":{"damage":3}}}'
for (const [id, change] of Object.entries(JSON.parse(process.argv[3] ?? "{}") as Record<string, Record<string, object>>)) for (const [key, v] of Object.entries(change)) Object.assign((champion(id) as unknown as Record<string, object>)[key], v);
const wins: Record<string, [number, number]> = {}, sums: Record<string, number[]> = {};
let minutes = 0, played = 0, unfinished = 0;
for (const a of PAIRS) for (const b of PAIRS) {
  if (a === b) continue;
  for (let seed = 1; seed <= each; seed++) {
    const m = playMatch([a, b], ["fierce", "fierce"], seed * 13 + a[0].length);
    played++; minutes += m.minutes;
    if (m.winner === null) unfinished++;
    for (const [team, pair] of [a, b].entries()) { const w = (wins[pair.join(" + ")] ??= [0, 0]); w[1]++; if (m.winner === team) w[0]++; }
    for (const h of m.heroes) { const s = (sums[h.id] ??= [0, 0, 0, 0, 0, 0, 0]); [1, h.kills, h.deaths, h.assists, h.lanterns, h.level, h.gold].forEach((v, i) => { s[i] += v; }); }
  }
}
console.log(`${played} matches, ${(minutes / played).toFixed(1)} minutes each, ${unfinished} unfinished`);
for (const [pair, [won, of]] of Object.entries(wins)) console.log(pair.padEnd(16), `${Math.round((won / of) * 100)}% won`);
for (const [id, [n, ...rest]] of Object.entries(sums)) console.log(id.padEnd(6), "kills deaths assists lanterns level gold:", rest.map((v) => (v / n).toFixed(1)).join("  "));
