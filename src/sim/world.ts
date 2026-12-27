import { abilityNow, champion } from "./champions";
import { BETRAYAL_RANGE } from "./champions/alina";
import { DRAGON_SPEED, GUARD_MANA } from "./champions/jessie";
import { chaseAttack, chaseReach, chaseSpeed, prowl } from "./champions/marten";
import { PET, petBite } from "./champions/mimi";
import { feelMotion } from "./champions/laura";
import { ram, rumble } from "./champions/tayra";
import { FLOWER_REACH, GARDEN_SPEED } from "./champions/wanderer";
import { byId, canSee, canTarget, dash, DIM_SIGHT, enemiesOf, gainGold, gainXp, hurt, near, R_LEVEL, settle, softer, stun, wasTurned } from "./combat";
import { BELL, FOG, has, START_GOLD } from "./items";
import { direction, dist, HEARTH, HEARTH_RADIUS, heatherAt, keepInside, laneZ, STONES, WATCHFIRE } from "./map";
import { atHome } from "./shop";
import { KEYS, type Key, type Team, type Unit, type UnitKind, type Vec, type World } from "./types";

const WAVE_EVERY = 21;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeUnit(world: World, kind: UnitKind, team: Team, pos: Vec, stats: Partial<Unit>): Unit {
  const maxHp = stats.maxHp ?? 100;
  const unit: Unit = {
    id: world.nextId++, kind, team, ranged: false, pos: { ...pos }, facing: team === 0 ? 0 : Math.PI, radius: 0.6,
    maxHp, hp: maxHp, shield: 0, shieldUntil: 0, damage: 10, range: 2, attackEvery: 1.2, speed: 4, armor: 0,
    magicResist: 0, attackSpeed: 0, ap: 0, mana: stats.maxMana ?? 0, maxMana: 0, hpRegen: 0, manaRegen: 0, growth: {},
    quick: 0, usesMana: (stats.maxMana ?? 0) > 0, gold: 0, earned: 0, items: [], itemReady: {}, foxfire: null, nettleUntil: 0, crown: 0, strikes: 0, hurtAt: -99,
    order: { type: "idle" }, nextAttack: 0, windup: null, casting: null, cooldowns: { q: 0, w: 0, e: 0, r: 0 },
    slow: { amount: 0, until: 0 }, haste: { amount: 0, until: 0 }, steadyUntil: 0, stunUntil: 0, dash: null, burn: null, starburn: null,
    phase: null, scorch: null, gloom: null, eclipsed: null, dualUntil: 0, longUntil: 0, shadow: null, hiddenUntil: 0, revealedUntil: 0, dimUntil: 0, dimTo: DIM_SIGHT, brush: -1, loudUntil: 0,
    hunted: { target: 0, count: 0, until: 0, marked: 0 }, rake: 0, stalk: 0, deeper: 0, cling: null, prowl: null, awayUntil: 0,
    horns: 0, chew: { target: 0, count: 0 }, meals: new Map(), fed: 0, carapace: null, charge: null, titan: null,
    dragonfire: null, haunted: null, biteReady: 0, guard: null, dragonUntil: 0,
    fragments: { count: 0, restore: 0, ready: 0 }, garden: { power: 0, until: 0 }, diedAt: -99, paws: { target: 0, count: 0 }, overdrive: { amount: 0, until: 0 }, ruffUntil: 0, dreamUntil: 0, vulnerable: null, petStun: 0, aside: null, rootUntil: 0, airUntil: 0, gown: { until: 0, ready: 0 }, rhythm: 0, sheer: null, drag: null, crimson: null, motion: { ap: 0, powerUntil: 0, less: 0, calmUntil: 0, ready: new Map(), seen: new Map() },
    blessings: [], mark: null, frenzy: { amount: 0, until: 0 }, bewitched: { by: 0, until: 0 }, feast: { total: 0, stacks: 0, until: 0 },
    hits: 0, level: 1, xp: 0, kills: 0, deaths: 0, assists: 0, lanterns: 0, dead: false, respawnAt: 0, lastHitChampionAt: -99, hurtBy: new Map(), helpedBy: new Map(), support: false, moving: false,
    ...stats,
  };
  world.units.push(unit);
  return unit;
}

export type Side = string | string[];
const listOf = (side: Side) => (typeof side === "string" ? [side] : side);

