import { dist } from "./map";
import type { Blessing, DamageKind, Growth, Unit, Vec, Via, World } from "./types";

export const MAX_LEVEL = 8;
export const R_LEVEL = 3;
export const xpFor = (level: number) => 70 + level * 45;

export const byId = (world: World, id: number) => world.units.find((u) => u.id === id);
export const enemiesOf = (world: World, unit: { team: number }) => world.units.filter((u) => !u.dead && u.team !== unit.team);
export const near = (world: World, unit: { team: number }, pos: Vec, radius: number) =>
  enemiesOf(world, unit).filter((u) => dist(u.pos, pos) <= radius + u.radius);

// a hidden champion is only seen up close, a dimmed one only sees what is close
export const HIDE_RANGE = 4;
export const DIM_SIGHT = 5;
export const canSee = (world: World, unit: { pos: Vec }, target: Unit) => target.hiddenUntil <= world.time || dist(unit.pos, target.pos) <= HIDE_RANGE + target.radius;

export function later(world: World, seconds: number, run: (world: World) => void) {
  world.timers.push({ at: world.time + seconds, run });
}

export function slow(world: World, unit: Unit, amount: number, seconds: number) {
  if (unit.kind === "watchfire" || unit.steadyUntil > world.time) return;
  const current = unit.slow.until > world.time ? unit.slow.amount : 0;
  unit.slow = { amount: Math.max(current, amount), until: Math.max(unit.slow.until, world.time + seconds) };
}

export function stun(world: World, unit: Unit, seconds: number) {
  if (unit.kind === "watchfire") return;
  unit.stunUntil = Math.max(unit.stunUntil, world.time + seconds);
  unit.casting = null;
  unit.windup = null;
}

export function shield(world: World, unit: Unit, amount: number, seconds: number) {
  unit.shield = (unit.shieldUntil > world.time ? unit.shield : 0) + amount;
  unit.shieldUntil = Math.max(unit.shieldUntil, world.time + seconds);
}

export function heal(world: World, unit: Unit, amount: number, spare?: { seconds: number }) {
  if (unit.dead) return;
  const used = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += used;
  world.events.push({ type: "heal", target: unit.id, amount: Math.round(amount) });
  if (spare && amount > used) shield(world, unit, amount - used, spare.seconds);
}

export function bless(world: World, unit: Unit, b: Omit<Blessing, "until" | "ready"> & { seconds: number }) {
  const { seconds, ...rest } = b;
  unit.blessings = unit.blessings.filter((x) => x.name !== b.name);
  unit.blessings.push({ ...rest, until: world.time + seconds, ready: new Map() });
  world.events.push({ type: "blessed", unit: unit.id, name: b.name, seconds });
}

export function dash(world: World, unit: Unit, to: Vec, speed: number) {
  const d = dist(unit.pos, to);
  if (d < 0.05 || unit.kind === "watchfire") return;
  unit.dash = { vx: ((to.x - unit.pos.x) / d) * speed, vz: ((to.z - unit.pos.z) / d) * speed, until: world.time + d / speed };
}

export const resist = (target: Unit, kind: DamageKind) => (kind === "true" ? 1 : 100 / (100 + (kind === "magic" ? target.magicResist : target.armor)));

export function hurt(world: World, source: Unit, target: Unit, amount: number, big = false, kind: DamageKind = "physical", via: Via = "extra") {
  if (target.dead || world.winner !== null) return;
  let left = amount * resist(target, kind);
  if (target.kind === "watchfire") {
    // the fire is hard to put out without lanterns next to it
    const helped = world.units.some((u) => u.kind === "lantern" && !u.dead && u.team !== target.team && dist(u.pos, target.pos) < 10);
    left *= helped ? 0.8 : 0.25;
  }
  if (source.kind === "champion" && target.kind === "champion") {
    // hitting a friend is the fault of whoever cast the spell
    if (source.team === target.team) target.hurtBy.set(source.bewitched.by, world.time);
    else { source.lastHitChampionAt = world.time; target.hurtBy.set(source.id, world.time); }
  }
  world.events.push({ type: "damage", target: target.id, source: source.id, amount: Math.round(left), big });
  if (target.shield > 0 && target.shieldUntil > world.time) {
    const soaked = Math.min(target.shield, left);
    target.shield -= soaked;
    left -= soaked;
  }
  target.hp -= left;
  if (target.hp <= 0) die(world, target, source);
  if (via !== "extra" && target.kind === "champion" && target.team !== source.team) useBlessings(world, source, target, via);
}

