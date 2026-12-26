import type { Champion } from ".";
import { heal, hurt, later, near, root, shield, slow, stun, wasTurned } from "../combat";
import { clampTo, direction, dist } from "../map";
import type { Unit, World } from "../types";
import { byLevel, far, lastRank, n, rank } from "./numbers";

const LAW = { near: far(650), power: [10, 30], less: [0.05, 0.15], seconds: 4, wait: 8, back: [20, 60], backAp: 0.15 };
const Q = { mana: [55, 60, 65, 70, 75], wait: 8, hit: [80, 120, 160, 200, 240], ap: 0.7, slow: 0.3, burst: [40, 60, 80, 100, 120], burstAp: 0.3, range: far(1000), width: 1.1, around: far(250) };
const W = { mana: [70, 75, 80, 85, 90], wait: 14, speed: [0.25, 0.3, 0.35, 0.4, 0.45], seconds: 3, heal: [60, 85, 110, 135, 160], healAp: 0.35, self: 1.5, hit: [40, 60, 80, 100, 120], hitAp: 0.35, radius: far(425) };
const E = { mana: [70, 75, 80, 85, 90], wait: [18, 17, 16, 15, 14], hit: [70, 105, 140, 175, 210], ap: 0.55, slow: [0.35, 0.4, 0.45, 0.5, 0.55], root: 1, after: 1.5, shield: [80, 110, 140, 170, 200], shieldAp: 0.5, most: 3, range: far(850), radius: far(325), seconds: 2.5 };
const R = { mana: 100, wait: [140, 120, 100], hit: [200, 350, 500], ap: 0.8, part: [0.05, 0.075, 0.1], heal: [150, 250, 350], healAp: 0.6, radius: far(700), delay: 1.5, slow: 0.5, air: 1 };
// matches are much shorter here, so the big spell comes back sooner
const R_SPEED = 1.35;

const ours = (world: World, unit: Unit) => world.units.filter((u) => u.kind === "champion" && u.team === unit.team && !u.dead);

/** Law of Motion: watches everyone on her side, and answers when one of them speeds up or slows down. */
export function feelMotion(world: World, unit: Unit) {
  const { motion } = unit, now = world.time;
  if (motion.ap && motion.powerUntil <= now) { unit.ap -= motion.ap; motion.ap = 0; }
  for (const u of world.units) {
    if (u.kind !== "champion" || u.team !== unit.team) continue;
    const before = motion.seen.get(u.id), quick = u.garden.until > now || u.guard !== null || u.dragonUntil > now;
    motion.seen.set(u.id, { haste: u.haste, slow: u.slow, quick });
    if (!before || u.dead || unit.dead || dist(u.pos, unit.pos) > LAW.near + u.radius) continue;
    const set = (what: "fast" | "slow") => { const key = `${what}${u.id}`; if ((motion.ready.get(key) ?? 0) > now) return false; motion.ready.set(key, now + LAW.wait); world.events.push({ type: "motion", unit: unit.id, from: u.id, fast: what === "fast" }); return true; };
    if (((u.haste !== before.haste && u.haste.until > now) || (quick && !before.quick)) && set("fast")) {
      if (!motion.ap) { motion.ap = byLevel(LAW.power[0], LAW.power[1], unit.level); unit.ap += motion.ap; }
      motion.powerUntil = now + LAW.seconds;
    }
    if (u.slow !== before.slow && u.slow.until > now && set("slow")) { motion.less = byLevel(LAW.less[0], LAW.less[1], unit.level); motion.calmUntil = now + LAW.seconds; }
  }
}

/** Heals a friend, and a little of it comes back to her. */
function mend(world: World, unit: Unit, target: Unit, amount: number) {
  heal(world, target, amount, undefined, unit);
  if (target !== unit) heal(world, unit, byLevel(LAW.back[0], LAW.back[1], unit.level) + unit.ap * LAW.backAp);
}
function hasten(world: World, unit: Unit, amount: number, seconds: number) {
  if (unit.haste.until > world.time && unit.haste.amount > amount) return;
  unit.haste = { amount, until: world.time + seconds };
}

