import type { Champion } from ".";
import { dash, hurt, near, shield, stun, wasTurned } from "../combat";
import { direction, dist, keepInside } from "../map";
import type { Unit, World } from "../types";
import { byLevel, far, lastRank, n, rank } from "./numbers";

const HUNGER = { every: 3, part: [0.02, 0.05], health: 5, wait: 15 };
const Q = { wait: [8, 7, 6, 5, 4], hit: [30, 50, 70, 90, 110], part: 0.03, seconds: 5, reach: 0.5 };
const W = { wait: [18, 17, 16, 15, 14], shield: [0.1, 0.12, 0.14, 0.16, 0.18], seconds: 4, burst: [0.04, 0.05, 0.06, 0.07, 0.08], radius: far(375) };
const E = { wait: [16, 15, 14, 13, 12], hit: [60, 95, 130, 165, 200], part: 0.04, range: far(750), speed: 18, up: 0.75, carry: far(230), wall: 1, aside: 2.4 };
const R = { wait: [140, 120, 100], seconds: 8, health: [0.15, 0.2, 0.25], back: 1, bigger: 1.28 };
export const TENACITY = 0.25;
// matches are much shorter here, so the big spell comes back sooner
const R_SPEED = 1.35;

const stats = { maxHp: 930, damage: 83, range: 2.4, attackEvery: 1.3, speed: 6.4, armor: 42, magicResist: 38, hpRegen: 10, radius: 1.1, ranged: false };
const growth = { maxHp: 200, damage: 23, attackSpeed: 0.05, armor: 5.5, magicResist: 2.7, hpRegen: 1.3 };

/** Everything over what her level gives her: items, meals, and the void itself. */
export const bonusHealth = (unit: Unit) => Math.max(0, unit.maxHp - stats.maxHp - growth.maxHp * (unit.level - 1));
export const isTitan = (world: World, unit: Unit) => unit.titan !== null && unit.titan.until > world.time;

/** Back to her normal size. The extra health goes with it. */
export function shrink(unit: Unit) {
  if (!unit.titan) return;
  unit.maxHp -= unit.titan.health;
  unit.hp = Math.min(unit.hp, unit.maxHp);
  unit.radius = unit.titan.radius;
  unit.titan = null;
}

function erupt(world: World, unit: Unit) {
  const k = unit.carapace!.rank;
  unit.carapace = null;
  world.events.push({ type: "erupt", unit: unit.id, pos: { ...unit.pos }, radius: W.radius });
  for (const u of near(world, unit, unit.pos, W.radius)) if (u.kind !== "watchfire") hurt(world, unit, u, u.maxHp * W.burst[k], true, "magic", "basic");
}

/** What happens by itself: the carapace breaks, the void lets go of her. */
export function rumble(world: World, unit: Unit) {
  if (unit.dead) return;
  if (unit.carapace && (unit.shield <= 0 || unit.carapace.until <= world.time)) erupt(world, unit);
  if (unit.titan && unit.titan.until <= world.time) { shrink(unit); world.events.push({ type: "calm", unit: unit.id }); }
}

/** One step of the charge. Whoever she catches comes with her, until something hard is in the way. */
export function ram(world: World, unit: Unit, dt: number) {
  const c = unit.charge!, stride = Math.min(c.left, E.speed * dt), to = { x: unit.pos.x + c.way.x * stride, z: unit.pos.z + c.way.z * stride };
  if (unit.stunUntil > world.time || unit.rootUntil > world.time) { unit.charge = null; return; }
  unit.pos = { ...to };
  unit.moving = true;
  c.left -= stride;
  keepInside(unit.pos, unit.radius);
  const caught = c.carry ? world.units.find((u) => u.id === c.carry && !u.dead) : undefined;
  let hard = dist(unit.pos, to) > 0.04;
  if (caught) {
    const gap = unit.radius + caught.radius, at = { x: unit.pos.x + c.way.x * gap, z: unit.pos.z + c.way.z * gap };
    caught.pos = { ...at };
    keepInside(caught.pos, caught.radius);
    hard ||= dist(caught.pos, at) > 0.04;
    if (hard) {
      stun(world, caught, Math.max(0, caught.stunUntil - world.time) + E.wall);
      world.events.push({ type: "crash", unit: unit.id, target: caught.id });
    }
  } else for (const u of near(world, unit, unit.pos, unit.radius + 0.25)) {
    if (c.hit.has(u.id)) continue;
    c.hit.add(u.id);
    if (u.kind === "lantern") {
      // out of the way
      const side = (u.pos.x - unit.pos.x) * -c.way.z + (u.pos.z - unit.pos.z) * c.way.x >= 0 ? 1 : -1;
      dash(world, u, { x: u.pos.x - c.way.z * side * E.aside, z: u.pos.z + c.way.x * side * E.aside }, 12);
      continue;
    }
    if (u.kind === "watchfire") { hard = true; continue; }
    world.events.push({ type: "ram", unit: unit.id, target: u.id });
    hurt(world, unit, u, E.hit[c.rank] + bonusHealth(unit) * E.part, true, "magic", "basic");
    if (u.dead || wasTurned(world, u) || u.steadyUntil > world.time) { c.left = 0; break; }
    stun(world, u, E.up);
    u.airUntil = world.time + E.up;
    u.dash = null;
    c.carry = u.id;
    c.left = E.carry;
    unit.order = { type: "attack", target: u.id };
    break;
  }
  if (hard || c.left <= 0) unit.charge = null;
}

