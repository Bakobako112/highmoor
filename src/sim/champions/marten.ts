import type { Champion } from ".";
import { byId, canSee, dash, enemiesOf, hurt, interrupt, later, near, slow, wasTurned } from "../combat";
import { clampTo, direction, dist, keepInside, STONES } from "../map";
import type { Unit, Vec, World } from "../types";
import { bonusDamage } from "./bonus";
import { byLevel, far, lastRank, n, rank } from "./numbers";

// every number of his is up here
export const INSTINCT = { alone: far(600), seconds: 5, speed: 0.15, attack: 0.25, reach: far(75), pounce: [30, 110], more: 0.5, slow: 0.3, slowFor: 1, leap: far(400), rush: 0.4, rushFor: 2.5, back: 0.5 };
const Q = { wait: [9, 8.5, 8, 7.5, 7], first: [30, 50, 70, 90, 110], firstMore: 0.5, second: [45, 75, 105, 135, 165], secondMore: 0.7, reach: far(275), wide: 1.7, gap: 0.24, attack: 0.3, attackFor: 3, window: 3, leap: far(420), land: [40, 65, 90, 115, 140], landMore: 0.6, around: far(150), alone: 1.6 };
export const STALK = { wait: [16, 15, 14, 13, 12], seconds: 3, speed: [0.35, 0.4, 0.45, 0.5, 0.55], heather: 1, most: 2, behindStone: 1.8, reach: far(230), hit: [40, 65, 90, 115, 140], more: 0.6, stacks: 2, cripple: 0.4, crippleFor: 1.25 };
const E = { wait: [15, 14, 13, 12, 11], leap: far(600), wallLeap: far(780), speed: 21, cling: 2.5, hops: 3, hit: [50, 80, 110, 140, 170], more: 0.6, shove: far(120) };
export const HUNT = { wait: [90, 80, 70], range: far(1200), seconds: [6, 7, 8], speed: [0.4, 0.5, 0.6], attack: [0.3, 0.4, 0.5], faster: 0.5, leap: 1.6, sight: far(520), every: 1, claw: [12, 20, 28], clawMore: 0.12, claws: 5, last: [100, 165, 230], lastMore: 0.7, missing: [0.16, 0.2, 0.24], away: 1, window: 6, part: 0.6 };

const theirs = (world: World, unit: Unit) => enemiesOf(world, unit).filter((u) => u.kind === "champion");
/** No friend of theirs anywhere near. */
export const alone = (world: World, target: Unit) => !world.units.some((u) => u.kind === "champion" && u !== target && u.team === target.team && !u.dead && dist(u.pos, target.pos) <= INSTINCT.alone);
export const hunting = (world: World, unit: Unit) => (unit.prowl && unit.prowl.until > world.time ? unit.prowl : null);
/** Marked, and still on their own. */
export const isQuarry = (world: World, unit: Unit, target: Unit) => unit.hunted.target === target.id && unit.hunted.marked > world.time && target.kind === "champion" && alone(world, target);

const towards = (unit: Unit, target: Unit) => { const d = direction(unit.pos, target.pos, unit.facing); return d.x * Math.cos(unit.facing) + d.z * Math.sin(unit.facing) > 0.5; };

export function chaseSpeed(world: World, unit: Unit) {
  const hunt = hunting(world, unit), prey = hunt && byId(world, hunt.prey), quarry = byId(world, unit.hunted.target);
  return (prey && !prey.dead && towards(unit, prey) ? HUNT.speed[hunt!.rank] : 0) + (quarry && !quarry.dead && towards(unit, quarry) && isQuarry(world, unit, quarry) ? INSTINCT.speed : 0);
}
export function chaseAttack(world: World, unit: Unit) {
  const hunt = hunting(world, unit), target = unit.order.type === "attack" ? byId(world, unit.order.target) : undefined;
  return (hunt ? HUNT.attack[hunt.rank] : 0) + (target && isQuarry(world, unit, target) ? INSTINCT.attack : 0);
}
export const chaseReach = (world: World, unit: Unit, target: Unit) => (isQuarry(world, unit, target) ? INSTINCT.reach : 0) + (unit.stalk > world.time ? STALK.reach : 0);

