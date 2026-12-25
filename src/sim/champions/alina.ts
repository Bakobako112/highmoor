import type { Champion } from ".";
import { bless, gainGold, heal, hurt, later, near, resist, shield, slow } from "../combat";
import { clampTo, dist } from "../map";
import type { Unit, Vec, World } from "../types";

// her numbers are written the way they were designed, these fit them to the moor
const far = (units: number) => (units * 8) / 550;
const rank = (level: number) => Math.round(((level - 1) * 4) / 7);
const wishRank = (level: number) => (level >= 8 ? 2 : level >= 5 ? 1 : 0);
const byLevel = (low: number, high: number, level: number) => low + ((high - low) * (level - 1)) / 7;
// matches are much shorter here, so the big spell comes back sooner
const R_SPEED = 2.4;

const Q = { mana: [60, 65, 70, 75, 80], wait: [8, 7.5, 7, 6.5, 6], hit: [70, 105, 140, 175, 210], slow: [0.25, 0.3, 0.35, 0.4, 0.45], burn: [20, 30, 40, 50, 60], range: far(900), radius: far(250) };
const W = { mana: [70, 75, 80, 85, 90], wait: [15, 14, 13, 12, 11], shield: [60, 90, 120, 150, 180], heal: [20, 30, 40, 50, 60], range: far(700) };
const E = { mana: [80, 85, 90, 95, 100], wait: [17, 16, 15, 14, 13], hit: [30, 45, 60, 75, 90], heal: [15, 25, 35, 45, 55], range: far(750) };
const R = { mana: 100, wait: [180, 150, 120], hit: [15, 25, 35], gold: [40, 60, 80], health: [40, 70, 100], frenzy: [0.3, 0.4, 0.5], bewitch: [1.25, 1.5, 1.75] };
export const BETRAYAL_RANGE = far(350);

// one press of a key, so the passive can tell casts apart
type Cast = { id: number; seen: Set<number> };
const newCast = (world: World): Cast => ({ id: world.nextId++, seen: new Set() });

/** Falling Stars: runs whenever one of her own abilities hurts an enemy champion. */
function fallingStar(world: World, unit: Unit, target: Unit, cast: Cast) {
  if (target.kind !== "champion") return;
  const { mark } = target;
  if (mark && mark.by === unit.id && mark.until > world.time && mark.cast !== cast.id) {
    target.mark = null;
    hurt(world, unit, target, byLevel(20, 70, unit.level) + unit.ap * 0.15, true, "magic");
  }
  if (cast.seen.has(target.id) || target.dead) return;
  cast.seen.add(target.id);
  world.events.push({ type: "star", target: target.id, time: 0.4 });
  later(world, 0.4, (w) => {
    if (target.dead) return;
    hurt(w, unit, target, byLevel(10, 50, unit.level) + unit.ap * 0.08 + target.maxHp * byLevel(0.01, 0.03, unit.level), false, "true");
    if (!target.dead) target.mark = { by: unit.id, cast: cast.id, until: w.time + 4 };
  });
}

const friends = (world: World, unit: Unit) => world.units.filter((u) => u.kind === "champion" && u.team === unit.team && u !== unit && !u.dead);
/** Alina, plus the friend in range who is closest to the cursor. */
export function withFriend(world: World, unit: Unit, aim: Vec, range: number) {
  const friend = friends(world, unit).filter((u) => dist(u.pos, unit.pos) <= range + u.radius).sort((a, b) => dist(a.pos, aim) - dist(b.pos, aim))[0];
  return friend ? [unit, friend] : [unit];
}
const n = Math.round;