export const tayra: Champion = {
  id: "tayra",
  name: "Tayra",
  title: "The Void Buffalo",
  kind: "monster",
  role: "Juggernaut",
  splash: "art/tayra/splash.webp",
  lore: [
    "The herders on the high plateau called her Vhor'Kha, the one who is never full. To the little girl who raised her on a bottle she was only ever Tayra.",
    "One winter the ground opened under the herd. She stood at the edge for nine days, and when nobody came back up, she ate the hole.",
    "It is still in there. It is still hungry, and so is she. She follows the lanterns because somewhere, once, a small one used to call her home.",
  ],
  stats,
  growth,
  passive: { name: "Insatiable Hunger", text: "Every third hit on the same enemy takes a bite: 2% to 5% of their maximum health. Biting a champion gives her 5 maximum health for good, once every 15 seconds for each of them." },
  abilities: {
    q: {
      name: "Horns of Oblivion",
      text: (l) => `Her next hit comes at once, with both horns, for ${n(Q.hit[rank(l)])} more, plus ${Q.part * 100}% of her bonus health. Nothing makes this damage smaller.`,
      cooldown: (l) => Q.wait[rank(l)], castTime: 0, range: 0, aim: { shape: "self", radius: 2.6 },
      fire(world, unit) {
        unit.horns = world.time + Q.seconds;
        unit.nextAttack = world.time;
        unit.windup = null;
      },
    },
    w: {
      name: "Unbreakable Carapace",
      text: (l) => `A shield worth ${n(W.shield[rank(l)] * 100)}% of her maximum health for 4 seconds. When it breaks or ends it explodes for ${n(W.burst[rank(l)] * 100)}% of the maximum health of everyone near her.`,
      cooldown: (l) => W.wait[rank(l)], castTime: 0, range: 0, aim: { shape: "self", radius: W.radius },
      fire(world, unit) {
        const k = rank(unit.level);
        shield(world, unit, unit.maxHp * W.shield[k], W.seconds);
        unit.carapace = { until: world.time + W.seconds, rank: k };
        world.events.push({ type: "carapace", unit: unit.id, seconds: W.seconds });
      },
    },
    e: {
      name: "Ruinous Charge",
      text: (l) => `Charges, and throws lanterns out of the way. The first champion takes ${n(E.hit[rank(l)])} plus ${E.part * 100}% of her bonus health, flies up for ${E.up} seconds and is carried along. If that ends against a stone or the edge of the moor, they are stunned for a second more.`,
      cooldown: (l) => E.wait[rank(l)], castTime: 0.2, range: E.range, aim: { shape: "line", width: 2.4 },
      fire(world, unit, aim) {
        const way = direction(unit.pos, aim, unit.facing);
        unit.facing = Math.atan2(way.z, way.x);
        unit.charge = { way, left: E.range, rank: rank(unit.level), carry: 0, hit: new Set() };
        world.events.push({ type: "charge", unit: unit.id });
      },
    },
    r: {
      name: "Extinction Event",
      text: (l) => `The void takes over for ${R.seconds} seconds. She grows, gets ${n(R.health[lastRank(l)] * 100)}% more maximum health, and stuns, roots and slows on her are 25% shorter. Nothing makes her bites smaller, and every hit on a champion brings Q back a second sooner.`,
      cooldown: (l) => R.wait[lastRank(l)] / R_SPEED, castTime: 0.3, range: 0, aim: { shape: "self", radius: 3 },
      fire(world, unit) {
        shrink(unit);
        const health = unit.maxHp * R.health[lastRank(unit.level)];
        unit.titan = { until: world.time + R.seconds, health, radius: unit.radius };
        unit.maxHp += health;
        unit.hp += health;
        unit.radius *= R.bigger;
        world.events.push({ type: "extinction", unit: unit.id, seconds: R.seconds });
      },
    },
  },
  onAttack(world, unit, target) {
    const titan = isTitan(world, unit), horns = unit.horns > world.time;
    unit.horns = 0;
    unit.chew = { target: target.id, count: unit.chew.target === target.id ? unit.chew.count + 1 : 1 };
    if (horns) world.events.push({ type: "gore", unit: unit.id, target: target.id });
    hurt(world, unit, target, unit.damage, false, "physical", "attack");
    if (horns) hurt(world, unit, target, Q.hit[rank(unit.level)] + bonusHealth(unit) * Q.part, true, "true", "basic");
    if (titan && target.kind === "champion") unit.cooldowns.q -= R.back;
    if (unit.chew.count < HUNGER.every) return;
    unit.chew.count = 0;
    if (target.kind === "watchfire") return;
    world.events.push({ type: "chomp", unit: unit.id, target: target.id });
    hurt(world, unit, target, target.maxHp * byLevel(HUNGER.part[0], HUNGER.part[1], unit.level), true, titan ? "true" : "magic");
    if (target.kind !== "champion" || (unit.meals.get(target.id) ?? 0) > world.time) return;
    unit.meals.set(target.id, world.time + HUNGER.wait);
    unit.fed += HUNGER.health;
    unit.maxHp += HUNGER.health;
    unit.hp += HUNGER.health;
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time, reach = unit.range + unit.radius + target.radius;
    // right after a hit, so the next one comes at once
    const hitting = d < reach + 0.4 && unit.nextAttack > world.time + 0.35;
    if (target.kind !== "champion") return ready("q") && hitting ? "q" : null;
    if (ready("r") && unit.level >= 3 && d < 6 && (unit.hp < unit.maxHp * 0.7 || target.hp < target.maxHp * 0.6)) return "r";
    if (ready("e") && d > 2.6 && d < E.range - 0.5 && unit.hp > unit.maxHp * 0.25) return "e";
    if (ready("w") && d < 5) return "w";
    return ready("q") && hitting ? "q" : null;
  },
};
