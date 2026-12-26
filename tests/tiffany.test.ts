import { describe, expect, it } from "vitest";
import { gainXp, heal, hurt, resist, shield, xpFor } from "../src/sim/combat";
import type { Unit, World } from "../src/sim/types";
import { attackTime, cast, createWorld, heroesOf, moveTo, step } from "../src/sim/world";

function show(foes = ["oru", "zella"], gap = 6) {
  const world = createWorld([["tiffany", "maren"], foes]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  friend.pos = { x: -3, z: 0 };
  other.pos = { x: 34, z: 3 };
  for (const u of [me, friend, foe, other]) { u.hpRegen = 0; u.manaRegen = 0; u.growth = {}; u.armor = 0; u.magicResist = 0; u.maxHp = u.hp = 3000; }
  step(world, 1 / 60);
  return { world, me, friend, foe, other };
}
function run(world: World, seconds: number, each?: () => void) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { step(world, 1 / 60); each?.(); } }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const events = (world: World, type: string) => world.events.filter((e) => e.type === type);
const lost = (u: Unit) => 3000 - u.hp;

describe("Couture Protection", () => {
  it("a deadly hit wakes the gown: 70% less, for 20 seconds", () => {
    const { world, me, foe } = show();
    me.hp = 300;
    hurt(world, foe, me, 400, true, "magic");
    expect(me.dead).toBe(false);
    expect(me.hp).toBeCloseTo(300 - 120);
    me.hp = 3000;
    hurt(world, foe, me, 100, true, "true");
    expect(lost(me)).toBeCloseTo(30);
    run(world, 20.1);
    me.hp = 3000;
    hurt(world, foe, me, 100, true, "magic");
    expect(lost(me)).toBeCloseTo(100);
    expect(events(world, "gown")).toHaveLength(1);
  });

  it("even a huge hit leaves her standing, but only once in 180 seconds", () => {
    const { world, me, foe } = show();
    hurt(world, foe, me, 99999, true, "true");
    expect(me.hp).toBe(1);
    run(world, 150);
    me.hp = 100;
    hurt(world, foe, me, 500, true, "magic");
    expect(me.dead).toBe(true);
    expect(events(world, "gown")).toHaveLength(1);
    run(world, 40);
    expect(me.dead).toBe(false);
    hurt(world, foe, me, 99999, true, "true");
    expect(me.dead).toBe(false);
  });

  it("burning hurts her less too", () => {
    const { world, me, foe } = show();
    me.gown.until = world.time + 20;
    me.burn = { source: foe.id, perSecond: 100, until: world.time + 1 };
    run(world, 1.1);
    expect(lost(me)).toBeGreaterThan(28);
    expect(lost(me)).toBeLessThan(32);
  });
});

describe("Runway Ricochet", () => {
  it("60 going out and 60 coming back", () => {
    const { world, me, foe } = show();
    cast(world, me, "q", foe.pos);
    run(world, 0.6);
    expect(lost(foe)).toBeCloseTo(60);
    run(world, 1.6);
    expect(lost(foe)).toBeCloseTo(120);
    expect(world.projectiles).toHaveLength(0);
  });

  it("50% ability power each time, and the gown's 20% once", () => {
    const { world, me, foe } = show();
    me.ap = 100;
    cast(world, me, "q", foe.pos);
    run(world, 2.2);
    expect(lost(foe)).toBeCloseTo(60 + 50 + 60 + 50 + 20);
  });

  it("180 and 70% at the last rank, and it finds her wherever she is", () => {
    const { world, me, foe } = show();
    levelTo(world, me, 8);
    me.ap = 100;
    cast(world, me, "q", foe.pos);
    run(world, 0.7);
    foe.pos = { x: 5, z: 6 };
    me.pos = { x: 0, z: 9 };
    run(world, 1.6);
    expect(lost(foe)).toBeCloseTo(2 * 250 + 20);
  });
});

describe("Mirror, Mirror", () => {
  it("heals whoever is closest to the cursor for 70, and 10% more on herself", () => {
    const { world, me, friend } = show();
    me.hp = friend.hp = 1000;
    cast(world, me, "w", friend.pos);
    expect(friend.hp).toBeCloseTo(1070);
    expect(me.hp).toBe(1000);
    me.cooldowns.w = 0;
    cast(world, me, "w", me.pos);
    expect(me.hp).toBeCloseTo(1077);
  });

  it("the rest becomes a shield above 70% health, and is lost below", () => {
    const { world, me, friend } = show();
    friend.hp = 2970;
    cast(world, me, "w", friend.pos);
    expect(friend.hp).toBe(3000);
    expect(friend.shield).toBeCloseTo(40);
    const low = show();
    low.friend.maxHp = 100;
    low.friend.hp = 60;
    cast(low.world, low.me, "w", low.friend.pos);
    expect(low.friend.hp).toBe(100);
    expect(low.friend.shield).toBe(0);
  });

  it("everybody's healing and shields work 10% better on her", () => {
    const { world, me, friend } = show();
    me.hp = 1000;
    heal(world, me, 100, undefined, friend);
    shield(world, me, 100, 3, friend);
    expect(me.hp).toBeCloseTo(1110);
    expect(me.shield).toBeCloseTo(110);
  });
});