function useBlessings(world: World, holder: Unit, target: Unit, via: Via) {
  for (const b of holder.blessings) {
    const key = b.perTarget ? target.id : 0;
    if (b.until <= world.time || b.left <= 0 || !b.via.includes(via) || (b.ready.get(key) ?? 0) > world.time) continue;
    b.left--;
    b.ready.set(key, world.time + b.every);
    b.onHit(world, holder, target);
  }
}

function die(world: World, unit: Unit, killer: Unit) {
  unit.hp = 0;
  unit.dead = true;
  unit.casting = unit.windup = unit.dash = unit.burn = unit.starburn = unit.mark = unit.scorch = unit.gloom = unit.eclipsed = unit.shadow = unit.dragonfire = unit.haunted = unit.guard = null;
  unit.order = { type: "idle" };
  unit.blessings = [];
  if (unit.dragonUntil > world.time) { unit.dragonUntil = 0; world.events.push({ type: "human", unit: unit.id }); }
  unit.frenzy.until = unit.bewitched.until = unit.hiddenUntil = unit.dimUntil = unit.longUntil = 0;

  // everyone who helped, latest first
  const helpers = [...unit.hurtBy].filter(([, at]) => world.time - at < 8).sort((a, b) => b[1] - a[1])
    .map(([id]) => byId(world, id)).filter((u): u is Unit => !!u && u.team !== unit.team);
  // a watchfire, a lantern or a bewitched friend may land the last hit, the champion who did the work still gets it
  if (unit.kind === "champion" && (killer.kind !== "champion" || killer.team === unit.team) && helpers[0]) killer = helpers[0];
  unit.hurtBy.clear();
  world.events.push({ type: "death", unit: unit.id, killer: killer.id });

  if (unit.kind === "watchfire") {
    world.winner = unit.team === 0 ? 1 : 0;
    world.events.push({ type: "over", winner: world.winner });
    return;
  }
  const won = killer.kind === "champion" && killer.team !== unit.team;
  if (unit.kind === "champion") {
    unit.deaths++;
    unit.respawnAt = world.time + 5 + unit.level * 1.5;
    if (won) { killer.kills++; gainGold(killer, 220); }
    for (const u of helpers) if (u !== killer) { u.assists++; gainGold(u, 110); }
    for (const u of new Set(won ? [killer, ...helpers] : helpers)) for (const b of u.blessings) if (b.until > world.time) b.onTakedown?.(world, u);
  } else if (won) { killer.lanterns++; gainGold(killer, 20); }

  const xp = unit.kind === "champion" ? 80 + unit.level * 15 : 22;
  for (const u of world.units) {
    if (u.kind !== "champion" || u.team === unit.team || u.dead || dist(u.pos, unit.pos) > 16) continue;
    // finishing it yourself is worth more
    gainXp(world, u, u === killer ? xp * 1.4 : xp);
  }
}

function grow(unit: Unit, by: Growth, times: number) {
  for (const [key, amount] of Object.entries(by) as [keyof Growth, number][]) unit[key] += amount * times;
  unit.hp += (by.maxHp ?? 0) * times;
  unit.mana += (by.maxMana ?? 0) * times;
}

// no shop yet, so gold makes a champion stronger right away
export function gainGold(unit: Unit, amount: number) {
  const before = Math.floor(unit.gold / 100);
  unit.gold += amount;
  grow(unit, unit.perGold, Math.floor(unit.gold / 100) - before);
}

export function gainXp(world: World, unit: Unit, amount: number) {
  if (unit.level >= MAX_LEVEL) return;
  unit.xp += amount;
  while (unit.level < MAX_LEVEL && unit.xp >= xpFor(unit.level)) {
    unit.xp -= xpFor(unit.level);
    unit.level++;
    grow(unit, unit.growth, 1);
    world.events.push({ type: "level", unit: unit.id });
  }
}