export function createWorld(champions: [Side, Side], seed = 1): World {
  const world: World = {
    time: 0, nextId: 1, units: [], projectiles: [], rings: [], patches: [], flowers: [], pets: [], striking: null, turned: [], timers: [], events: [],
    wave: 0, nextWave: 2, winner: null, rng: seeded(seed),
  };
  for (const team of [0, 1] as Team[]) {
    const side = listOf(champions[team]);
    side.forEach((id, i) => {
      const c = champion(id), spot = { x: HEARTH[team].x, z: HEARTH[team].z + (i - (side.length - 1) / 2) * 3 };
      makeUnit(world, "champion", team, spot, { champion: id, ...c.stats, phase: c.phase ?? null, support: c.care !== undefined && !c.carry, growth: c.growth, gold: START_GOLD, earned: START_GOLD });
    });
    // a fire that two champions can reach has to last longer
    makeUnit(world, "watchfire", team, WATCHFIRE[team], { maxHp: 1100 + side.length * 1000, damage: 105, range: 9.5, attackEvery: 1.1, armor: 20, magicResist: 20, radius: 1.7, speed: 0, ranged: true });
  }
  return world;
}

export const heroesOf = (world: World, team: Team) => world.units.filter((u) => u.kind === "champion" && u.team === team);
export const heroOf = (world: World, team: Team) => heroesOf(world, team)[0];
export const fireOf = (world: World, team: Team) => world.units.find((u) => u.kind === "watchfire" && u.team === team)!;

// orders

export function moveTo(world: World, unit: Unit, to: Vec) {
  if (unit.dead || world.winner !== null) return;
  unit.order = { type: "move", to: { ...to } };
  unit.windup = null;
}

export function attack(world: World, unit: Unit, target: Unit) {
  if (unit.dead || target.dead || target.team === unit.team || world.winner !== null) return;
  if (unit.order.type === "attack" && unit.order.target === target.id) return;
  unit.order = { type: "attack", target: target.id };
}

export function stop(unit: Unit) {
  unit.order = { type: "idle" };
  unit.windup = null;
}

export const unlocked = (unit: Unit, key: Key) => key !== "r" || unit.level >= R_LEVEL;

export const costOf = (unit: Unit, key: Key) => champion(unit.champion!).abilities[key].mana?.(unit.level) ?? 0;

export const cooldownOf = (unit: Unit, key: Key) => champion(unit.champion!).abilities[key].cooldown(unit.level) / (1 + unit.quick);

const again = (world: World, unit: Unit, key: Key) => champion(unit.champion!).abilities[key].again?.ready(world, unit) ?? false;

export function canCast(world: World, unit: Unit, key: Key) {
  const paid = again(world, unit, key) || (unit.cooldowns[key] <= world.time && unit.mana >= costOf(unit, key));
  return !unit.dead && world.winner === null && unlocked(unit, key) && paid && unit.dragonUntil <= world.time && unit.stunUntil <= world.time && unit.awayUntil <= world.time && !unit.casting && !unit.dash && !unit.charge && (!unit.cling || key === "e");
}

export function cast(world: World, unit: Unit, key: Key, aim: Vec): boolean {
  if (!unit.champion || !canCast(world, unit, key)) return false;
  const ability = abilityNow(world, unit, key), mode = unit.phase ? (unit.dualUntil > world.time ? "both" as const : unit.phase) : undefined;
  if (again(world, unit, key)) {
    world.events.push({ type: "cast", unit: unit.id, key, aim: { ...aim }, mode, again: true });
    ability.again!.fire(world, unit, aim);
    return true;
  }
  unit.hiddenUntil = 0;
  unit.loudUntil = world.time + 1.2;
  unit.mana -= costOf(unit, key);
  unit.cooldowns[key] = world.time + cooldownOf(unit, key);
  if (dist(unit.pos, aim) > 0.1 && (ability.aim.shape === "line" || ability.aim.shape === "circle")) {
    const d = direction(unit.pos, aim, unit.facing);
    unit.facing = Math.atan2(d.z, d.x);
  }
  world.events.push({ type: "cast", unit: unit.id, key, aim: { ...aim }, mode });
  if (ability.castTime > 0) {
    unit.casting = { key, aim: { ...aim }, at: world.time + ability.castTime };
    unit.windup = null;
  } else ability.fire(world, unit, aim);
  return true;
}

