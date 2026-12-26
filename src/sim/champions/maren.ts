import type { Champion } from ".";
import { dash, hurt, later, near, slow } from "../combat";
import { clampTo, direction, dist } from "../map";
import type { Unit, World } from "../types";

const flask = (level: number) => 55 + level * 20;
const patch = (level: number) => 16 + level * 6;
const kindling = (level: number) => 18 + level * 7;
const lamps = (level: number) => 75 + level * 24;

function ignite(world: World, unit: Unit, target: Unit) {
  if (target.dead || target.kind === "watchfire") return;
  target.burn = { source: unit.id, perSecond: 6 + unit.level * 2, until: world.time + 3 };
}

export const maren: Champion = {
  id: "maren",
  name: "Maren",
  title: "The Lamplighter",
  kind: "human",
  role: "Marksman",
  lore: [
    "Every evening Maren walked the moor road and lit its hundred lamps, and every traveller got home.",
    "The night the valley fell, she was still ten lamps from the end. She has counted them every night since. Ten.",
    "Now she carries the fire herself. Where Maren walks there is a road, and whatever hides beside it had better move.",
  ],
  stats: { maxHp: 690, damage: 65, range: 8, attackEvery: 1.3, speed: 6.3, armor: 24, magicResist: 30, hpRegen: 5.2, radius: 0.75, ranged: true },
  growth: { maxHp: 102, damage: 4, armor: 4, magicResist: 1.3, hpRegen: 1.2 },
  perGold: { damage: 5.1, ap: 8, maxHp: 12 },
  passive: { name: "Kindling", text: "Maren's abilities set enemies alight. Her next hit on a burning enemy bursts for extra damage and makes her faster for a moment." },
  abilities: {
    q: {
      name: "Oil and Glass",
      text: (l, ap = 0) => `Throws a flask that bursts for ${Math.round(flask(l) + ap * 0.5)} damage and leaves burning ground.`,
      cooldown: (l) => 8 - l * 0.3, castTime: 0.15, range: 11, aim: { shape: "circle", radius: 2.8 },
      fire(world, unit, aim) {
        const to = clampTo(unit.pos, aim, 11);
        const time = 0.3 + dist(unit.pos, to) * 0.03;
        world.events.push({ type: "flask", from: { ...unit.pos }, to, time });
        later(world, time, (w) => {
          w.events.push({ type: "land", unit: unit.id, key: "q", pos: to, radius: 2.8 });
          for (const u of near(w, unit, to, 2.8)) { hurt(w, unit, u, flask(unit.level) + unit.ap * 0.5, true, "magic", "basic"); ignite(w, unit, u); }
          w.patches.push({ id: w.nextId++, team: unit.team, owner: unit.id, pos: to, radius: 2.8, until: w.time + 2.6, perSecond: patch(unit.level) });
        });
      },
    },
    w: {
      name: "Trim the Wick",
      text: () => "Maren turns her lamp down and slips away, 45% faster for 1.8 seconds. Her next hit is ready at once.",
      cooldown: (l) => 14 - l * 0.4, castTime: 0, range: 0, aim: { shape: "self", radius: 1.6 },
      fire(world, unit) {
        unit.haste = { amount: 0.45, until: world.time + 1.8 };
        unit.slow.until = 0;
        unit.nextAttack = world.time;
      },
    },
    e: {
      name: "Pole Vault",
      text: () => "Plants the lamp pole and vaults over the ground, setting fire to enemies where she lands.",
      cooldown: (l) => 13 - l * 0.4, castTime: 0, range: 7, aim: { shape: "circle", radius: 2.2 },
      fire(world, unit, aim) {
        const to = clampTo(unit.pos, aim, 7);
        const time = dist(unit.pos, to) / 17;
        dash(world, unit, to, 17);
        later(world, time, (w) => {
          if (unit.dead) return;
          w.events.push({ type: "land", unit: unit.id, key: "e", pos: { ...unit.pos }, radius: 2.2 });
          for (const u of near(w, unit, unit.pos, 2.2)) { hurt(w, unit, u, 30 + unit.level * 8 + unit.ap * 0.3, false, "magic", "basic"); ignite(w, unit, u); }
        });
      },
    },
    r: {
      name: "Ten More Lamps",
      text: (l, ap = 0) => `Five pairs of lamps rise along the road ahead and burst one after another. ${Math.round(lamps(l) + ap * 0.4)} damage each, and they slow.`,
      cooldown: (l) => 60 - l * 3, castTime: 0.35, range: 19, aim: { shape: "line", width: 5.2 },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing);
        const start = { ...unit.pos };
        for (let i = 0; i < 5; i++) {
          const pos = { x: start.x + d.x * (3.2 + i * 3.6), z: start.z + d.z * (3.2 + i * 3.6) };
          const wait = 0.45 + i * 0.17;
          world.events.push({ type: "lamp", pos, radius: 2.6, bursts: world.time + wait });
          later(world, wait, (w) => {
            w.events.push({ type: "land", unit: unit.id, key: "r", pos, radius: 2.6 });
            for (const u of near(w, unit, pos, 2.6)) { hurt(w, unit, u, lamps(unit.level) + unit.ap * 0.4, true, "magic", "ult"); ignite(w, unit, u); slow(w, u, 0.35, 1.5); }
          });
        }
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "ember", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit(w, u) {
        hurt(w, unit, u, unit.damage, false, "physical", "attack");
        if (!u.burn || u.dead) return;
        u.burn = null;
        hurt(w, unit, u, kindling(unit.level) + unit.ap * 0.2, true, "magic");
        unit.haste = { amount: 0.2, until: w.time + 1.2 };
      },
    });
  },
  think(_world, unit, target, d) {
    if (target.kind === "champion") {
      if (d < 4.5) return unit.cooldowns.e <= _world.time ? "e" : "w";
      if (d < 15 && target.hp < target.maxHp * 0.6) return "r";
    }
    return d < 11 ? "q" : null;
  },
};