export const laura: Champion = {
  id: "laura",
  name: "Laura",
  title: "The Motion Mage",
  kind: "human",
  role: "Tank mage",
  splash: "art/laura/splash.webp",
  lore: [
    "Laura taught at the academy on the hill, and her first lesson was always the same: nothing ever stops, it only gives its motion to something else.",
    "When the valley fell, the academy fell with it. She caught it. Every stone, every pane of glass and forty students hung in the air for a whole night while they climbed down.",
    "She has been holding all that motion ever since. It has to go somewhere.",
  ],
  stats: { maxHp: 640, damage: 54, range: far(500), attackEvery: 1.5, speed: 6.1, armor: 25, magicResist: 30, hpRegen: 5.5, maxMana: 460, manaRegen: 9, radius: 0.75, ranged: true },
  growth: { maxHp: 85, maxMana: 46, hpRegen: 0.7, manaRegen: 0.9, damage: 3, attackSpeed: 0.02, armor: 3.8, magicResist: 1.4, ap: 1 },
  passive: { name: "Law of Motion", text: "When she or a friend near her speeds up, she gets ability power for 4 seconds. When one of them is slowed, she takes less damage for 4 seconds. Healing a friend heals her too." },
  abilities: {
    q: {
      name: "Kinetic Lance",
      text: (l, ap = 0) => `A lance that hits the first enemy champion for ${n(Q.hit[rank(l)] + ap * Q.ap)} and slows them by 30%. If they were slowed already it blows up for ${n(Q.burst[rank(l)] + ap * Q.burstAp)} more.`,
      cooldown: () => Q.wait, mana: (l) => Q.mana[rank(l)], castTime: 0.25, range: Q.range, aim: { shape: "line", width: Q.width * 2 },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing);
        world.projectiles.push({
          id: world.nextId++, look: "lance", team: unit.team, owner: unit.id, pos: { x: unit.pos.x + d.x, z: unit.pos.z + d.z }, vel: { x: d.x * 23, z: d.z * 23 },
          radius: Q.width, left: Q.range - 1, target: null, hit: new Set(), single: true, heroes: true,
          onHit(w, u) {
            const k = rank(unit.level), slowed = u.slow.until > w.time;
            hurt(w, unit, u, Q.hit[k] + unit.ap * Q.ap, true, "magic", "basic");
            slow(w, u, Q.slow, 2);
            if (!slowed || wasTurned(w, u)) return;
            w.events.push({ type: "shatter", pos: { ...u.pos }, radius: Q.around });
            for (const x of near(w, unit, { ...u.pos }, Q.around)) hurt(w, unit, x, Q.burst[k] + unit.ap * Q.burstAp, true, "magic");
          },
        });
      },
    },
    w: {
      name: "Accelerated State",
      text: (l, ap = 0) => `Laura and friends near her walk ${n(W.speed[rank(l)] * 100)}% faster for 3 seconds and heal ${n(W.heal[rank(l)] + ap * W.healAp)}. She heals half as much again. Enemies who touch the field take ${n(W.hit[rank(l)] + ap * W.hitAp)}.`,
      cooldown: () => W.wait, mana: (l) => W.mana[rank(l)], castTime: 0, range: 0, aim: { shape: "self", radius: W.radius },
      fire(world, unit) {
        const k = rank(unit.level), touched = new Set<number>();
        world.events.push({ type: "field", unit: unit.id, radius: W.radius, seconds: W.seconds });
        for (const u of ours(world, unit)) if (dist(u.pos, unit.pos) <= W.radius + u.radius) {
          hasten(world, u, W.speed[k], W.seconds);
          mend(world, unit, u, (W.heal[k] + unit.ap * W.healAp) * (u === unit ? W.self : 1));
        }
        for (let i = 0; i <= W.seconds * 10; i++) later(world, i / 10, (w) => {
          if (unit.dead) return;
          for (const u of near(w, unit, unit.pos, W.radius)) if (!touched.has(u.id) && u.kind !== "watchfire") { touched.add(u.id); hurt(w, unit, u, W.hit[k] + unit.ap * W.hitAp, true, "magic", "basic"); }
        });
      },
    },
    e: {
      name: "Absolute Zero",
      text: (l, ap = 0) => `Everything in an area almost stops: ${n(E.hit[rank(l)] + ap * E.ap)} damage and ${n(E.slow[rank(l)] * 100)}% slower. Whoever is still inside after 1.5 seconds is rooted for a second. She gets a ${n(E.shield[rank(l)] + ap * E.shieldAp)} shield for each champion she hits.`,
      cooldown: (l) => E.wait[rank(l)], mana: (l) => E.mana[rank(l)], castTime: 0.25, range: E.range, aim: { shape: "circle", radius: E.radius },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, E.range), k = rank(unit.level);
        world.events.push({ type: "zero", pos, radius: E.radius, seconds: E.seconds, after: E.after });
        const struck = near(world, unit, pos, E.radius);
        for (const u of struck) hurt(world, unit, u, E.hit[k] + unit.ap * E.ap, true, "magic", "basic");
        const count = Math.min(E.most, struck.filter((u) => u.kind === "champion").length);
        if (count) shield(world, unit, (E.shield[k] + unit.ap * E.shieldAp) * count, 4);
        // since when is everyone in there?
        const since = new Map<number, number>(), rooted = new Set<number>(), last = new Map<number, number>();
        for (let i = 0; i <= E.seconds * 10; i++) later(world, i / 10, (w) => {
          const inside = near(w, unit, pos, E.radius).filter((u) => u.kind !== "watchfire");
          for (const id of [...since.keys()]) if (!inside.some((u) => u.id === id)) since.delete(id);
          for (const u of inside) {
            if (i === 0 && wasTurned(w, u)) continue;
            since.set(u.id, since.get(u.id) ?? i);
            // a new slow twice a second is enough
            if (i - (last.get(u.id) ?? -9) >= 5) { last.set(u.id, i); slow(w, u, E.slow[k], 0.7); }
            if (i - since.get(u.id)! >= E.after * 10 && !rooted.has(u.id)) { rooted.add(u.id); root(w, u, E.root); }
          }
        });
      },
    },
    r: {
      name: "Motion Catastrophe",
      text: (l, ap = 0) => { const k = lastRank(l); return `She takes the motion out of everything around her, and enemy champions are 50% slower. Then she gives it all back: ${n(R.hit[k] + ap * R.ap)} damage plus ${n((R.part[k] + (ap / 100) * 0.02) * 1000) / 10}% of their health, and they fly into the air for a second. Friends heal ${n(R.heal[k] + ap * R.healAp)}.`; },
      cooldown: (l) => R.wait[lastRank(l)] / R_SPEED, mana: () => R.mana, castTime: 0.4, range: 0, aim: { shape: "self", radius: R.radius },
      fire(world, unit) {
        const k = lastRank(unit.level);
        world.events.push({ type: "catastrophe", unit: unit.id, radius: R.radius, delay: R.delay });
        for (const u of near(world, unit, unit.pos, R.radius)) if (u.kind === "champion") slow(world, u, R.slow, 2);
        later(world, R.delay, (w) => {
          if (unit.dead) return;
          w.events.push({ type: "land", unit: unit.id, key: "r", pos: { ...unit.pos }, radius: R.radius });
          for (const u of near(w, unit, unit.pos, R.radius)) {
            hurt(w, unit, u, R.hit[k] + unit.ap * R.ap + (u.kind === "watchfire" ? 0 : u.maxHp * (R.part[k] + (unit.ap / 100) * 0.02)), true, "magic", "ult");
            if (u.dead || u.kind === "watchfire") continue;
            stun(w, u, R.air);
            u.airUntil = w.time + R.air;
          }
          for (const u of ours(w, unit)) if (dist(u.pos, unit.pos) <= R.radius + u.radius) mend(w, unit, u, R.heal[k] + unit.ap * R.healAp);
        });
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "ringlet", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit: (w, u) => hurt(w, unit, u, unit.damage, false, "physical", "attack"),
    });
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time;
    if (target.kind !== "champion") return unit.mana > unit.maxMana * 0.55 && d < 9 && ready("e") ? "e" : null;
    const close = ours(world, unit).filter((u) => dist(u.pos, unit.pos) <= W.radius), crowd = world.units.filter((u) => u.kind === "champion" && u.team !== unit.team && !u.dead && dist(u.pos, unit.pos) < R.radius - 1).length;
    if (ready("w") && (close.some((u) => u.hp < u.maxHp * 0.6) || (d < W.radius && unit.hp < unit.maxHp * 0.85))) return "w";
    if (ready("r") && unit.level >= 3 && unit.mana >= R.mana && crowd > 0 && (crowd > 1 || target.hp < target.maxHp * 0.6 || unit.hp < unit.maxHp * 0.4)) return "r";
    if (ready("e") && d < E.range - 1) return "e";
    return d < Q.range - 1.5 ? "q" : null;
  },
};