// one tick

export function step(world: World, dt: number) {
  if (world.winner !== null) return;
  world.time += dt;
  if (world.time >= world.nextWave) spawnWave(world);

  const due = world.timers.filter((t) => t.at <= world.time);
  world.timers = world.timers.filter((t) => t.at > world.time);
  for (const t of due) { t.run(world); settle(world); }

  for (const unit of world.units) if (unit.kind === "champion") {
    const before = unit.brush;
    unit.brush = unit.dead ? -1 : heatherAt(unit.pos);
    if (unit.champion === "marten") { prowl(world, unit, dt, before); settle(world); }
    if (unit.champion === "tayra") { rumble(world, unit); settle(world); }
  }
  for (const unit of world.units) {
    if (unit.dead) { if (unit.kind === "champion" && world.time >= unit.respawnAt) respawn(world, unit); continue; }
    if (unit.kind === "lantern") lanternBrain(world, unit);
    if (unit.kind === "watchfire") fireBrain(world, unit);
    updateUnit(world, unit, dt);
    settle(world);
  }
  updateProjectiles(world, dt);
  settle(world);
  updateRings(world, dt);
  settle(world);
  updatePatches(world, dt);
  updateFlowers(world);
  updatePets(world, dt);
  for (const u of world.units) if (u.champion === "laura") feelMotion(world, u);
  pushApart(world);
  world.units = world.units.filter((u) => !u.dead || u.kind !== "lantern");
}

function spawnWave(world: World) {
  world.wave++;
  world.nextWave = world.time + WAVE_EVERY;
  world.events.push({ type: "wave" });
  const strength = 1 + world.wave * 0.06;
  for (const team of [0, 1] as Team[]) {
    const side = team === 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const thrower = i === 3;
      const x = side * (34 + i * 1.6);
      makeUnit(world, "lantern", team, { x, z: laneZ(x) + (i % 2 ? 0.8 : -0.8) }, {
        maxHp: (thrower ? 120 : 185) * strength, damage: (thrower ? 17 : 12) * strength, range: thrower ? 6.5 : 1.7,
        ranged: thrower, attackEvery: 1.3, speed: 3.6, radius: 0.5,
      });
    }
  }
}

function respawn(world: World, unit: Unit) {
  unit.dead = false;
  unit.hp = unit.maxHp;
  unit.mana = unit.maxMana;
  unit.pos = { ...HEARTH[unit.team] };
  unit.facing = unit.team === 0 ? 0 : Math.PI;
  unit.slow.until = unit.stunUntil = 0;
  world.events.push({ type: "respawn", unit: unit.id });
}

function closest(unit: { pos: Vec }, list: Unit[]): Unit | undefined {
  let best: Unit | undefined, bestD = Infinity;
  for (const u of list) { const d = dist(u.pos, unit.pos); if (d < bestD) { best = u; bestD = d; } }
  return best;
}

function lanternBrain(world: World, unit: Unit) {
  const seen = near(world, unit, unit.pos, 7.5).filter((u) => canTarget(world, unit, u));
  const target = closest(unit, seen.filter((u) => u.kind === "lantern")) ?? closest(unit, seen.filter((u) => u.kind === "watchfire")) ?? closest(unit, seen);
  if (target) { attack(world, unit, target); return; }
  const side = unit.team === 0 ? 1 : -1;
  const goal = fireOf(world, unit.team === 0 ? 1 : 0).pos;
  const x = unit.pos.x + side * 3;
  unit.order = { type: "move", to: Math.abs(unit.pos.x - goal.x) < 9 ? { ...goal } : { x, z: laneZ(x) } };
}

function fireBrain(world: World, unit: Unit) {
  const inRange = near(world, unit, unit.pos, unit.range).filter((u) => canTarget(world, unit, u));
  // protects its champion first
  const bully = inRange.find((u) => u.kind === "champion" && world.time - u.lastHitChampionAt < 1.5);
  const target = bully ?? closest(unit, inRange.filter((u) => u.kind === "lantern")) ?? closest(unit, inRange);
  if (target) attack(world, unit, target); else stop(unit);
}

