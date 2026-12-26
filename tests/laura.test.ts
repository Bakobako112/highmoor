import { describe, expect, it } from "vitest";
import { gainXp, hurt, root, slow, xpFor } from "../src/sim/combat";
import { far } from "../src/sim/champions/numbers";
import type { Unit, World } from "../src/sim/types";
import { cast, createWorld, heroesOf, moveTo, speedOf, step } from "../src/sim/world";

function fight(foes = ["oru", "zella"], gap = 6) {
  const world = createWorld([["laura", "maren"], foes]);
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
const count = (world: World, type: string) => world.events.filter((e) => e.type === type).length;

describe("Law of Motion", () => {
  it("a friend who speeds up gives her 10 ability power for 4 seconds", () => {
    const { world, me, friend } = fight(), { ap } = me;
    friend.haste = { amount: 0.2, until: world.time + 1 };
    run(world, 0.05);
    expect(me.ap - ap).toBeCloseTo(10);
    run(world, 4.1);
    expect(me.ap).toBeCloseTo(ap);
  });

  it("a friend who is slowed makes her take 5% less", () => {
    const { world, me, friend, foe } = fight();
    slow(world, friend, 0.3, 1);
    run(world, 0.05);
    hurt(world, foe, me, 100, false, "magic");
    expect(3000 - me.hp).toBeCloseTo(95);
  });

  it("grows to 30 power and 15%, and both can be there at once", () => {
    const { world, me, friend, foe } = fight();
    levelTo(world, me, 8);
    const { ap } = me;
    friend.haste = { amount: 0.2, until: world.time + 1 };
    slow(world, me, 0.3, 1);
    run(world, 0.05);
    expect(me.ap - ap).toBeCloseTo(30);
    me.hp = 3000;
    hurt(world, foe, me, 100, false, "magic");
    expect(3000 - me.hp).toBeCloseTo(85);
  });

  it("8 seconds for each champion and each effect, and only near her", () => {
    const { world, me, friend } = fight(), feel = (u: Unit) => { u.haste = { amount: 0.2, until: world.time + 0.5 }; run(world, 0.05); return count(world, "motion"); };
    expect([feel(friend), feel(friend), feel(me)]).toEqual([1, 1, 2]);
    run(world, 8);
    expect(feel(friend)).toBe(3);
    run(world, 8);
    friend.pos = { x: -far(650) - 3, z: 0 };
    expect(feel(friend)).toBe(3);
  });

  it("leaves no ability power behind when she falls", () => {
    const { world, me, friend, foe } = fight(), { ap } = me;
    friend.haste = { amount: 0.2, until: world.time + 1 };
    run(world, 0.05);
    hurt(world, foe, me, 99999, false, "true");
    expect(me.ap).toBeCloseTo(ap);
  });
});

describe("Kinetic Lance", () => {
  it("80 and a 30% slow for the first champion, and it flies past lanterns", () => {
    const { world, me, foe } = fight();
    world.nextWave = world.time;
    step(world, 1 / 60);
    world.nextWave = Infinity;
    const lantern = world.units.find((u) => u.kind === "lantern" && u.team === 1)!, { hp } = lantern;
    lantern.pos = { x: 3, z: 0 };
    lantern.stunUntil = Infinity;
    cast(world, me, "q", foe.pos);
    run(world, 0.7);
    expect(lantern.hp).toBe(hp);
    expect(3000 - foe.hp).toBeCloseTo(80);
    expect(foe.slow.amount).toBe(0.3);
    expect(count(world, "shatter")).toBe(0);
  });

  it("blows up on somebody who is slowed already, and hits who stands next to them", () => {
    const { world, me, foe, other } = fight();
    other.pos = { x: 6, z: 2.5 };
    slow(world, foe, 0.2, 3);
    cast(world, me, "q", foe.pos);
    run(world, 0.7);
    expect(3000 - foe.hp).toBeCloseTo(120);
    expect(3000 - other.hp).toBeCloseTo(40);
  });
});

describe("Accelerated State", () => {
  it("25% speed, 60 health for a friend, half as much again for her, and the passive on top", () => {
    const { world, me, friend } = fight(undefined, 20);
    me.hp = friend.hp = 1000;
    const walk = speedOf(world, friend);
    cast(world, me, "w", me.pos);
    expect(speedOf(world, friend)).toBeCloseTo(walk * 1.25);
    expect(friend.hp).toBeCloseTo(1060);
    expect(me.hp).toBeCloseTo(1000 + 90 + 20);
    run(world, 3.1);
    expect(speedOf(world, friend)).toBeCloseTo(walk);
  });

  it("hurts whoever touches the field once, even if they come later", () => {
    const { world, me, foe } = fight(undefined, 12);
    cast(world, me, "w", me.pos);
    run(world, 1);
    expect(foe.hp).toBe(3000);
    foe.pos = { x: 5, z: 0 };
    run(world, 1.5);
    // 40, and 35% of the 10 power she just got
    expect(3000 - foe.hp).toBeCloseTo(40, -1);
    expect(3000 - foe.hp).toBeLessThan(48);
  });
});

describe("Absolute Zero", () => {
  it("70 damage, 35% slow, and roots after a second and a half", () => {
    const { world, me, foe } = fight();
    foe.stunUntil = 0;
    cast(world, me, "e", foe.pos);
    run(world, 0.4);
    expect(3000 - foe.hp).toBeCloseTo(70);
    expect(foe.slow.amount).toBeCloseTo(0.35);
    expect(foe.rootUntil).toBe(0);
    run(world, 1.6);
    expect(foe.rootUntil).toBeGreaterThan(world.time);
    const { x } = foe.pos;
    moveTo(world, foe, { x: 30, z: 0 });
    run(world, 0.5);
    expect(foe.pos.x).toBeCloseTo(x);
    run(world, 1.2);
    expect(foe.pos.x).toBeGreaterThan(x + 1);
    expect(count(world, "rooted")).toBe(1);
  });

  it("whoever walks out in time is not rooted", () => {
    const { world, me, foe } = fight();
    cast(world, me, "e", foe.pos);
    run(world, 1);
    foe.pos = { x: 20, z: 0 };
    run(world, 0.3);
    foe.pos = { x: 6, z: 0 };
    run(world, 1.4);
    expect(count(world, "rooted")).toBe(0);
  });

  it("80 shield for each champion she hits", () => {
    const { world, me, foe, other } = fight();
    other.pos = { x: 6, z: 2 };
    cast(world, me, "e", foe.pos);
    run(world, 0.3);
    expect(me.shield).toBeCloseTo(160);
  });
});

describe("Motion Catastrophe", () => {
  function ready() { const f = fight(); levelTo(f.world, f.me, 3); f.me.mana = f.me.maxMana; f.me.maxHp = f.me.hp = 3000; return f; }

  it("slows by half, then 200 plus 5% of their health, and up they go", () => {
    const { world, me, foe } = ready();
    expect(cast(world, me, "r", me.pos)).toBe(true);
    run(world, 0.45);
    expect(foe.slow.amount).toBe(0.5);
    expect(foe.hp).toBe(3000);
    run(world, 1.55);
    expect(3000 - foe.hp).toBeCloseTo(350);
    expect(foe.airUntil).toBeGreaterThan(world.time);
    expect(foe.stunUntil).toBeCloseTo(foe.airUntil);
  });

  it("more health damage with ability power: 2% for every 100", () => {
    const { world, me, foe } = ready();
    me.ap = 200;
    cast(world, me, "r", me.pos);
    run(world, 2);
    expect(3000 - foe.hp).toBeCloseTo(200 + 160 + 3000 * 0.09);
  });

  it("heals her side for 150, and nothing happens if she falls first", () => {
    const { world, me, friend, foe } = ready();
    friend.hp = 1000;
    cast(world, me, "r", me.pos);
    run(world, 2);
    expect(friend.hp).toBeCloseTo(1150);
    const again = ready();
    cast(again.world, again.me, "r", again.me.pos);
    run(again.world, 0.6);
    hurt(again.world, again.foe, again.me, 99999, false, "true");
    run(again.world, 1.5);
    expect(again.foe.hp).toBe(3000);
    expect(foe.hp).toBeLessThan(3000);
  });
});

it("Mimi's shield sends the lance back, slow and all", () => {
  const { world, me, foe } = fight(["mimi", "oru"]);
  cast(world, foe, "w", foe.pos);
  cast(world, me, "q", foe.pos);
  run(world, 1.4);
  expect(foe.hp).toBe(3000);
  expect(foe.slow.until).toBe(0);
  expect(3000 - me.hp).toBeCloseTo(56 * 0.95, -1);
  expect(me.slow.amount).toBeCloseTo(0.21);
});

it("rooted champions can't dash away", () => {
  const { world, friend } = fight();
  root(world, friend, 1);
  const { x } = friend.pos;
  cast(world, friend, "e", { x: 5, z: 0 });
  run(world, 0.5);
  expect(friend.pos.x).toBeCloseTo(x);
});
