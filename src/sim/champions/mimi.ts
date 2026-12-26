import type { Champion } from ".";
import { heal, hurt, later, shield } from "../combat";
import { direction, dist } from "../map";
import type { Unit, World } from "../types";
import { byLevel, far, lastRank, n, rank } from "./numbers";

const PASSIVE = { hit: [20, 80], ad: 0.3, more: [10, 30], moreAd: 0.1, seconds: 3 };
const Q = { mana: [50, 55, 60, 65, 70], wait: [7, 6.5, 6, 5.5, 5], hit: [70, 105, 140, 175, 210], ad: 0.7, range: far(1000), radius: 0.95 };
const W = { mana: 60, wait: [24, 21, 18, 15, 12], seconds: 3 };
const E = { mana: 40, wait: [18, 16, 14, 12, 10], faster: [0.25, 0.35, 0.45, 0.55, 0.65], seconds: 4 };
const R = { mana: 100, wait: [120, 100, 80], shield: [80, 120, 160], ad: 0.4, heal: [0.02, 0.03, 0.04], seconds: 5, bite: [10, 15, 20], biteAd: 0.08 };
// matches are much shorter here, so she falls asleep sooner
const R_SPEED = 1.35;

export const PETS = 6;
export const PET = { reach: far(520), speed: 11, every: 1, stun: 1, again: 2 };

const stats = { maxHp: 745, damage: 74, range: far(550), attackEvery: 1.25, speed: 6.2, armor: 32, magicResist: 30, hpRegen: 5.5, maxMana: 380, manaRegen: 9, radius: 0.7, ranged: true };
const growth = { maxHp: 139, maxMana: 42, hpRegen: 0.6, manaRegen: 0.8, damage: 21, attackSpeed: 0.04, armor: 4.5, magicResist: 1.3 };
/** Attack damage from items, on top of what she has at this level. */
const bonus = (unit: Unit) => Math.max(0, unit.damage - stats.damage - growth.damage * (unit.level - 1));
export const petBite = (unit: Unit) => R.bite[lastRank(unit.level)] + unit.damage * R.biteAd;

/** She wakes up a little healthier: part of what is missing comes back every second. */
function dream(world: World, unit: Unit, k: number, times: number) {
  if (unit.dead || times === 0) return;
  const missing = unit.maxHp - unit.hp;
  if (missing > 0) heal(world, unit, missing * R.heal[k]);
  later(world, 1, (w) => dream(w, unit, k, times - 1));
}

