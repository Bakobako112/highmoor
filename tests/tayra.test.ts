import { describe, expect, it } from "vitest";
import { gainXp, hurt, root, slow, stun, xpFor } from "../src/sim/combat";
import { bonusHealth, tayra } from "../src/sim/champions/tayra";
import { STONES } from "../src/sim/map";
import type { Unit, World } from "../src/sim/types";
import { attack, cast, createWorld, heroesOf, step } from "../src/sim/world";

function herd(gap = 3.6, foes = ["oru", "maren"]) {
  const world = createWorld([["tayra", "zella"], foes]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  friend.pos = { x: -14, z: -1 };
  other.pos = { x: 24, z: 4 };
  for (const u of [me, friend, foe, other]) { u.hpRegen = 0; u.growth = {}; u.armor = 0; u.magicResist = 0; }
  for (const u of [foe, other]) { u.maxHp = u.hp = 3000; u.stunUntil = Infinity; }
  me.facing = 0;
  step(world, 1 / 60);
  return { world, me, friend, foe, other };
}
function run(world: World, seconds: number, each?: () => void) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { step(world, 1 / 60); each?.(); } }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const events = (world: World, type: string) => world.events.filter((e) => e.type === type);
const lost = (u: Unit) => 3000 - u.hp;
/** Hits until she has hit that many times. */
function hits(world: World, me: Unit, foe: Unit, count: number) { attack(world, me, foe); const before = lost(foe); let n = 0, last = foe.hp; run(world, 12, () => { if (foe.hp < last) { n++; last = foe.hp; } if (n >= count) { me.order = { type: "idle" }; me.windup = null; } }); return lost(foe) - before; }

describe("Insatiable Hunger", () => {
  it("every third hit on the same one takes 2% of their maximum health", () => {
    const { world, me, foe } = herd();
    expect(hits(world, me, foe, 3)).toBeCloseTo(3 * me.damage + 60);
    expect(events(world, "chomp")).toHaveLength(1);
  });

  it("5% at the last level, and it is magic damage", () => {
    const { world, me, foe } = herd();
    levelTo(world, me, 8);
    foe.magicResist = 100;
    expect(hits(world, me, foe, 3)).toBeCloseTo(3 * me.damage + 75);
  });

  it("another target starts from the beginning", () => {
    const { world, me, foe, other } = herd();
    hits(world, me, foe, 2);
    other.pos = { x: 0, z: 3.4 };
    hits(world, me, other, 2);
    hits(world, me, foe, 2);
    expect(events(world, "chomp")).toHaveLength(0);
  });

  it("biting a champion gives 5 health for good, every 15 seconds for each of them", () => {
    const { world, me, foe, other } = herd(), { maxHp } = me;
    foe.maxHp = foe.hp = 1e5;
    hits(world, me, foe, 6);
    expect(events(world, "chomp")).toHaveLength(2);
    expect(me.maxHp).toBe(maxHp + 5);
    other.pos = { x: 0, z: 3.4 };
    hits(world, me, other, 3);
    expect(me.maxHp).toBe(maxHp + 10);
    run(world, 6);
    hits(world, me, foe, 3);
    expect(me.maxHp).toBe(maxHp + 15);
    hurt(world, foe, me, 99999, false, "true");
    run(world, 12);
    expect(me.maxHp).toBe(maxHp + 15);
  });
});

describe("Horns of Oblivion", () => {
  it("the next hit does 30 more, through any armor, and only once", () => {
    const { world, me, foe } = herd();
    foe.armor = foe.magicResist = 1e9;
    cast(world, me, "q", me.pos);
    expect(hits(world, me, foe, 2)).toBeCloseTo(30, 1);
  });

  it("3% of her bonus health on top", () => {
    const { world, me, foe } = herd();
    me.maxHp += 1000;
    expect(bonusHealth(me)).toBe(1000);
    foe.armor = 1e9;
    cast(world, me, "q", me.pos);
    expect(hits(world, me, foe, 1)).toBeCloseTo(60, 1);
  });

  it("resets her attack", () => {
    const { world, me, foe } = herd();
    attack(world, me, foe);
    run(world, 0.45);
    expect(events(world, "swing")).toHaveLength(1);
    cast(world, me, "q", me.pos);
    run(world, 0.1);
    expect(events(world, "swing")).toHaveLength(2);
  });

  it("8 seconds, 4 at the last rank", () => {
    expect([1, 8].map((l) => tayra.abilities.q.cooldown(l))).toEqual([8, 4]);
  });
});

describe("Unbreakable Carapace", () => {
  it("10% of her health for 4 seconds, then 4% of everyone's around her", () => {
    const { world, me, foe, other } = herd();
    cast(world, me, "w", me.pos);
    expect(me.shield).toBeCloseTo(me.maxHp * 0.1);
    run(world, 3.8);
    expect(lost(foe)).toBe(0);
    run(world, 0.4);
    expect(me.shield).toBe(0);
    expect(lost(foe)).toBeCloseTo(120);
    expect(lost(other)).toBe(0);
    expect(events(world, "erupt")).toHaveLength(1);
  });

  it("goes off early if somebody breaks it, and only once", () => {
    const { world, me, foe } = herd();
    cast(world, me, "w", me.pos);
    hurt(world, foe, me, me.shield + 1, false, "true");
    run(world, 0.1);
    expect(lost(foe)).toBeCloseTo(120);
    run(world, 5);
    expect(events(world, "erupt")).toHaveLength(1);
  });

  it("18% and 8% at the last rank", () => {
    const { world, me, foe } = herd();
    levelTo(world, me, 8);
    cast(world, me, "w", me.pos);
    expect(me.shield).toBeCloseTo(me.maxHp * 0.18);
    run(world, 4.1);
    expect(lost(foe)).toBeCloseTo(240);
  });
});

