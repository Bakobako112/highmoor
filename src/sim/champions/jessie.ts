import type { Champion } from ".";
import { heal, hurt, later, near, resist, shield, wasTurned } from "../combat";
import { clampTo, direction, dist } from "../map";
import type { Unit, Via, World } from "../types";
import { byLevel, far, lastRank, n, rank } from "./numbers";

const Q = { mana: [50, 55, 60, 65, 70], wait: [7, 6.5, 6, 5.5, 5], hit: [70, 105, 140, 175, 210], range: far(700), alone: 0.15 };
const W = { mana: [60, 65, 70, 75, 80], wait: [18, 17, 16, 15, 14], shield: [80, 120, 160, 200, 240], speed: [0.1, 0.125, 0.15, 0.175, 0.2] };
const E = { mana: [70, 75, 80, 85, 90], wait: [12, 11, 10, 9, 8], hit: [15, 25, 35, 45, 55], range: far(750), radius: far(255), seconds: 4, every: 0.5, haunt: [0.04, 0.05, 0.06, 0.07, 0.08] };
const R = { mana: 100, wait: [120, 100, 80], fire: [40, 65, 90], burn: [20, 30, 40], hunger: [0.02, 0.03, 0.04], seconds: 12, radius: far(250) };
// matches are much shorter here, so the dragon comes back sooner
const R_SPEED = 1.6;
export const DRAGON_SPEED = 0.4;
export const GUARD_MANA = 0.04;

// one press of a key. "single" calls one beast at most, however many it hits
type Cast = { seen: Set<number>; single: boolean };

/** Bestial Companions: a spirit runs at the champion she just hurt and bites. */
function companion(world: World, unit: Unit, target: Unit, cast: Cast) {
  if (target.kind !== "champion" || target.dead || wasTurned(world, target) || target.biteReady > world.time || unit.dragonUntil > world.time) return;
  if (cast.seen.has(target.id) || (cast.single && cast.seen.size > 0)) return;
  cast.seen.add(target.id);
  target.biteReady = world.time + 3;
  const side = world.nextId % 2 ? 1.3 : -1.3, d = direction(unit.pos, target.pos, unit.facing);
  world.projectiles.push({
    id: world.nextId++, look: "beast", team: unit.team, owner: unit.id, pos: { x: unit.pos.x - d.z * side, z: unit.pos.z + d.x * side }, vel: { x: 0, z: 0 },
    radius: 0.4, left: 60, target: target.id, speed: 14, hit: new Set(),
    onHit(w, u) {
      w.events.push({ type: "bite", target: u.id });
      hurt(w, unit, u, (byLevel(20, 70, unit.level) + unit.ap * 0.15) * haunt(w, unit, u), true, "magic");
    },
  });
}

const haunt = (world: World, unit: Unit, target: Unit) => (target.haunted && target.haunted.by === unit.id && target.haunted.until > world.time ? 1 + target.haunted.more : 1);

function strike(world: World, unit: Unit, target: Unit, amount: number, cast: Cast, big: boolean, via: Via = "basic") {
  hurt(world, unit, target, amount * haunt(world, unit, target), big, "magic", via);
  companion(world, unit, target, cast);
}

/** Dragon form: fire under her twice a second, for as long as she flies. */
function breathe(world: World, unit: Unit, k: number) {
  if (unit.dead || unit.dragonUntil <= world.time) return;
  let healed = 0;
  for (const u of near(world, unit, unit.pos, R.radius)) {
    const amount = (R.fire[k] + unit.ap * 0.2) / 2;
    hurt(world, unit, u, amount, false, "magic", "ult");
    healed += amount * resist(u, "magic") * R.hunger[k] * (u.kind === "champion" ? 1 : 0.25);
    if (!u.dead && u.kind !== "watchfire") u.dragonfire = { source: unit.id, perSecond: (R.burn[k] + unit.ap * 0.1) * resist(u, "magic"), until: world.time + 4 };
  }
  if (healed > 0) heal(world, unit, healed);
  later(world, 0.5, (w) => breathe(w, unit, k));
}