export const mimi: Champion = {
  id: "mimi",
  name: "Mimi",
  title: "The Dreamy Gunner",
  kind: "human",
  role: "Marksman",
  splash: "art/mimi/splash.webp",
  splashShift: true,
  splashAt: 73,
  lore: [
    "Mimi Mayhem has never been fully awake. She built her cannon in her sleep, out of a church organ, a music box and every collar she could find.",
    "It doesn't fire bullets. It fires whatever she was dreaming about, and Mimi only ever dreams about cats and dogs.",
    "The fog brought bad dreams to everyone else on the moor. Hers got bigger, learned to bark, and started following her around.",
  ],
  stats,
  growth,
  passive: { name: "Oops, That Hurt!", text: "Every third attack on the same enemy does extra magic damage and leaves them Vulnerable for 3 seconds. Her attacks do true damage on top while that lasts, and each one starts the 3 seconds again." },
  abilities: {
    q: {
      name: "Kitten Cannon",
      text: (l, _ap = 0, ad = 0) => `Fires a gigantic kitten paw. The first enemy it bumps into takes ${n(Q.hit[rank(l)] + ad * Q.ad)} damage.`,
      cooldown: (l) => Q.wait[rank(l)], mana: (l) => Q.mana[rank(l)], castTime: 0.25, range: Q.range, aim: { shape: "line", width: Q.radius * 2 },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing);
        world.projectiles.push({
          id: world.nextId++, look: "paw", team: unit.team, owner: unit.id, pos: { x: unit.pos.x + d.x, z: unit.pos.z + d.z }, vel: { x: d.x * 19, z: d.z * 19 },
          radius: Q.radius, left: Q.range - 1, target: null, hit: new Set(), single: true,
          onHit(w, u) {
            w.events.push({ type: "pawed", target: u.id });
            hurt(w, unit, u, Q.hit[rank(unit.level)] + bonus(unit) * Q.ad, true, "magic", "basic");
          },
        });
      },
    },
    w: {
      name: "Rainbow Ruff!",
      text: () => `For ${W.seconds} seconds the next enemy spell does nothing to her. A copy of it runs back to whoever cast it, 70% as strong.`,
      cooldown: (l) => W.wait[rank(l)], mana: () => W.mana, castTime: 0, range: 0, aim: { shape: "self", radius: 1.7 },
      fire(world, unit) { unit.ruffUntil = world.time + W.seconds; },
    },
    e: {
      name: "Pawsitive Overdrive",
      text: (l) => `Her cannon goes wild. She attacks ${n(E.faster[rank(l)] * 100)}% faster for ${E.seconds} seconds.`,
      cooldown: (l) => E.wait[rank(l)], mana: () => E.mana, castTime: 0, range: 0, aim: { shape: "self", radius: 1.6 },
      fire(world, unit) { unit.overdrive = { amount: E.faster[rank(unit.level)], until: world.time + E.seconds }; },
    },
    r: {
      name: "Lucid Pawdream",
      text: (l, _ap = 0, ad = 0) => { const k = lastRank(l); return `Six dream cats and dogs jump out for ${R.seconds} seconds. They bite whoever is near and stun for a second. Mimi gets a ${n(R.shield[k] + ad * R.ad)} shield and heals ${n(R.heal[k] * 100)}% of her missing health a second.`; },
      cooldown: (l) => R.wait[lastRank(l)] / R_SPEED, mana: () => R.mana, castTime: 0.4, range: 0, aim: { shape: "self", radius: PET.reach },
      fire(world, unit) {
        const k = lastRank(unit.level);
        unit.dreamUntil = world.time + R.seconds;
        shield(world, unit, R.shield[k] + bonus(unit) * R.ad, R.seconds);
        world.events.push({ type: "dream", unit: unit.id, seconds: R.seconds, radius: PET.reach });
        for (let i = 0; i < PETS; i++) {
          const a = (i / PETS) * Math.PI * 2;
          world.pets.push({ id: world.nextId++, owner: unit.id, kind: i % 2 ? "dog" : "cat", look: i, pos: { x: unit.pos.x + Math.cos(a) * 1.4, z: unit.pos.z + Math.sin(a) * 1.4 }, facing: a, running: true, target: null, nextBite: world.time + 0.3 + i * 0.12, bitAt: -9, until: world.time + R.seconds });
        }
        later(world, 1, (w) => dream(w, unit, k, R.seconds));
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "pawshot", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 }, speed: 24,
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit(w, u) {
        if (u.kind === "watchfire") return hurt(w, unit, u, unit.damage, false, "physical", "attack");
        const count = unit.paws.target === u.id ? unit.paws.count + 1 : 1, third = count >= 3;
        unit.paws = { target: u.id, count: third ? 0 : count };
        hurt(w, unit, u, unit.damage, third, "physical", "attack");
        if (u.dead) return;
        if (third) {
          hurt(w, unit, u, byLevel(PASSIVE.hit[0], PASSIVE.hit[1], unit.level) + unit.damage * PASSIVE.ad, true, "magic");
          if (u.dead) return;
          w.events.push({ type: "oops", target: u.id });
          u.vulnerable = { by: unit.id, until: w.time + PASSIVE.seconds };
        } else if (u.vulnerable?.by === unit.id && u.vulnerable.until > w.time) {
          u.vulnerable.until = w.time + PASSIVE.seconds;
          hurt(w, unit, u, byLevel(PASSIVE.more[0], PASSIVE.more[1], unit.level) + unit.damage * PASSIVE.moreAd, false, "true");
        }
      },
    });
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time;
    if (target.kind !== "champion") return unit.mana > unit.maxMana * 0.6 && d < 9 ? "q" : null;
    // somebody is about to cast, or a spell is already on its way
    const danger = world.units.some((u) => u.kind === "champion" && u.team !== unit.team && !u.dead && u.casting !== null && dist(u.pos, unit.pos) < 16)
      || world.projectiles.some((p) => p.team !== unit.team && p.target === null && dist(p.pos, unit.pos) < 6 && (unit.pos.x - p.pos.x) * p.vel.x + (unit.pos.z - p.pos.z) * p.vel.z > 0);
    if (ready("w") && danger) return "w";
    if (ready("r") && unit.level >= 3 && unit.mana >= R.mana && d < PET.reach - 1 && (target.hp < target.maxHp * 0.7 || unit.hp < unit.maxHp * 0.5)) return "r";
    if (ready("e") && d < unit.range + 1) return "e";
    return d < Q.range - 1.5 ? "q" : null;
  },
};
