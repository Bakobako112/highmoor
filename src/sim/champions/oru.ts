import type { Champion } from ".";
import { dash, hurt, interrupt, later, near, shield, slow, stun } from "../combat";
import { clampTo, direction, dist } from "../map";

const toll = (level: number) => 65 + level * 23;
const muffle = (level: number) => 80 + level * 38;
const downbeat = (level: number) => 50 + level * 20;
const last = (level: number) => 110 + level * 26;

export const oru: Champion = {
  id: "oru",
  name: "Oru",
  title: "The Last Bell",
  kind: "monster",
  role: "Tank",
  lore: [
    "Oru was cut from the mountain to guard one temple and one bell. When the fog came down, the bell rang and the valley shut its doors.",
    "One night it rang too late. By morning the valley was silent and the bell was cracked, so Oru opened its own chest and hung the bell inside.",
    "It has walked the moor ever since, listening for the next fog. It will not be late again.",
  ],
  stats: { maxHp: 880, damage: 82, range: 2.6, attackEvery: 1.45, speed: 6.2, armor: 35, magicResist: 32, hpRegen: 5.2, radius: 1.15, ranged: false },
  growth: { maxHp: 112, damage: 4, armor: 4.5, magicResist: 2, hpRegen: 1.2 },
  perGold: { maxHp: 38, damage: 1, ap: 10 },
  passive: { name: "Cracked Bell", text: "Every fourth hit rings the bell, hurting and slowing enemies close to Oru." },
  abilities: {
    q: {
      name: "Toll",
      text: (l, ap = 0) => `Sends a wave of sound in a line. ${Math.round(toll(l) + ap * 0.5)} damage to everything it passes through.`,
      cooldown: (l) => 7.5 - l * 0.25, castTime: 0.22, range: 14, aim: { shape: "line", width: 2.4 },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing);
        world.projectiles.push({
          id: world.nextId++, look: "toll", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: d.x * 19, z: d.z * 19 },
          radius: 1.2, left: 14, target: null, hit: new Set(),
          onHit: (w, target) => hurt(w, unit, target, toll(unit.level) + unit.ap * 0.5, true, "magic", "basic"),
        });
      },
    },
    w: {
      name: "Muffle",
      text: (l, ap = 0) => `Holds the bell still. Oru gains a ${Math.round(muffle(l) + ap * 0.6)} shield and cannot be slowed for 3.5 seconds.`,
      cooldown: (l) => 15 - l * 0.4, castTime: 0, range: 0, aim: { shape: "self", radius: 2 },
      fire(world, unit) {
        shield(world, unit, muffle(unit.level) + unit.ap * 0.6, 3.5);
        unit.steadyUntil = world.time + 3.5;
        unit.slow.until = 0;
      },
    },
    e: {
      name: "Downbeat",
      text: (l, ap = 0) => `Slams the ground, pulling nearby enemies in. ${Math.round(downbeat(l) + ap * 0.4)} damage and a short slow.`,
      cooldown: (l) => 11 - l * 0.35, castTime: 0.38, range: 0, aim: { shape: "self", radius: 6.8 },
      fire(world, unit) {
        world.events.push({ type: "land", unit: unit.id, key: "e", pos: { ...unit.pos }, radius: 6.8 });
        for (const u of near(world, unit, unit.pos, 6.8)) {
          hurt(world, unit, u, downbeat(unit.level) + unit.ap * 0.4, true, "magic", "basic");
          const gap = dist(u.pos, unit.pos) - unit.radius - u.radius - 0.3;
          if (gap > 0 && !u.dead) { interrupt(world, u); dash(world, u, clampTo(u.pos, unit.pos, gap), 17); }
          slow(world, u, 0.3, 1.2);
        }
      },
    },
    r: {
      name: "Late Is Never",
      text: (l, ap = 0) => `One huge ring spreads across the moor, then comes back. ${Math.round(last(l) + ap * 0.45)} damage each way. It slows going out and stuns coming home.`,
      cooldown: (l) => 62 - l * 3, castTime: 0.6, range: 0, aim: { shape: "self", radius: 17 },
      fire(world, unit) {
        world.rings.push({
          id: world.nextId++, owner: unit.id, team: unit.team, center: { ...unit.pos }, radius: 1, speed: 15, max: 17,
          returns: true, back: false, hit: new Set(),
          onHit(w, target, back) {
            hurt(w, unit, target, last(unit.level) + unit.ap * 0.45, true, "magic", "ult");
            if (back) stun(w, target, 0.9);
            else slow(w, target, 0.4, 2);
          },
        });
      },
    },
  },
  onAttack(world, unit, target) {
    hurt(world, unit, target, unit.damage, false, "physical", "attack");
    if (++unit.hits < 4) return;
    unit.hits = 0;
    world.events.push({ type: "chime", unit: unit.id });
    later(world, 0.08, (w) => {
      for (const u of near(w, unit, unit.pos, 5)) {
        hurt(w, unit, u, 24 + unit.level * 8 + unit.ap * 0.2, false, "magic");
        slow(w, u, 0.3, 1.5);
      }
    });
  },
  think(_world, unit, target, d) {
    if (target.kind === "champion") {
      if (d < 13 && (target.hp < target.maxHp * 0.55 || d < 6)) return "r";
      if (d < 6) return "e";
      if (d < 5 || unit.hp < unit.maxHp * 0.5) return "w";
    }
    return d < 12 ? "q" : null;
  },
};