/** Called whenever he hurts a champion. */
export function smell(world: World, unit: Unit, target: Unit) {
  if (unit.hunted.target !== target.id) unit.hunted = { target: target.id, count: 0, until: 0, marked: 0 };
  if (!alone(world, target)) return;
  if (unit.hunted.marked <= world.time) world.events.push({ type: "scent", unit: unit.id, target: target.id });
  unit.hunted.marked = world.time + INSTINCT.seconds;
}

/** Hunt stacks. The third one makes him jump. */
function stack(world: World, unit: Unit, target: Unit, count: number) {
  if (target.kind !== "champion" || target.dead || wasTurned(world, target)) return;
  if (unit.hunted.target !== target.id) unit.hunted = { target: target.id, count: 0, until: 0, marked: 0 };
  const h = unit.hunted;
  h.count = (h.until > world.time ? h.count : 0) + count;
  h.until = world.time + INSTINCT.seconds;
  if (h.count < 3) return;
  h.count = 0;
  later(world, 0.12, (w) => {
    const d = dist(unit.pos, target.pos);
    if (unit.dead || target.dead || d > INSTINCT.leap + target.radius) return;
    w.events.push({ type: "pounce", unit: unit.id, target: target.id });
    if (unit.awayUntil <= w.time && !unit.cling) beside(w, unit, target, 24);
    hurt(w, unit, target, byLevel(INSTINCT.pounce[0], INSTINCT.pounce[1], unit.level) + bonusDamage(unit) * INSTINCT.more, true);
    slow(w, target, INSTINCT.slow, INSTINCT.slowFor);
  });
}

/** Jumps right next to somebody. */
function beside(world: World, unit: Unit, target: Unit, speed: number) {
  const gap = dist(unit.pos, target.pos) - unit.radius - target.radius - 0.15;
  if (gap > 0.3) dash(world, unit, clampTo(unit.pos, target.pos, gap), speed);
}

const isBehind = (unit: Unit, target: Unit) => { const d = direction(target.pos, unit.pos); return d.x * Math.cos(target.facing) + d.z * Math.sin(target.facing) < -0.3; };

/** A stone he would reach on this jump, if there is one. */
export function wallAt(from: Vec, to: Vec, skip = -1) {
  const length = dist(from, to), d = direction(from, to);
  let best = -1, bestD = Infinity;
  STONES.forEach((s, i) => {
    if (i === skip) return;
    const t = Math.min(length, Math.max(0, (s.x - from.x) * d.x + (s.z - from.z) * d.z)), beside_ = dist(s, { x: from.x + d.x * t, z: from.z + d.z * t }), aimed = dist(s, to);
    if ((beside_ <= s.r + 0.35 || aimed <= s.r + 1.7) && aimed < bestD) { best = i; bestD = aimed; }
  });
  return best;
}

