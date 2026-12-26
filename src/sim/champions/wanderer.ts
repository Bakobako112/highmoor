import type { Champion } from ".";
import { heal, hurt, later, revive, slow } from "../combat";
import { clampTo, direction, dist } from "../map";
import type { Unit, Vec, World } from "../types";
import { far, lastRank, n, rank } from "./numbers";

const Q = { mana: [50, 55, 60, 65, 70], wait: [8, 7.5, 7, 6.5, 6], hit: [70, 110, 150, 190, 230], heal: [50, 75, 100, 125, 150], flower: [20, 35, 50, 65, 80], range: far(850) };
const W = { mana: [60, 65, 70, 75, 80], wait: [14, 13, 12, 11, 10], heal: [80, 110, 140, 170, 200], speed: [0.15, 0.175, 0.2, 0.225, 0.25], pulse: [30, 45, 60, 75, 90], range: far(800), around: far(350), seconds: 4 };
const E = { mana: [70, 75, 80, 85, 90], wait: [18, 17, 16, 15, 14], power: [0.08, 0.1, 0.12, 0.14, 0.16], regen: [10, 15, 20, 25, 30], slow: [0.2, 0.23, 0.26, 0.29, 0.32], bloom: [40, 60, 80, 100, 120], range: far(850), radius: far(400), seconds: 5 };
const R = { mana: 100, wait: [180, 150, 120], heal: [40, 60, 80], back: [0.2, 0.25, 0.3], range: far(1000), radius: far(550), seconds: 5, most: 3 };
// matches are much shorter here, so the big spell comes back sooner
const R_SPEED = 2.4;
export const GARDEN_SPEED = 0.1;
export const FLOWER_REACH = 0.9;

// one press of a key. each friend gets one Life Fragment from it, however often it heals them
type Cast = Set<number>;
const ours = (world: World, unit: Unit) => world.units.filter((u) => u.kind === "champion" && u.team === unit.team && !u.dead);
const restore = (level: number) => (level >= 7 ? 0.2 : level >= 4 ? 0.15 : 0.1);

/** Heals someone, and leaves a Life Fragment if it is somebody else. */
function mend(world: World, unit: Unit, friend: Unit, amount: number, cast: Cast) {
  if (friend.dead) return;
  heal(world, friend, amount, undefined, unit);
  if (friend === unit || cast.has(friend.id)) return;
  cast.add(friend.id);
  if (friend.fragments.count >= 3) { friend.fragments.restore = restore(unit.level); return; }
  friend.fragments = { ...friend.fragments, count: friend.fragments.count + 1, restore: restore(unit.level) };
  world.events.push({ type: "fragment", unit: friend.id, count: friend.fragments.count });
}