describe("Couture Catastrophe", () => {
  it("70 at once and 20 a second for 3 seconds", () => {
    const { world, me, foe } = show();
    cast(world, me, "e", foe.pos);
    run(world, 0.3);
    expect(lost(foe)).toBeCloseTo(70);
    run(world, 3.2);
    expect(lost(foe)).toBeCloseTo(130);
  });

  it("walking out ends it", () => {
    const { world, me, foe } = show();
    cast(world, me, "e", foe.pos);
    run(world, 1.4);
    foe.pos = { x: 20, z: 0 };
    run(world, 3);
    expect(lost(foe)).toBeCloseTo(90);
  });

  it("after three spells: 25% more, and enemies are pulled in", () => {
    const { world, me, foe } = show();
    for (const key of ["w", "w", "w"] as const) { me.cooldowns.w = 0; cast(world, me, key, me.pos); }
    expect(me.rhythm).toBe(3);
    expect(events(world, "rhythm")).toHaveLength(1);
    foe.pos = { x: 6, z: 3 };
    cast(world, me, "e", { x: 6, z: 0 });
    run(world, 0.3);
    expect(lost(foe)).toBeCloseTo(87.5);
    run(world, 0.4);
    expect(foe.pos.z).toBeLessThan(1.6);
    expect(foe.pos.z).toBeGreaterThan(0.8);
    expect(me.rhythm).toBe(0);
    run(world, 3);
    expect(lost(foe)).toBeCloseTo(87.5 + 60);
    me.cooldowns.e = 0;
    foe.pos = { x: 6, z: 2 };
    cast(world, me, "e", { x: 6, z: 0 });
    run(world, 0.8);
    expect(foe.pos.z).toBeCloseTo(2);
  });
});

describe("The Grand Collection", () => {
  function opening(level = 3, foes?: string[]) { const f = show(foes); levelTo(f.world, f.me, level); f.me.mana = f.me.maxMana; for (const u of [f.me, f.foe]) u.maxHp = u.hp = 3000; return f; }

  it("five dresses in order, each with its own trouble, then 250", () => {
    const { world, me, foe } = opening(), base = attackTime(world, foe);
    foe.magicResist = 0;
    expect(cast(world, me, "r", foe.pos)).toBe(true);
    run(world, 0.36 + 0.95);
    expect(lost(foe)).toBeCloseTo(30);
    expect(foe.slow.amount).toBeCloseTo(0.4);
    run(world, 0.8);
    expect(lost(foe)).toBeCloseTo(60);
    foe.magicResist = 100;
    expect(resist(foe, "magic")).toBeCloseTo(100 / 175);
    foe.magicResist = 0;
    run(world, 0.8);
    expect(foe.crimson?.perSecond).toBeCloseTo(15);
    run(world, 0.8);
    expect(attackTime(world, foe)).toBeCloseTo(base / 0.7);
    run(world, 0.8);
    expect(foe.rootUntil).toBeGreaterThan(world.time);
    const { x } = foe.pos;
    moveTo(world, foe, { x: 30, z: 0 });
    run(world, 0.3);
    expect(foe.pos.x).toBeCloseTo(x);
    expect(events(world, "dress").map((e) => e.type === "dress" && e.look)).toEqual([0, 1, 2, 3, 4]);
    const before = foe.hp;
    foe.pos = { x, z: 0 };
    run(world, 0.7);
    // the last bit of the fire is in there too
    expect(before - foe.hp).toBeGreaterThan(249);
    expect(before - foe.hp).toBeLessThan(262);
  });

  it("champions first, lanterns if there are none, and nobody outside is touched", () => {
    const { world, me, foe, other } = opening();
    world.nextWave = world.time;
    step(world, 1 / 60);
    world.nextWave = Infinity;
    const lantern = world.units.find((u) => u.kind === "lantern" && u.team === 1)!;
    lantern.maxHp = lantern.hp = 5000;
    lantern.pos = { x: 8, z: 0 };
    lantern.stunUntil = foe.stunUntil = Infinity;
    cast(world, me, "r", foe.pos);
    run(world, 1.4);
    expect(lantern.hp).toBe(5000);
    foe.pos = { x: 22, z: 0 };
    run(world, 1.6);
    expect(lantern.hp).toBeLessThan(5000);
    run(world, 3);
    expect(lost(other)).toBe(0);
    expect(lost(foe)).toBeCloseTo(30);
  });

  it("550 and 105% at the last rank, plus the gown once", () => {
    const { world, me, foe, other } = opening(8);
    me.ap = 100;
    foe.pos = { x: 30, z: 0 };
    other.pos = { x: 30, z: 0 };
    cast(world, me, "r", { x: 6, z: 0 });
    run(world, 5.2);
    foe.pos = { x: 6, z: 0 };
    run(world, 0.3);
    expect(lost(foe)).toBeCloseTo(550 + 105 + 20);
  });

  it("Mimi's shield gives a dress back, slow and all", () => {
    const { world, me, foe } = opening(3, ["mimi", "oru"]);
    cast(world, me, "r", foe.pos);
    run(world, 0.6);
    cast(world, foe, "w", foe.pos);
    foe.stunUntil = 0;
    run(world, 1.5);
    expect(foe.slow.until).toBe(0);
    expect(me.slow.amount).toBeCloseTo(0.28);
  });
});