function leap(world: World, unit: Unit, aim: Vec, from: Unit["cling"]) {
  const k = rank(unit.level), hops = from ? from.hops + 1 : 0, quick = hunting(world, unit) ? HUNT.leap : 1;
  let to = clampTo(unit.pos, aim, from ? E.wallLeap : E.leap);
  const wall = hops < E.hops ? wallAt(unit.pos, to, from?.stone) : -1;
  if (wall >= 0) { const s = STONES[wall], d = direction(s, unit.pos); to = { x: s.x + d.x * (s.r + unit.radius), z: s.z + d.z * (s.r + unit.radius) }; }
  unit.cling = null;
  unit.windup = null;
  const start = { ...unit.pos }, way = direction(start, to, unit.facing), seconds = dist(start, to) / (E.speed * quick);
  unit.facing = Math.atan2(way.z, way.x);
  dash(world, unit, to, E.speed * quick);
  if (!unit.dash) return;
  const mine = unit.dash;
  world.events.push({ type: "leap", unit: unit.id, to, wall: wall >= 0, seconds });
  // off a wall he is a weapon
  if (from) for (let t = 1 / 30; t < seconds + 0.05; t += 1 / 30) later(world, t, (w) => {
    if (unit.dead || unit.dash !== mine) return;
    const u = theirs(w, unit).filter((x) => dist(x.pos, unit.pos) <= unit.radius + x.radius + 0.45).sort((a, b) => dist(a.pos, unit.pos) - dist(b.pos, unit.pos))[0];
    if (!u) return;
    unit.dash = null;
    w.events.push({ type: "slam", unit: unit.id, target: u.id });
    hurt(w, unit, u, E.hit[k] + bonusDamage(unit) * E.more, true, "physical", "basic");
    if (u.dead || wasTurned(w, u)) return;
    interrupt(w, u);
    if (u.steadyUntil <= w.time) dash(w, u, { x: u.pos.x + way.x * E.shove, z: u.pos.z + way.z * E.shove }, 11);
    stack(w, unit, u, 1);
    unit.order = { type: "attack", target: u.id };
  });
  if (wall >= 0) later(world, seconds + 0.02, (w) => {
    const s = STONES[wall];
    if (unit.dead || unit.stunUntil > w.time || dist(unit.pos, s) > s.r + unit.radius + 0.6) return;
    unit.cling = { stone: wall, angle: Math.atan2(unit.pos.z - s.z, unit.pos.x - s.x), until: w.time + E.cling, hops };
    unit.order = { type: "idle" };
    w.events.push({ type: "cling", unit: unit.id });
  });
}

/** Everything he does that is not a key press. */
export function prowl(world: World, unit: Unit, dt: number, wasIn: number) {
  if (unit.dead) return;
  // heather keeps him hidden a little longer
  if (unit.hiddenUntil > world.time && unit.brush >= 0 && wasIn < 0 && unit.deeper < STALK.most) {
    unit.deeper++;
    for (const key of ["hiddenUntil", "stalk"] as const) unit[key] += STALK.heather;
    unit.haste = { ...unit.haste, until: unit.haste.until + STALK.heather };
    world.events.push({ type: "deeper", unit: unit.id });
  }
  const hunt = hunting(world, unit);
  if (!hunt) return;
  const prey = byId(world, hunt.prey);
  if (!prey || prey.dead) { hunt.until = 0; return; }
  for (const key of ["q", "w", "e"] as const) unit.cooldowns[key] -= dt * HUNT.faster;
  prey.dimUntil = world.time + 0.3;
  prey.dimTo = HUNT.sight;
  if (world.time >= hunt.ping) { hunt.ping = world.time + HUNT.every; world.events.push({ type: "footprint", unit: unit.id, target: prey.id }); }
  if (!hunt.done && !unit.dash && !unit.casting && !unit.cling && unit.stunUntil <= world.time && unit.awayUntil <= world.time && prey.awayUntil <= world.time && dist(unit.pos, prey.pos) <= unit.radius + prey.radius + 1.6) flurry(world, unit, prey, hunt.rank);
}