export const alina: Champion = {
  id: "alina",
  name: "Alina",
  title: "The Star Baroness",
  kind: "human",
  role: "Mage",
  splash: "art/alina/splash.webp",
  lore: [
    "Alina's family owned no land, only the sky above it. Every star over the valley was written in their ledger, with the name of whoever had wished on it.",
    "On the night of the fog every bell, lamp and prayer went up at once, and the stars could not carry them all. The observatory fell with them, and Alina fell last.",
    "Now she walks the moor paying back what the sky still owes. If you wished for something good, she has it with her. If you wished for something cruel, she has that too.",
  ],
  stats: { maxHp: 560, damage: 52, range: far(550), attackEvery: 1 / 0.625, speed: 6.1, armor: 22, magicResist: 30, hpRegen: 5.5, maxMana: 440, manaRegen: 8, radius: 0.75, ranged: true },
  growth: { maxHp: 104, maxMana: 48, hpRegen: 0.55, manaRegen: 0.8, damage: 3, attackSpeed: 0.02, armor: 4.5, magicResist: 1.3 },
  perGold: { ap: 2 },
  passive: { name: "Falling Stars", text: "When her abilities hurt an enemy champion, a star falls on them for true damage and marks them for 4 seconds. Her next ability uses up the mark for extra damage." },
  abilities: {
    q: {
      name: "Starfall Rain",
      text: (l, ap = 0) => `Stars rain on a spot for ${n(Q.hit[rank(l)] + ap * 0.6)} damage and slow by ${n(Q.slow[rank(l)] * 100)}%. Enemies then burn for ${n(Q.burn[rank(l)] + ap * 0.15)} more.`,
      cooldown: (l) => Q.wait[rank(l)], mana: (l) => Q.mana[rank(l)], castTime: 0.2, range: Q.range, aim: { shape: "circle", radius: Q.radius },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, Q.range), k = rank(unit.level), cast = newCast(world);
        world.events.push({ type: "starfall", pos, radius: Q.radius, time: 0.4 });
        later(world, 0.4, (w) => {
          w.events.push({ type: "land", unit: unit.id, key: "q", pos, radius: Q.radius });
          for (const u of near(w, unit, pos, Q.radius)) {
            hurt(w, unit, u, Q.hit[k] + unit.ap * 0.6, true, "magic", "basic");
            fallingStar(w, unit, u, cast);
            slow(w, u, Q.slow[k], 1.5);
            if (!u.dead && u.kind !== "watchfire") u.starburn = { source: unit.id, perSecond: ((Q.burn[k] + unit.ap * 0.15) / 2) * resist(u, "magic"), until: w.time + 2 };
          }
        });
      },
    },
    w: {
      name: "Star Wishes",
      text: (l, ap = 0) => `Shields Alina and a friend for ${n(W.shield[rank(l)] + ap * 0.45)}. Both get 3 wishes: hitting an enemy champion uses one and heals ${n(W.heal[rank(l)] + ap * 0.12)}.`,
      cooldown: (l) => W.wait[rank(l)], mana: (l) => W.mana[rank(l)], castTime: 0, range: W.range, aim: { shape: "friend" },
      fire(world, unit, aim) {
        const k = rank(unit.level);
        for (const u of withFriend(world, unit, aim, W.range)) {
          shield(world, u, W.shield[k] + unit.ap * 0.45, 3);
          bless(world, u, {
            name: "wish", seconds: 5, left: 3, every: 0.6, via: ["attack", "basic"],
            onHit: (w, holder) => heal(w, holder, W.heal[k] + unit.ap * 0.12),
          });
        }
      },
    },
    e: {
      name: "Three Stars",
      text: (l, ap = 0) => `Three stars circle Alina and a friend. Each hit on an enemy champion throws one for ${n(E.hit[rank(l)] + ap * 0.2)} damage and heals ${n(E.heal[rank(l)] + ap * 0.1)}. Healing over full health becomes a shield.`,
      cooldown: (l) => E.wait[rank(l)], mana: (l) => E.mana[rank(l)], castTime: 0, range: E.range, aim: { shape: "friend" },
      fire(world, unit, aim) {
        const k = rank(unit.level), cast = newCast(world);
        for (const u of withFriend(world, unit, aim, E.range)) bless(world, u, {
          name: "star", seconds: 6, left: 3, every: 0, via: ["attack", "basic"],
          onHit(w, holder, target) {
            hurt(w, holder, target, E.hit[k] + unit.ap * 0.2, true, "magic");
            if (holder === unit) fallingStar(w, unit, target, cast);
            heal(w, holder, E.heal[k] + unit.ap * 0.1, { seconds: 3 });
          },
        });
      },
    },
    r: {
      name: "Wish Upon the Stars",
      text: (l, ap = 0) => { const k = wishRank(l); return `Reaches everyone on the moor. Your side deals ${n(R.hit[k] + ap * 0.08)} extra damage for 6 seconds, and takedowns give gold and health. Enemies attack faster, but for ${R.bewitch[k]} seconds they turn on each other.`; },
      cooldown: (l) => R.wait[wishRank(l)] / R_SPEED, mana: () => R.mana, castTime: 0.5, range: 0, aim: { shape: "everyone" },
      fire(world, unit) {
        const k = wishRank(unit.level), cast = newCast(world);
        const heroes = world.units.filter((u) => u.kind === "champion" && !u.dead), ours = heroes.filter((u) => u.team === unit.team), theirs = heroes.filter((u) => u.team !== unit.team);
        for (const u of ours) bless(world, u, {
          name: "happy", seconds: 6, left: Infinity, every: 1, perTarget: true, via: ["attack", "basic", "ult"],
          onHit(w, holder, target) {
            hurt(w, holder, target, R.hit[k] + unit.ap * 0.08, false, "magic");
            if (holder === unit) fallingStar(w, unit, target, cast);
          },
          onTakedown(w, holder) {
            gainGold(holder, R.gold[k]);
            if (holder.feast.stacks < 3) { holder.feast.stacks++; holder.feast.total += R.health[k]; holder.maxHp += R.health[k]; holder.hp += R.health[k]; }
            holder.feast.until = w.time + 30;
          },
        });
        for (const u of theirs) {
          u.frenzy = { amount: R.frenzy[k], until: world.time + 6 };
          u.bewitched = { by: unit.id, until: world.time + R.bewitch[k] };
        }
        world.events.push({ type: "wishes", caster: unit.id, happy: ours.map((u) => u.id), bad: theirs.map((u) => u.id) });
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "star", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit: (w, u) => hurt(w, unit, u, unit.damage, false, "physical", "attack"),
    });
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e") => unit.cooldowns[key] <= world.time;
    if (target.kind !== "champion") return unit.mana > unit.maxMana * 0.45 && d < 12 ? "q" : null;
    const pack = friends(world, target).some((u) => dist(u.pos, target.pos) < BETRAYAL_RANGE), team = withFriend(world, unit, target.pos, W.range);
    if (unit.cooldowns.r <= world.time && unit.level >= 3 && unit.mana >= 100 && d < 12 && (pack || target.hp < target.maxHp * 0.5)) return "r";
    if (ready("w") && team.some((u) => u.hp < u.maxHp * 0.65) && d < 10) return "w";
    if (ready("e") && d < 9) return "e";
    return d < 13 ? "q" : null;
  },
};