export const wanderer: Champion = {
  id: "wanderer",
  name: "Little Wanderer",
  title: "Life-Magic Enchanter",
  kind: "human",
  role: "Support",
  splash: "art/wanderer/splash.webp",
  splashShift: true,
  lore: [
    "Nobody on the moor knows where she came from, and neither does she. She lost her name somewhere on the road, so people call her the Little Wanderer.",
    "She never forgot how to mend things. A sparrow with a broken wing, a dead garden, a soldier who had already said goodbye. She holds them for a while, and they get up again.",
    "It costs her a memory each time. She doesn't mind. She says there is always a new one growing.",
  ],
  stats: { maxHp: 750, damage: 72, range: far(550), attackEvery: 1.2, speed: 6.1, armor: 37, magicResist: 30, hpRegen: 6, maxMana: 480, manaRegen: 20, radius: 0.65, ranged: true },
  growth: { maxHp: 98, maxMana: 50, hpRegen: 0.55, manaRegen: 1.1, damage: 6, attackSpeed: 0.02, armor: 4.5, magicResist: 1.3 },
  perGold: { ap: 13, maxHp: 29, damage: 6.2 },
  passive: { name: "A Life Forgotten", text: "Each spell that heals a friend gives them a Life Fragment. With 3, the next deadly hit does nothing and they get some health back instead. Once every 90 seconds for each friend." },
  abilities: {
    q: {
      name: "Little Miracle",
      text: (l, ap = 0) => `Touches the first one it meets. Enemies take ${n(Q.hit[rank(l)] + ap * 0.5)} and leave a flower that heals whoever picks it up for ${n(Q.flower[rank(l)] + ap * 0.2)}. A friend is healed for ${n(Q.heal[rank(l)] + ap * 0.35)}.`,
      cooldown: (l) => Q.wait[rank(l)], mana: (l) => Q.mana[rank(l)], castTime: 0.2, range: Q.range, aim: { shape: "line", width: 1.8 },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing), k = rank(unit.level), cast: Cast = new Set();
        world.projectiles.push({
          id: world.nextId++, look: "miracle", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: d.x * 18, z: d.z * 18 },
          radius: 0.9, left: Q.range, target: null, hit: new Set(),
          onHit(w, u) {
            const pos = { ...u.pos };
            hurt(w, unit, u, Q.hit[k] + unit.ap * 0.5, true, "magic", "basic");
            w.flowers.push({ id: w.nextId++, team: unit.team, owner: unit.id, pos, until: w.time + 4, onPick: (w2, by) => mend(w2, unit, by, Q.flower[k] + unit.ap * 0.2, cast) });
          },
          onFriend: (w, u) => mend(w, unit, u, Q.heal[k] + unit.ap * 0.35, cast),
        });
      },
    },
    w: {
      name: "Breathe Again",
      text: (l, ap = 0) => `Heals a friend for ${n(W.heal[rank(l)] + ap * 0.4)} over 4 seconds, half as much again if they are badly hurt, and makes them faster. It ends with a pulse that heals everyone near them for ${n(W.pulse[rank(l)] + ap * 0.25)}.`,
      cooldown: (l) => W.wait[rank(l)], mana: (l) => W.mana[rank(l)], castTime: 0.15, range: W.range, aim: { shape: "friend" },
      fire(world, unit, aim) {
        const k = rank(unit.level), cast: Cast = new Set(), each = (W.heal[k] + unit.ap * 0.4) / 8;
        // alone on the moor, she can use it on herself
        const target = ours(world, unit).filter((u) => u !== unit && dist(u.pos, unit.pos) <= W.range + u.radius).sort((a, b) => dist(a.pos, aim) - dist(b.pos, aim))[0] ?? unit;
        world.events.push({ type: "breath", unit: target.id, seconds: W.seconds });
        if (target.haste.until <= world.time || target.haste.amount < W.speed[k]) target.haste = { amount: W.speed[k], until: world.time + 2 };
        const { deaths } = target;
        let more = 1;
        for (let i = 1; i <= 8; i++) later(world, i * (W.seconds / 8), (w) => {
          if (target.dead || target.deaths !== deaths) return;
          if (target.hp < target.maxHp * 0.4) more = 1.5;
          mend(w, unit, target, each * more, cast);
          if (i < 8) return;
          w.events.push({ type: "pulse", pos: { ...target.pos }, radius: W.around });
          for (const u of ours(w, unit)) if (dist(u.pos, target.pos) <= W.around + u.radius) mend(w, unit, u, W.pulse[k] + unit.ap * 0.25, cast);
        });
      },
    },
    e: {
      name: "Forgotten Garden",
      text: (l, ap = 0) => `A garden for 5 seconds. Friends inside heal ${n(E.regen[rank(l)] + ap * 0.05)} a second, move faster, and their own healing is ${n(E.power[rank(l)] * 100)}% stronger. Enemies are slowed by ${n(E.slow[rank(l)] * 100)}%. Then it blooms for ${n(E.bloom[rank(l)] + ap * 0.25)}.`,
      cooldown: (l) => E.wait[rank(l)], mana: (l) => E.mana[rank(l)], castTime: 0.25, range: E.range, aim: { shape: "circle", radius: E.radius },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, E.range), k = rank(unit.level), cast: Cast = new Set(), inside = (u: Unit) => dist(u.pos, pos) <= E.radius + u.radius * 0.5;
        world.events.push({ type: "garden", pos, radius: E.radius, seconds: E.seconds });
        for (let i = 0; i <= E.seconds * 4; i++) later(world, i * 0.25, (w) => {
          for (const u of w.units) {
            if (u.kind !== "champion" || u.dead || !inside(u)) continue;
            if (u.team !== unit.team) { slow(w, u, E.slow[k], 0.3); continue; }
            u.garden = { power: E.power[k], until: w.time + 0.3 };
            if (i && i % 4 === 0) mend(w, unit, u, E.regen[k] + unit.ap * 0.05, cast);
          }
          if (i < E.seconds * 4) return;
          w.events.push({ type: "bloom", pos, radius: E.radius });
          for (const u of ours(w, unit)) if (inside(u)) mend(w, unit, u, E.bloom[k] + unit.ap * 0.25, cast);
        });
      },
    },
    r: {
      name: "Life Beyond Death",
      text: (l, ap = 0) => { const k = lastRank(l); return `After 2 seconds of calling, a tree of life grows for 5 seconds and heals friends for ${n(R.heal[k] + ap * 0.2)} a second. Friends who fall inside get up again when it ends. A stun breaks the calling.`; },
      cooldown: (l) => R.wait[lastRank(l)] / R_SPEED, mana: () => R.mana, castTime: 2, range: R.range, aim: { shape: "circle", radius: R.radius },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, R.range), k = lastRank(unit.level), cast: Cast = new Set(), from = world.time, marked = new Set<Unit>();
        world.events.push({ type: "tree", unit: unit.id, pos, radius: R.radius, seconds: R.seconds });
        for (let i = 1; i <= R.seconds * 10; i++) later(world, i / 10, (w) => {
          for (const u of w.units) {
            if (u.kind !== "champion" || u.team !== unit.team || u === unit || marked.size >= R.most || marked.has(u)) continue;
            if (u.dead && u.diedAt >= from && dist(u.pos, pos) <= R.radius + u.radius) { marked.add(u); w.events.push({ type: "marked", unit: u.id }); }
          }
          if (i % 10 === 0) for (const u of ours(w, unit)) if (dist(u.pos, pos) <= R.radius + u.radius) mend(w, unit, u, R.heal[k] + unit.ap * 0.2, cast);
          if (i === R.seconds * 10) for (const u of marked) revive(w, u, u.maxHp * R.back[k] + unit.ap * 0.3);
        });
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "petal", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit: (w, u) => hurt(w, unit, u, unit.damage, false, "physical", "attack"),
    });
  },
  think(world, unit, target, d) {
    if (unit.cooldowns.q > world.time || d > Q.range - 0.5) return null;
    return target.kind === "champion" || unit.mana > unit.maxMana * 0.7 ? "q" : null;
  },
  care(world, unit) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time, friend = ours(world, unit).find((u) => u !== unit);
    const threats = (pos: Vec, r: number) => world.units.filter((u) => u.kind === "champion" && u.team !== unit.team && !u.dead && dist(u.pos, pos) < r).length;
    if (!friend) return ready("w") && unit.hp < unit.maxHp * 0.5 ? { key: "w", aim: unit.pos } : null;
    const d = dist(friend.pos, unit.pos), life = friend.hp / friend.maxHp, danger = threats(friend.pos, 8);
    if (ready("r") && unit.level >= 3 && unit.mana >= 100 && d < R.range && danger > 0 && life < 0.5 && threats(unit.pos, 4) === 0) return { key: "r", aim: friend.pos };
    if (ready("w") && d < W.range && life < 0.75) return { key: "w", aim: friend.pos };
    if (ready("e") && d < E.range && danger > 0 && (life < 0.85 || danger > 1)) return { key: "e", aim: friend.pos };
    if (ready("q") && d < Q.range && d > 1.5 && life < 0.55) return { key: "q", aim: friend.pos };
    if (ready("w") && unit.hp < unit.maxHp * 0.35 && d > W.range) return { key: "w", aim: unit.pos };
    return null;
  },
};