describe("Ruinous Charge", () => {
  it("throws lanterns aside, stops at the first champion and takes them along, 0.75 seconds in the air", () => {
    const { world, me, foe } = herd(8);
    foe.stunUntil = 0;
    world.nextWave = world.time;
    step(world, 1 / 60);
    world.nextWave = Infinity;
    const lantern = world.units.find((u) => u.kind === "lantern" && u.team === 1)!;
    lantern.pos = { x: 4, z: 0.2 };
    lantern.stunUntil = Infinity;
    cast(world, me, "e", { x: 10, z: 0 });
    let up = 0;
    run(world, 0.9, () => { if (!up && foe.airUntil) up = foe.airUntil - world.time; });
    expect(Math.abs(lantern.pos.z)).toBeGreaterThan(1.8);
    expect(lantern.hp).toBe(lantern.maxHp);
    expect(lost(foe)).toBeCloseTo(60);
    expect(up).toBeCloseTo(0.75, 1);
    expect(foe.pos.x).toBeGreaterThan(10.5);
    expect(me.charge).toBeNull();
    expect(events(world, "crash")).toHaveLength(0);
    run(world, 0.6);
    expect(foe.stunUntil).toBeLessThan(world.time);
  });

  it("into a stone: one second more", () => {
    const { world, me, foe } = herd(), s = STONES[6];
    foe.stunUntil = 0;
    me.pos = { x: s.x - 8, z: s.z };
    foe.pos = { x: s.x - s.r - foe.radius - 1, z: s.z };
    cast(world, me, "e", s);
    let from = 0, until = 0;
    run(world, 0.8, () => { if (!from && foe.airUntil) from = foe.airUntil - 0.75; until = Math.max(until, foe.stunUntil); });
    expect(events(world, "crash")).toHaveLength(1);
    expect(until - from).toBeCloseTo(1.75, 1);
  });

  it("misses: she stops after her range, and at a stone", () => {
    const a = herd(3);
    a.foe.pos = { x: 30, z: 0 };
    cast(a.world, a.me, "e", { x: 0, z: -20 });
    run(a.world, 1.2);
    expect(-a.me.pos.z).toBeGreaterThan(9);
    expect(-a.me.pos.z).toBeLessThan(11.5);
    expect(a.me.charge).toBeNull();
  });

  it("a stun stops her", () => {
    const { world, me } = herd(20);
    cast(world, me, "e", { x: 10, z: 0 });
    run(world, 0.35);
    stun(world, me, 1);
    const { x } = me.pos;
    run(world, 0.5);
    expect(me.pos.x).toBeCloseTo(x, 0);
    expect(me.charge).toBeNull();
  });
});

describe("Extinction Event", () => {
  function wake(level = 3) { const f = herd(); levelTo(f.world, f.me, level); const { maxHp, radius } = f.me; expect(cast(f.world, f.me, "r", f.me.pos)).toBe(true); run(f.world, 0.35); return { ...f, maxHp, radius }; }

  it("bigger and 15% healthier for 8 seconds, then back", () => {
    const { world, me, maxHp, radius } = wake();
    expect(me.maxHp).toBeCloseTo(maxHp * 1.15);
    expect(me.hp).toBeCloseTo(me.maxHp);
    expect(me.radius).toBeGreaterThan(radius * 1.2);
    run(world, 8.1);
    expect(me.maxHp).toBeCloseTo(maxHp);
    expect(me.hp).toBeCloseTo(maxHp);
    expect(me.radius).toBe(radius);
  });

  it("25% at the last rank", () => { const { me, maxHp } = wake(8); expect(me.maxHp).toBeCloseTo(maxHp * 1.25); });

  it("stuns, roots and slows are 25% shorter", () => {
    const { world, me } = wake();
    stun(world, me, 1);
    slow(world, me, 0.3, 2);
    root(world, me, 1);
    expect(me.stunUntil - world.time).toBeCloseTo(0.75);
    expect(me.slow.until - world.time).toBeCloseTo(1.5);
    expect(me.rootUntil - world.time).toBeCloseTo(0.75);
  });

  it("bites become true damage, and hits on champions bring Q back sooner", () => {
    const { world, me, foe } = wake();
    foe.magicResist = 1e9;
    me.cooldowns.q = world.time + 100;
    const part = 0.02 + (0.03 * 2) / 7;
    expect(hits(world, me, foe, 3)).toBeCloseTo(3 * me.damage + 3000 * part);
    expect(me.cooldowns.q).toBeCloseTo(world.time + 100 - 12 - 3, 0);
  });

  it("falling gives the extra health back", () => {
    const { world, me, foe, maxHp } = wake();
    hurt(world, foe, me, 99999, false, "true");
    expect(me.maxHp).toBeCloseTo(maxHp);
    expect(me.titan).toBeNull();
  });
});

it("Mimi's shield takes the charge: nobody flies, and some of it comes back", () => {
  const { world, me, foe } = herd(6, ["mimi", "oru"]);
  foe.stunUntil = 0;
  cast(world, foe, "w", foe.pos);
  cast(world, me, "e", foe.pos);
  run(world, 1.4);
  expect(foe.hp).toBe(3000);
  expect(foe.airUntil).toBe(0);
  expect(me.maxHp - me.hp).toBeCloseTo(42, 0);
});