export const jessie: Champion = {
  id: "jessie",
  name: "Jessie",
  title: "The Beast Caller",
  kind: "human",
  role: "Mage",
  splash: "art/jessie/splash.webp",
  lore: [
    "Jessie's family owned the forest below the moor, and every animal in it. When the fog came they all ran to her door, and by morning only their spirits were left.",
    "She let them stay. The wolf sleeps at her feet, the fox steals her supper and the bats have the attic. People call her the Beast Baroness, mostly from a distance.",
    "There is one more, very old and very large. It has no body of its own, so she lends it hers.",
  ],
  stats: { maxHp: 750, damage: 50, range: far(525), attackEvery: 1.6, speed: 6.1, armor: 33, magicResist: 30, hpRegen: 7, maxMana: 470, manaRegen: 9, radius: 0.75, ranged: true },
  growth: { maxHp: 142, maxMana: 46, hpRegen: 0.55, manaRegen: 0.9, damage: 3, attackSpeed: 0.02, armor: 4.5, magicResist: 1.3, ap: 22 },
  passive: { name: "Bestial Companions", text: "When her abilities hurt an enemy champion, a spirit beast runs at them and bites for extra damage. Every 3 seconds at most for each enemy." },
  abilities: {
    q: {
      name: "Werewolf",
      text: (l, ap = 0) => `A werewolf charges ahead and slashes through everyone for ${n(Q.hit[rank(l)] + ap * 0.7)} damage. 15% more if it only hits one champion.`,
      cooldown: (l) => Q.wait[rank(l)], mana: (l) => Q.mana[rank(l)], castTime: 0.2, range: Q.range, aim: { shape: "line", width: 2.8 },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing), cast: Cast = { seen: new Set(), single: true }, champions: Unit[] = [], amount = () => Q.hit[rank(unit.level)] + unit.ap * 0.7;
        world.projectiles.push({
          id: world.nextId++, look: "werewolf", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: d.x * 16, z: d.z * 16 },
          radius: 1.4, left: Q.range, target: null, hit: new Set(),
          onHit(w, u) { w.events.push({ type: "slash", target: u.id }); strike(w, unit, u, amount(), cast, true); if (u.kind === "champion" && !wasTurned(w, u)) champions.push(u); },
          onEnd(w) { if (champions.length === 1) hurt(w, unit, champions[0], amount() * Q.alone * haunt(w, unit, champions[0]), false, "magic"); },
        });
      },
    },
    w: {
      name: "Beastguard",
      text: (l, ap = 0) => `Spirit beasts circle her: a ${n(W.shield[rank(l)] + ap * 0.65)} shield for 3 seconds and ${n(W.speed[rank(l)] * 1000) / 10}% speed while it holds. If it is never broken, she gets some mana back.`,
      cooldown: (l) => W.wait[rank(l)], mana: (l) => W.mana[rank(l)], castTime: 0, range: 0, aim: { shape: "self", radius: 1.8 },
      fire(world, unit) {
        shield(world, unit, W.shield[rank(unit.level)] + unit.ap * 0.65, 3);
        unit.guard = { speed: W.speed[rank(unit.level)], until: world.time + 3 };
      },
    },
    e: {
      name: "Bat Swarm",
      text: (l, ap = 0) => `Bats fill an area for 4 seconds, ${n((E.hit[rank(l)] + ap * 0.12) * 2)} damage a second. After 2 seconds inside, enemies are Haunted and take ${n(E.haunt[rank(l)] * 100)}% more from Jessie.`,
      cooldown: (l) => E.wait[rank(l)], mana: (l) => E.mana[rank(l)], castTime: 0.25, range: E.range, aim: { shape: "circle", radius: E.radius },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, E.range), k = rank(unit.level), cast: Cast = { seen: new Set(), single: false };
        let inside = new Map<Unit, number>();
        world.events.push({ type: "swarm", pos, radius: E.radius, seconds: E.seconds });
        for (let i = 1; i <= E.seconds / E.every; i++) later(world, i * E.every, (w) => {
          const now = new Map<Unit, number>();
          for (const u of near(w, unit, pos, E.radius)) {
            now.set(u, (inside.get(u) ?? 0) + E.every);
            strike(w, unit, u, E.hit[k] + unit.ap * 0.12, cast, false);
            if (now.get(u)! < 2 || u.dead || u.kind === "watchfire") continue;
            if (!u.haunted || u.haunted.until <= w.time) w.events.push({ type: "haunted", target: u.id });
            u.haunted = { by: unit.id, more: E.haunt[k], until: w.time + 3 };
          }
          // stepping out starts the count again
          inside = now;
        });
      },
    },
    r: {
      name: "Beast Ascension",
      text: (l, ap = 0) => { const k = lastRank(l); return `She becomes a dragon for 12 seconds: 40% faster, flies over stones, and burns everyone below for ${n(R.fire[k] + ap * 0.2)} a second. The burn stays on them. No other spells or attacks until she lands.`; },
      cooldown: (l) => R.wait[lastRank(l)] / R_SPEED, mana: () => R.mana, castTime: 0.85, range: 0, aim: { shape: "self", radius: R.radius },
      fire(world, unit) {
        unit.dragonUntil = world.time + R.seconds;
        unit.windup = null;
        world.events.push({ type: "dragon", unit: unit.id, seconds: R.seconds });
        later(world, 0.4, (w) => breathe(w, unit, lastRank(unit.level)));
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "spirit", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit: (w, u) => hurt(w, unit, u, unit.damage, false, "physical", "attack"),
    });
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time;
    if (target.kind !== "champion") return unit.mana > unit.maxMana * 0.5 && d < 9.5 ? (ready("q") ? "q" : "e") : null;
    const pack = world.units.some((u) => u.kind === "champion" && u.team === target.team && u !== target && !u.dead && dist(u.pos, target.pos) < 6);
    if (ready("w") && d < 8 && unit.hp < unit.maxHp * 0.9) return "w";
    if (ready("r") && unit.level >= 3 && unit.mana >= 100 && d < 8 && unit.hp > unit.maxHp * 0.6 && !ready("q") && target.hp < target.maxHp * (pack ? 0.55 : 0.75)) return "r";
    if (ready("e") && d < 10) return "e";
    return d < Q.range - 0.5 ? "q" : null;
  },
};