export function speedOf(world: World, unit: Unit) {
  const slowed = unit.slow.until > world.time ? unit.slow.amount : 0;
  const hasted = unit.haste.until > world.time ? unit.haste.amount : 0;
  return unit.speed * (1 - slowed) * (1 + hasted + (unit.guard?.speed ?? 0) + (unit.garden.until > world.time ? GARDEN_SPEED : 0) + (unit.dragonUntil > world.time ? DRAGON_SPEED : 0) + (unit.champion === "marten" ? chaseSpeed(world, unit) : 0));
}

export function attackTime(world: World, unit: Unit) {
  const rung = world.units.some((u) => u.kind === "champion" && u.team !== unit.team && !u.dead && has(u, "bell") && dist(u.pos, unit.pos) <= BELL.range);
  return unit.attackEvery / (1 + unit.attackSpeed + (unit.frenzy.until > world.time ? unit.frenzy.amount : 0) + (unit.overdrive.until > world.time ? unit.overdrive.amount : 0) + (unit.champion === "marten" ? chaseAttack(world, unit) : 0)) / (rung ? 1 - BELL.slower : 1) / (1 - (unit.drag?.amount ?? 0));
}

/** Who a bewitched champion hits instead: the closest friend, if one is near. */
function betrayed(world: World, unit: Unit) {
  if (unit.bewitched.until <= world.time) return;
  return closest(unit, world.units.filter((u) => u.kind === "champion" && u.team === unit.team && u !== unit && !u.dead && dist(u.pos, unit.pos) <= BETRAYAL_RANGE + u.radius));
}

function updateUnit(world: World, unit: Unit, dt: number) {
  unit.moving = false;
  if (unit.guard && unit.shield <= 0) unit.guard = null;
  if (unit.guard && unit.guard.until <= world.time) {
    // it held until the end
    unit.mana += (unit.maxMana - unit.mana) * GUARD_MANA;
    unit.guard = null;
  }
  if (unit.shieldUntil <= world.time) unit.shield = 0;
  if (unit.dragonUntil && unit.dragonUntil <= world.time) {
    unit.dragonUntil = 0;
    keepInside(unit.pos, unit.radius);
    world.events.push({ type: "human", unit: unit.id });
  }
  if (unit.blessings.length) unit.blessings = unit.blessings.filter((b) => b.until > world.time && b.left > 0);
  if (unit.feast.stacks && unit.feast.until <= world.time) {
    unit.maxHp -= unit.feast.total;
    unit.hp = Math.min(unit.hp, unit.maxHp);
    unit.feast = { total: 0, stacks: 0, until: 0 };
  }
  for (const key of ["burn", "starburn", "scorch", "dragonfire", "foxfire", "crimson"] as const) {
    const fire = unit[key];
    if (!fire) continue;
    const source = byId(world, fire.source);
    if (fire.until <= world.time || !source) unit[key] = null;
    else { unit.hurtAt = world.time; unit.hp -= fire.perSecond * softer(world, unit) * dt; if (unit.hp <= 0) { unit.hp = 1; hurt(world, source, unit, 50); return; } }
  }
  if (unit.shadow && unit.shadow.until <= world.time) unit.shadow = null;
  if (unit.sheer && unit.sheer.until <= world.time) unit.sheer = null;
  if (unit.drag && unit.drag.until <= world.time) unit.drag = null;
  if (unit.kind === "champion") {
    gainXp(world, unit, dt * 1.4);
    gainGold(unit, dt * 1.6);
    const home = atHome(unit);
    if (!home) for (const s of unit.items) s.fresh = false;
    if (world.time - unit.hurtAt > FOG.calm && has(unit, "fog")) unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * FOG.share * dt);
    unit.hp = Math.min(unit.maxHp, unit.hp + dt * (home ? unit.maxHp * 0.16 : unit.hpRegen / 2));
    unit.mana = Math.min(unit.maxMana, unit.mana + dt * (home ? unit.maxMana * 0.2 : unit.manaRegen / 2));
    if (dist(unit.pos, HEARTH[unit.team === 0 ? 1 : 0]) < HEARTH_RADIUS) {
      // no camping at the other side's hearth
      hurt(world, fireOf(world, unit.team === 0 ? 1 : 0), unit, 260 * dt);
      if (unit.dead) return;
    }
  }

  if (unit.charge) { ram(world, unit, dt); return; }
  if (unit.dash) {
    unit.pos.x += unit.dash.vx * dt;
    unit.pos.z += unit.dash.vz * dt;
    keepInside(unit.pos, unit.radius);
    if (world.time >= unit.dash.until) unit.dash = null;
    return;
  }
  if (unit.awayUntil > world.time) return;
  if (unit.cling) { climb(world, unit, dt); return; }
  if (unit.stunUntil > world.time) return;
  if (unit.casting) {
    if (world.time < unit.casting.at) return;
    const { key, aim } = unit.casting;
    unit.casting = null;
    champion(unit.champion!).abilities[key].fire(world, unit, aim);
    return;
  }
  if (unit.windup) {
    if (world.time < unit.windup.at) return;
    const target = byId(world, unit.windup.target);
    unit.windup = null;
    if (target && !target.dead && canTarget(world, unit, target) && dist(unit.pos, target.pos) < unit.range + target.radius + unit.radius + 1.2 + (unit.champion === "marten" ? chaseReach(world, unit, target) : 0)) land(world, unit, target);
    return;
  }

  const order = unit.order;
  if (unit.dragonUntil > world.time && order.type === "attack") {
    // a dragon does not hit, it flies over them
    const prey = byId(world, order.target);
    if (!prey || prey.dead || !canSee(world, unit, prey)) unit.order = { type: "idle" };
    else if (dist(unit.pos, prey.pos) > 0.5) walk(world, unit, prey.pos, dt);
    return;
  }
  if (order.type === "move") walk(world, unit, order.to, dt);
  if (order.type === "attack") {
    let target = byId(world, order.target);
    if (!target || target.dead || !canTarget(world, unit, target)) { unit.order = { type: "idle" }; return; }
    if (target.kind === "champion") target = betrayed(world, unit) ?? target;
    const reach = (unit.dimUntil > world.time ? Math.min(unit.range, unit.dimTo) : unit.range) + target.radius + (unit.ranged ? 0 : unit.radius) + (unit.champion === "marten" ? chaseReach(world, unit, target) : 0);
    if (dist(unit.pos, target.pos) > reach) { if (unit.speed > 0) walk(world, unit, target.pos, dt); return; }
    face(unit, target.pos);
    if (world.time < unit.nextAttack) return;
    const every = attackTime(world, unit);
    unit.hiddenUntil = 0;
    unit.loudUntil = world.time + 1.2;
    unit.nextAttack = world.time + every;
    unit.windup = { target: target.id, at: world.time + every * 0.22 };
    world.events.push({ type: "swing", unit: unit.id });
  }
}

