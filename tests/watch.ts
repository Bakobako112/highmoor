// what one champion does all match long: npx vite-node tests/watch.ts wanderer
import { createAi } from "../src/sim/ai";
import { dist } from "../src/sim/map";
import { createWorld, heroesOf, step } from "../src/sim/world";

const id = process.argv[2] ?? "wanderer", sum: Record<string, number> = {}, add = (k: string, v = 1) => { sum[k] = (sum[k] ?? 0) + v; };
let time = 0;
for (const [friend, foes] of [["maren", ["zella", "oru"]], ["oru", ["alina", "maren"]], ["zella", ["jessie", "maren"]], ["alina", ["oru", "zella"]]] as [string, string[]][]) for (const seed of [3, 4]) {
  const world = createWorld([[id, friend], foes], seed), brains = ([0, 1] as const).flatMap((t) => heroesOf(world, t).map((_, i) => createAi(t, "fierce", i))), [me, other] = heroesOf(world, 0);
  while (world.winner === null && world.time < 1500) {
    for (const b of brains) b(world);
    step(world, 1 / 30);
    for (const e of world.events) {
      if (e.type === "cast" && e.unit === me.id) add(`cast ${e.key}`);
      if (e.type === "heal" && e.target === other.id) add("healed friend", e.amount);
      if (e.type === "heal" && e.target === me.id) add("healed self", e.amount);
      if (e.type === "damage" && e.source === me.id) add("damage", e.amount);
      if (["saved", "revived", "interrupted", "marked"].includes(e.type)) add(e.type);
      if (e.type === "death" && e.unit === other.id) add("friend fell");
      if (e.type === "death" && e.unit === me.id) add("fell");
    }
    world.events.length = 0;
    const dt = 1 / 30;
    time += dt;
    if (me.dead) add("% dead", dt); else if (me.pos.x < -34) add("% at home", dt); else if (other.dead) add("% alone", dt); else add(dist(me.pos, other.pos) < 11 ? "% near friend" : "% far from friend", dt);
    if (!me.dead && me.mana < 80) add("% out of mana", dt);
  }
  add("won", world.winner === 0 ? 1 : 0);
}
for (const [k, v] of Object.entries(sum).sort()) console.log(k.padEnd(20), k.startsWith("%") ? `${Math.round((v / time) * 100)}%` : k === "won" ? `${v} of 8` : `${(v / (time / 60)).toFixed(1)} a minute`);