/** He is on them, and nobody can touch him. */
function flurry(world: World, unit: Unit, prey: Unit, k: number) {
  unit.prowl!.done = true;
  unit.awayUntil = world.time + HUNT.away;
  unit.hiddenUntil = 0;
  unit.windup = null;
  world.events.push({ type: "flurry", unit: unit.id, target: prey.id, seconds: HUNT.away });
  for (let i = 0; i <= HUNT.claws; i++) later(world, 0.1 + (i / HUNT.claws) * (HUNT.away - 0.18), (w) => {
    if (unit.dead) return;
    if (prey.dead) { unit.awayUntil = Math.min(unit.awayUntil, w.time); return; }
    // from the left, from the right, from behind
    const a = Math.atan2(unit.pos.z - prey.pos.z, unit.pos.x - prey.pos.x) + (i % 2 ? 2.2 : -1.9), r = unit.radius + prey.radius + 0.1;
    unit.pos = { x: prey.pos.x + Math.cos(a) * r, z: prey.pos.z + Math.sin(a) * r };
    keepInside(unit.pos, unit.radius);
    unit.facing = Math.atan2(prey.pos.z - unit.pos.z, prey.pos.x - unit.pos.x);
    const last = i === HUNT.claws;
    w.events.push({ type: "claw", unit: unit.id, target: prey.id, last });
    hurt(w, unit, prey, last ? HUNT.last[k] + bonusDamage(unit) * HUNT.lastMore + (prey.maxHp - prey.hp) * HUNT.missing[k] : HUNT.claw[k] + bonusDamage(unit) * HUNT.clawMore, last, "physical", "ult");
    if (last && !prey.dead) unit.order = { type: "attack", target: prey.id };
  });
}

/** He brought somebody down. */
export function caught(world: World, unit: Unit, target: Unit) {
  const p = unit.prowl;
  if (p && p.prey === target.id && p.until > world.time && !p.used) {
    p.again = world.time + HUNT.window;
    world.events.push({ type: "continues", unit: unit.id });
  }
  if (unit.hunted.target !== target.id && p?.prey !== target.id) return;
  for (const key of ["q", "w", "e"] as const) unit.cooldowns[key] = world.time + Math.max(0, unit.cooldowns[key] - world.time) * (1 - INSTINCT.back);
  unit.haste = { amount: Math.max(INSTINCT.rush, unit.haste.until > world.time ? unit.haste.amount : 0), until: Math.max(unit.haste.until, world.time + INSTINCT.rushFor) };
  unit.hunted = { target: 0, count: 0, until: 0, marked: 0 };
}

function chase(world: World, unit: Unit, aim: Vec, part: number, used: boolean) {
  const k = lastRank(unit.level), prey = theirs(world, unit).filter((u) => dist(u.pos, unit.pos) <= HUNT.range + u.radius).sort((a, b) => dist(a.pos, aim) - dist(b.pos, aim))[0];
  if (!prey) return false;
  unit.prowl = { prey: prey.id, rank: k, until: world.time + HUNT.seconds[k] * part, ping: world.time, done: false, again: 0, used };
  world.events.push({ type: "hunt", unit: unit.id, target: prey.id, seconds: HUNT.seconds[k] * part });
  return true;
}