/** Holding on to a standing stone: he can climb around it, and falls off if somebody stuns him. */
function climb(world: World, unit: Unit, dt: number) {
  const c = unit.cling!, s = STONES[c.stone], r = s.r + unit.radius;
  if (c.until <= world.time || unit.stunUntil > world.time) { unit.cling = null; return; }
  const to = unit.order.type === "move" ? unit.order.to : unit.order.type === "attack" ? byId(world, unit.order.target)?.pos : undefined;
  if (to) {
    const turn = Math.atan2(Math.sin(Math.atan2(to.z - s.z, to.x - s.x) - c.angle), Math.cos(Math.atan2(to.z - s.z, to.x - s.x) - c.angle)), step = (speedOf(world, unit) * dt) / r;
    c.angle += Math.max(-step, Math.min(step, turn));
    unit.moving = Math.abs(turn) > step;
  }
  unit.pos = { x: s.x + Math.cos(c.angle) * r, z: s.z + Math.sin(c.angle) * r };
  unit.facing = c.angle;
}

function face(unit: Unit, to: Vec) {
  if (dist(unit.pos, to) > 0.05) unit.facing = Math.atan2(to.z - unit.pos.z, to.x - unit.pos.x);
}

function walk(world: World, unit: Unit, to: Vec, dt: number) {
  if (unit.rootUntil > world.time) { face(unit, to); return; }
  const d = dist(unit.pos, to), stride = speedOf(world, unit) * dt;
  if (d <= stride + 0.05) { if (unit.order.type === "move") unit.order = { type: "idle" }; return; }
  face(unit, to);
  const before = { ...unit.pos };
  unit.pos.x += ((to.x - unit.pos.x) / d) * stride;
  unit.pos.z += ((to.z - unit.pos.z) / d) * stride;
  keepInside(unit.pos, unit.radius, unit.dragonUntil > world.time);
  // stuck head-on against a stone, slide around it
  if (dist(before, unit.pos) < stride * 0.25) {
    const side = (unit.id % 2 ? 1 : -1) * stride;
    unit.pos.x += (-(to.z - before.z) / d) * side;
    unit.pos.z += ((to.x - before.x) / d) * side;
    keepInside(unit.pos, unit.radius);
  }
  unit.moving = true;
}

