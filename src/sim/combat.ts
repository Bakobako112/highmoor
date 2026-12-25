import { dist } from "./map";
import type { Unit, Vec, World } from "./types";

export const MAX_LEVEL = 8;
export const R_LEVEL = 3;
export const xpFor = (level: number) => 70 + level * 45;

export const byId = (world: World, id: number) => world.units.find((u) => u.id === id);
export const enemiesOf = (world: World, unit: { team: number }) => world.units.filter((u) => !u.dead && u.team !== unit.team);
export const near = (world: World, unit: { team: number }, pos: Vec, radius: number) =>
  enemiesOf(world, unit).filter((u) => dist(u.pos, pos) <= radius + u.radius);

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
  unit.shield = amount;
  unit.shieldUntil = world.time + seconds;
}

export function dash(world: World, unit: Unit, to: Vec, speed: number) {
  const d = dist(unit.pos, to);
  if (d < 0.05 || unit.kind === "watchfire") return;
  unit.dash = { vx: ((to.x - unit.pos.x) / d) * speed, vz: ((to.z - unit.pos.z) / d) * speed, until: world.time + d / speed };
}

export function hurt(world: World, source: Unit, target: Unit, amount: number, big = false) {
  if (target.dead || world.winner !== null) return;
  let left = amount * (100 / (100 + target.armor));
  if (target.kind === "watchfire") {
    // the fire is hard to put out without lanterns next to it
    const helped = world.units.some((u) => u.kind === "lantern" && !u.dead && u.team !== target.team && dist(u.pos, target.pos) < 10);
    left *= helped ? 0.8 : 0.25;
  }
  if (source.kind === "champion" && target.kind === "champion") {
    source.lastHitChampionAt = world.time;
    target.rival = { id: source.id, at: world.time };
  }
  world.events.push({ type: "damage", target: target.id, source: source.id, amount: Math.round(left), big });
  if (target.shield > 0 && target.shieldUntil > world.time) {
    const soaked = Math.min(target.shield, left);
    target.shield -= soaked;
    left -= soaked;
  }
  target.hp -= left;
  if (target.hp <= 0) die(world, target, source);
}

function die(world: World, unit: Unit, killer: Unit) {
  unit.hp = 0;
  unit.dead = true;
  unit.casting = unit.windup = unit.dash = unit.burn = null;
  unit.order = { type: "idle" };
  // a watchfire or lantern may land the last hit, the champion who did the work still gets it
  const helper = unit.rival && world.time - unit.rival.at < 8 ? byId(world, unit.rival.id) : undefined;
  if (unit.kind === "champion" && killer.kind !== "champion" && helper) killer = helper;
  unit.rival = null;
  world.events.push({ type: "death", unit: unit.id, killer: killer.id });

  if (unit.kind === "watchfire") {
    world.winner = killer.team;
    world.events.push({ type: "over", winner: killer.team });
    return;
  }
  if (unit.kind === "champion") {
    unit.deaths++;
    unit.respawnAt = world.time + 5 + unit.level * 1.5;
    if (killer.kind === "champion") killer.kills++;
  } else if (killer.kind === "champion") killer.lanterns++;

  const xp = unit.kind === "champion" ? 80 + unit.level * 15 : 22;
  for (const u of world.units) {
    if (u.kind !== "champion" || u.team === unit.team || u.dead || dist(u.pos, unit.pos) > 16) continue;
    // finishing it yourself is worth more
    gainXp(world, u, u === killer ? xp * 1.4 : xp);
  }
}

export function gainXp(world: World, unit: Unit, amount: number) {
  if (unit.level >= MAX_LEVEL) return;
  unit.xp += amount;
  while (unit.level < MAX_LEVEL && unit.xp >= xpFor(unit.level)) {
    unit.xp -= xpFor(unit.level);
    unit.level++;
    unit.maxHp += 70;
    unit.hp += 70;
    unit.damage += 4;
    unit.armor += 3;
    world.events.push({ type: "level", unit: unit.id });
  }
}