export const marten: Champion = {
  id: "marten",
  name: "Marten",
  title: "The Midnight Hunter",
  kind: "monster",
  role: "Assassin",
  splash: "art/marten/splash.webp",
  lore: [
    "The marten folk lived in the high trees long before anyone built a road under them. They took what they needed, and they never took from a camp with two lanterns lit.",
    "Then the hunters came with traps, and hung a tail over every tavern door. Marten counted the doors. He has been to all of them since.",
    "He keeps one old rule: never two at once. So he sits on a stone, high up in the dark, and waits for somebody to say they'll only be a minute.",
  ],
  stats: { maxHp: 750, damage: 71, range: 2.2, attackEvery: 1.25, speed: 6.7, armor: 38, magicResist: 36, hpRegen: 8, radius: 0.75, ranged: false },
  growth: { maxHp: 150, damage: 16, attackSpeed: 0.04, armor: 5, magicResist: 2.2, hpRegen: 0.8 },
  passive: { name: "Hunter's Instinct", text: "Marks champions he hurts while they are alone. He runs and hits faster against them, and every hit adds a Hunt. The third one makes him pounce. A kill gives half of his cooldowns back." },
  abilities: {
    q: {
      name: "Raking Claws",
      text: (l, _ap = 0, more = 0) => `Two slashes: ${n(Q.first[rank(l)] + more * Q.firstMore)}, then ${n(Q.second[rank(l)] + more * Q.secondMore)} and a Hunt. Both on one champion make him attack 30% faster. Press again to pounce for ${n(Q.land[rank(l)] + more * Q.landMore)}, or ${n((Q.land[rank(l)] + more * Q.landMore) * Q.alone)} on somebody alone.`,
      cooldown: (l) => Q.wait[rank(l)], castTime: 0, range: Q.reach, aim: { shape: "line", width: Q.wide * 2 },
      again: {
        ready: (world, unit) => unit.rake > world.time,
        fire(world, unit, aim) {
          unit.rake = 0;
          const k = rank(unit.level), to = clampTo(unit.pos, aim, Q.leap), d = dist(unit.pos, to);
          dash(world, unit, to, 19);
          world.events.push({ type: "leap", unit: unit.id, to, wall: false, seconds: d / 19 });
          later(world, d / 19 + 0.02, (w) => {
            if (unit.dead) return;
            w.events.push({ type: "land", unit: unit.id, key: "q", pos: { ...unit.pos }, radius: Q.around });
            for (const u of near(w, unit, unit.pos, Q.around)) hurt(w, unit, u, (Q.land[k] + bonusDamage(unit) * Q.landMore) * (u.kind === "champion" && alone(w, u) ? Q.alone : 1), true, "physical", "basic");
          });
        },
      },
      fire(world, unit, aim) {
        const k = rank(unit.level), d = direction(unit.pos, aim, unit.facing), first = new Set<number>();
        unit.hiddenUntil = 0;
        unit.rake = world.time + Q.window;
        const slash = (w: World, second: boolean) => {
          if (unit.dead || unit.stunUntil > w.time) return;
          w.events.push({ type: "rake", unit: unit.id, way: d, second });
          for (const u of near(w, unit, unit.pos, Q.reach)) {
            // in front of him, not behind
            const x = u.pos.x - unit.pos.x, z = u.pos.z - unit.pos.z, ahead = x * d.x + z * d.z, aside = Math.abs(x * d.z - z * d.x);
            if (ahead < -0.4 || aside > Q.wide + u.radius) continue;
            hurt(w, unit, u, second ? Q.second[k] + bonusDamage(unit) * Q.secondMore : Q.first[k] + bonusDamage(unit) * Q.firstMore, second, "physical", "basic");
            if (u.kind !== "champion") continue;
            if (!second) { first.add(u.id); continue; }
            stack(w, unit, u, 1);
            if (first.has(u.id)) unit.frenzy = { amount: Math.max(Q.attack, unit.frenzy.until > w.time ? unit.frenzy.amount : 0), until: w.time + Q.attackFor };
          }
        };
        slash(world, false);
        later(world, Q.gap, (w) => slash(w, true));
      },
    },
    w: {
      name: "Nightstep",
      text: (l, _ap = 0, more = 0) => `Hidden for 3 seconds and ${n(STALK.speed[rank(l)] * 100)}% faster, longer if he slips into heather, and harder to spot behind stones. His next hit is a lunge for ${n(STALK.hit[rank(l)] + more * STALK.more)} more and 2 Hunts. From behind it cripples.`,
      cooldown: (l) => STALK.wait[rank(l)], castTime: 0, range: 0, aim: { shape: "self", radius: 2 },
      fire(world, unit) {
        unit.hiddenUntil = world.time + STALK.seconds;
        unit.stalk = world.time + STALK.seconds + 1;
        unit.loudUntil = 0;
        unit.deeper = 0;
        unit.haste = { amount: Math.max(STALK.speed[rank(unit.level)], unit.haste.until > world.time ? unit.haste.amount : 0), until: world.time + STALK.seconds };
        world.events.push({ type: "nightstep", unit: unit.id });
      },
    },
    e: {
      name: "Claw the Heights",
      text: (l, _ap = 0, more = 0) => `Leaps. If there is a standing stone in the way he holds on to it for ${E.cling} seconds, climbs around it, and nobody can target him. Press again to jump further, up to ${E.hops} stones in a row. The first champion he hits from a stone takes ${n(E.hit[rank(l)] + more * E.more)}, a shove and a Hunt.`,
      cooldown: (l) => E.wait[rank(l)], castTime: 0, range: E.leap, aim: { shape: "line", width: 1.6 },
      now: (_world, unit) => (unit.cling ? { range: E.wallLeap } : {}),
      again: { ready: (_world, unit) => unit.cling !== null, fire: (world, unit, aim) => leap(world, unit, aim, unit.cling) },
      fire: (world, unit, aim) => leap(world, unit, aim, null),
    },
    r: {
      name: "Midnight Hunt",
      text: (l, _ap = 0, more = 0) => { const k = lastRank(l); return `Chooses a champion as his Prey for ${HUNT.seconds[k]} seconds. They see less and cannot hide. He runs at them ${n(HUNT.speed[k] * 100)}% faster, attacks ${n(HUNT.attack[k] * 100)}% faster and his other spells come back sooner. When he reaches them he cannot be touched while he claws them, and the last strike does ${n(HUNT.last[k] + more * HUNT.lastMore)} plus ${n(HUNT.missing[k] * 100)}% of their missing health. If they fall, the hunt goes on.`; },
      cooldown: (l) => HUNT.wait[lastRank(l)], castTime: 0, range: HUNT.range, aim: { shape: "circle", radius: 2 },
      again: { ready: (world, unit) => (unit.prowl?.again ?? 0) > world.time, fire: (world, unit, aim) => { if (!chase(world, unit, aim, HUNT.part, true)) return; } },
      fire(world, unit, aim) { if (!chase(world, unit, aim, 1, false)) unit.cooldowns.r = world.time + 0.5; },
    },
  },
  onAttack(world, unit, target) {
    const quarry = target.kind === "champion" && (isQuarry(world, unit, target) || alone(world, target));
    if (unit.stalk > world.time) {
      const k = rank(unit.level), behind = isBehind(unit, target);
      unit.stalk = 0;
      beside(world, unit, target, 26);
      world.events.push({ type: "lunge", unit: unit.id, target: target.id, behind });
      hurt(world, unit, target, unit.damage + STALK.hit[k] + bonusDamage(unit) * STALK.more, true, "physical", "attack");
      stack(world, unit, target, STALK.stacks);
      if (behind && !target.dead) slow(world, target, STALK.cripple, STALK.crippleFor);
      return;
    }
    hurt(world, unit, target, unit.damage, false, "physical", "attack");
    if (quarry) stack(world, unit, target, 1);
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time;
    if (unit.cling) return "e";
    if (target.kind !== "champion") return ready("q") && d < Q.reach ? "q" : null;
    if ((unit.prowl?.again ?? 0) > world.time) return "r";
    if (unit.rake > world.time && d > 1.8 && d < Q.leap + 1.5) return "q";
    const easy = alone(world, target) || target.hp < target.maxHp * 0.55;
    if (ready("r") && unit.level >= 3 && d < HUNT.range && easy && unit.hp > unit.maxHp * 0.35) return "r";
    if (ready("w") && d > 3.5 && d < 13 && unit.hp > unit.maxHp * 0.35) return "w";
    if (ready("q") && d < Q.reach + 0.3) return "q";
    if (ready("e") && d > 3.5 && d < 16 && easy && unit.stalk <= world.time) return "e";
    return null;
  },
  // jumps to a stone first, if that brings him closer
  point(world, unit, target, key) {
    if (key !== "e" || unit.cling) return null;
    const s = STONES.filter((x) => dist(x, unit.pos) < E.leap + x.r && dist(x, unit.pos) > 2 && dist(x, target.pos) < E.wallLeap - 1).sort((a, b) => dist(a, target.pos) - dist(b, target.pos))[0];
    return s && canSee(world, unit, target) ? { x: s.x, z: s.z } : null;
  },
};