function land(world: World, unit: Unit, target: Unit) {
  if (unit.champion) return champion(unit.champion).onAttack(world, unit, target);
  if (!unit.ranged) return hurt(world, unit, target, unit.damage);
  const strong = unit.kind === "watchfire" && target.kind === "champion";
  world.projectiles.push({
    id: world.nextId++, look: unit.kind === "watchfire" ? "bolt" : "spark", team: unit.team, owner: unit.id, pos: { ...unit.pos },
    vel: { x: 0, z: 0 }, radius: 0.3, left: 40, target: target.id, hit: new Set(),
    onHit: (w, u) => hurt(w, unit, u, unit.damage * (strong ? 1.15 : 1)),
  });
}

function updateProjectiles(world: World, dt: number) {
  for (const p of world.projectiles) {
    const target = p.target === null ? null : byId(world, p.target);
    if (p.target !== null) {
      if (!target || target.dead) { p.left = 0; continue; }
      const d = direction(p.pos, target.pos);
      const speed = p.speed ?? (p.look === "bolt" ? 17 : 21);
      p.vel = { x: d.x * speed, z: d.z * speed };
    }
    const thrower = p.back ? byId(world, p.owner) : null;
    if (p.back) {
      if (!thrower || thrower.dead) { p.left = 0; continue; }
      const d = direction(p.pos, thrower.pos);
      p.vel = { x: d.x * p.speed!, z: d.z * p.speed! };
    }
    const move = Math.hypot(p.vel.x, p.vel.z) * dt;
    p.pos.x += p.vel.x * dt;
    p.pos.z += p.vel.z * dt;
    p.left -= move;
    world.striking = p;
    if (target) {
      if (dist(p.pos, target.pos) < target.radius + move) { p.left = 0; p.onHit(world, target); }
      continue;
    }
    if (p.single) {
      const first = closest({ pos: p.pos }, near(world, p, p.pos, p.radius).filter((u) => !p.heroes || u.kind === "champion"));
      if (first) { p.left = 0; p.onHit(world, first); }
      continue;
    }
    if (p.onFriend) {
      // whoever is closest to it, friend or enemy
      const first = closest({ pos: p.pos }, world.units.filter((u) => !u.dead && u.id !== p.owner && (u.team !== p.team || u.kind === "champion") && dist(u.pos, p.pos) <= p.radius + u.radius));
      if (first) { p.left = 0; if (first.team === p.team) p.onFriend(world, first); else p.onHit(world, first); }
      continue;
    }
    for (const u of near(world, p, p.pos, p.radius)) if (!p.hit.has(u.id)) { p.hit.add(u.id); p.onHit(world, u); }
    if (thrower && dist(p.pos, thrower.pos) < thrower.radius + move) p.left = 0;
    else if (p.returns && !p.back && p.left <= 0) { p.back = true; p.left = 90; p.hit.clear(); }
  }
  world.striking = null;
  for (const p of world.projectiles) if (p.left <= 0) p.onEnd?.(world);
  world.projectiles = world.projectiles.filter((p) => p.left > 0);
}

function updateRings(world: World, dt: number) {
  for (const r of world.rings) {
    const before = r.radius;
    r.radius += r.speed * dt * (r.back ? -1 : 1);
    const [low, high] = [Math.min(before, r.radius) - 0.4, Math.max(before, r.radius) + 0.4];
    for (const u of enemiesOf(world, r)) {
      const d = dist(u.pos, r.center);
      if (r.hit.has(u.id) || d + u.radius < low || d - u.radius > high) continue;
      r.hit.add(u.id);
      r.onHit(world, u, r.back);
    }
    if (!r.back && r.radius >= r.max && r.returns) { r.back = true; r.hit.clear(); }
  }
  world.rings = world.rings.filter((r) => (r.back ? r.radius > 0.5 : r.radius < r.max));
}

function updatePatches(world: World, dt: number) {
  for (const p of world.patches) {
    const owner = byId(world, p.owner);
    if (!owner) continue;
    for (const u of near(world, p, p.pos, p.radius)) {
      if (u.kind === "watchfire") continue;
      u.hurtAt = world.time;
      u.hp -= p.perSecond * softer(world, u) * dt;
      if (u.hp <= 0) { u.hp = 1; hurt(world, owner, u, 50); }
    }
  }
  world.patches = world.patches.filter((p) => p.until > world.time);
}

function updateFlowers(world: World) {
  for (const f of world.flowers) {
    const by = world.units.find((u) => u.kind === "champion" && u.team === f.team && !u.dead && dist(u.pos, f.pos) <= FLOWER_REACH + u.radius);
    if (!by) continue;
    f.until = 0;
    world.events.push({ type: "picked", pos: f.pos });
    f.onPick(world, by);
  }
  world.flowers = world.flowers.filter((f) => f.until > world.time);
}

/** Dream animals run at whoever is near Mimi. One with nothing to bite runs around her. */
function updatePets(world: World, dt: number) {
  if (!world.pets.length) return;
  world.pets = world.pets.filter((p) => p.until > world.time && !byId(world, p.owner)?.dead);
  for (const p of world.pets) {
    const owner = byId(world, p.owner)!, prey = (u: Unit | undefined): u is Unit => !!u && !u.dead && u.kind !== "watchfire" && canSee(world, owner, u) && dist(u.pos, owner.pos) <= PET.reach + u.radius;
    let target = p.target === null ? undefined : byId(world, p.target);
    if (!prey(target)) {
      // champions first, and not everyone on the same one
      const list = enemiesOf(world, owner).filter(prey), heroes = list.filter((u) => u.kind === "champion"), from = heroes.length ? heroes : list;
      target = from.sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[p.look % 3 === 2 ? Math.min(1, from.length - 1) : 0];
      p.target = target?.id ?? null;
    }
    // each one keeps to its own side of the prey
    const a = p.look * 1.05 + world.time * (target ? 0.7 : 1.9), away = target ? target.radius + 0.75 : 2.3, middle = target ?? owner, to = { x: middle.pos.x + Math.cos(a) * away, z: middle.pos.z + Math.sin(a) * away };
    const d = dist(p.pos, to), stride = Math.min(d, PET.speed * dt);
    p.running = d > 0.35 || !target;
    if (d > 0.01) { p.pos.x += ((to.x - p.pos.x) / d) * stride; p.pos.z += ((to.z - p.pos.z) / d) * stride; }
    const look = p.running ? to : middle.pos;
    if (dist(p.pos, look) > 0.05) p.facing = Math.atan2(look.z - p.pos.z, look.x - p.pos.x);
    if (!target || world.time < p.nextBite || dist(p.pos, target.pos) > target.radius + 1.3) continue;
    p.nextBite = world.time + PET.every;
    p.bitAt = world.time;
    hurt(world, owner, target, petBite(owner), false, "magic", "ult");
    if (wasTurned(world, target) || target.dead) continue;
    const dazed = target.petStun <= world.time;
    if (dazed) { target.petStun = world.time + PET.again; stun(world, target, PET.stun); }
    world.events.push({ type: "petbite", target: target.id, stun: dazed });
  }
}

function pushApart(world: World) {
  const list = world.units.filter((u) => !u.dead && !u.dash && !u.charge && !u.cling && u.awayUntil <= world.time && u.dragonUntil <= world.time);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    const min = (a.radius + b.radius) * 0.9, d = dist(a.pos, b.pos);
    if (d >= min) continue;
    const n = d < 0.001 ? { x: 0, z: 1 } : { x: (b.pos.x - a.pos.x) / d, z: (b.pos.z - a.pos.z) / d };
    const heavy = (u: Unit) => (u.kind === "watchfire" ? 0 : u.kind === "champion" ? 0.3 : 1);
    const [wa, wb] = [heavy(a), heavy(b)], total = wa + wb || 1, push = min - d;
    a.pos.x -= n.x * push * (wa / total); a.pos.z -= n.z * push * (wa / total);
    b.pos.x += n.x * push * (wb / total); b.pos.z += n.z * push * (wb / total);
    keepInside(a.pos, a.radius);
    keepInside(b.pos, b.radius);
  }
}

export { dash, KEYS };
