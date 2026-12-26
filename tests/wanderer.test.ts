import { describe, expect, it } from "vitest";
import { gainXp, heal, hurt, stun, xpFor } from "../src/sim/combat";
import type { Unit, World } from "../src/sim/types";
import { cast, createWorld, heroesOf, moveTo, speedOf, step } from "../src/sim/world";

function pair() {
  const world = createWorld([["wanderer", "maren"], ["oru", "zella"]]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  friend.pos = { x: 5, z: 0 };
  foe.pos = { x: 0, z: 7 };
  other.pos = { x: 32, z: 3 };
  for (const u of [me, friend, foe, other]) { u.hpRegen = 0; u.manaRegen = 0; u.growth = {}; }
  friend.maxHp = friend.hp = 1000;
  return { world, me, friend, foe, other };
}
function run(world: World, seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) step(world, 1 / 60); }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const magic = (u: Unit) => 100 / (100 + u.magicResist);
const count = (world: World, type: string) => world.events.filter((e) => e.type === type).length;

describe("Little Miracle", () => {
  it("heals a friend for 50, and stops there", () => {
    const { world, me, friend, foe } = pair();
    friend.hp = 500;
    foe.pos = { x: 9, z: 0 };
    cast(world, me, "q", friend.pos);
    expect(me.mana).toBeCloseTo(430);
    run(world, 1.2);
    expect(friend.hp).toBeCloseTo(550);
    expect(foe.hp).toBe(foe.maxHp);
  });

  it("hurts an enemy for 70 and leaves a flower that heals whoever walks over it", () => {
    const { world, me, friend, foe } = pair();
    friend.hp = 500;
    cast(world, me, "q", foe.pos);
    run(world, 0.8);
    expect(foe.maxHp - foe.hp).toBeCloseTo(70 * magic(foe));
    expect(world.flowers.length).toBe(1);
    foe.pos = { x: 20, z: 0 };
    moveTo(world, friend, world.flowers[0].pos);
    run(world, 1.6);
    expect(friend.hp).toBeCloseTo(520);
    expect(world.flowers.length).toBe(0);
  });

  it("the flower is gone after 4 seconds, and enemies cannot take it", () => {
    const { world, me, foe } = pair();
    cast(world, me, "q", foe.pos);
    run(world, 2);
    expect(world.flowers.length).toBe(1);
    run(world, 2.8);
    expect(world.flowers.length).toBe(0);
    expect(count(world, "picked")).toBe(0);
  });
});

describe("Breathe Again", () => {
  it("80 over 4 seconds, faster for 2, then a pulse of 30 for everyone near", () => {
    const { world, me, friend } = pair();
    friend.hp = 600;
    me.hp = 300;
    const normal = speedOf(world, friend);
    cast(world, me, "w", friend.pos);
    run(world, 0.2);
    expect(speedOf(world, friend) / normal).toBeCloseTo(1.15);
    run(world, 3.7);
    expect(friend.hp).toBeCloseTo(600 + 70);
    expect(speedOf(world, friend)).toBe(normal);
    run(world, 0.4);
    expect(friend.hp).toBeCloseTo(600 + 80 + 30);
    // she stands 5 away, inside the pulse
    expect(me.hp).toBeCloseTo(330);
  });

  it("below 40% the rest of it heals half as much again", () => {
    const { world, me, friend } = pair();
    friend.hp = 600;
    cast(world, me, "w", friend.pos);
    run(world, 2.2);
    expect(friend.hp).toBeCloseTo(640);
    friend.hp = 300;
    run(world, 2.1);
    expect(friend.hp).toBeCloseTo(300 + 40 * 1.5 + 30);
  });
});

describe("Forgotten Garden", () => {
  it("heals and speeds up friends, slows enemies, then blooms", () => {
    const { world, me, friend, foe } = pair();
    friend.hp = 500;
    foe.pos = { x: 5, z: 3 };
    const normal = speedOf(world, friend);
    cast(world, me, "e", friend.pos);
    run(world, 0.5);
    expect(speedOf(world, friend) / normal).toBeCloseTo(1.1);
    expect(foe.slow.amount).toBe(0.2);
    run(world, 4);
    // she stands inside too, so her healing is 8% stronger
    expect(friend.hp).toBeCloseTo(500 + 4 * 10 * 1.08);
    run(world, 1);
    expect(friend.hp).toBeCloseTo(500 + (5 * 10 + 40) * 1.08);
    run(world, 0.5);
    expect(speedOf(world, friend)).toBe(normal);
    expect(foe.slow.until).toBeLessThan(world.time);
  });

  it("only strengthens healing given from inside", () => {
    const { world, me, friend } = pair();
    friend.pos = { x: 11, z: 0 };
    friend.hp = 500;
    cast(world, me, "e", friend.pos);
    run(world, 0.5);
    heal(world, friend, 100, undefined, me);
    expect(friend.hp).toBeCloseTo(600);
    heal(world, friend, 100);
    expect(friend.hp).toBeCloseTo(708);
  });
});

describe("A Life Forgotten", () => {
  const give = (world: World, me: Unit, friend: Unit) => { me.cooldowns.q = 0; me.mana = 400; cast(world, me, "q", friend.pos); run(world, 0.8); };

  it("one fragment for each spell, and the third one stops a deadly hit", () => {
    const { world, me, friend, foe } = pair();
    friend.hp = 400;
    for (let i = 1; i <= 3; i++) { give(world, me, friend); expect(friend.fragments.count).toBe(i); }
    friend.hp = 200;
    hurt(world, foe, friend, 5000, true, "true");
    expect(friend.dead).toBe(false);
    expect(friend.hp).toBeCloseTo(200 + 100);
    expect(friend.fragments.count).toBe(0);
    hurt(world, foe, friend, 5000, true, "true");
    expect(friend.dead).toBe(true);
  });

  it("a spell that heals many times still gives one", () => {
    const { world, me, friend } = pair();
    friend.hp = 400;
    cast(world, me, "w", friend.pos);
    run(world, 4.5);
    expect(friend.fragments.count).toBe(1);
  });

  it("works again after 90 seconds, not before", () => {
    const { world, me, friend, foe } = pair();
    foe.pos = { x: 30, z: 5 };
    for (let i = 0; i < 3; i++) give(world, me, friend);
    hurt(world, foe, friend, 5000, true, "true");
    for (let i = 0; i < 3; i++) give(world, me, friend);
    run(world, 80);
    expect(friend.fragments.ready).toBeGreaterThan(world.time);
    run(world, 12);
    hurt(world, foe, friend, 5000, true, "true");
    expect(friend.dead).toBe(false);
  });
});

describe("Life Beyond Death", () => {
  function tree(where?: { x: number; z: number }) {
    const f = pair();
    levelTo(f.world, f.me, 3);
    f.friend.hp = 500;
    expect(cast(f.world, f.me, "r", where ?? f.friend.pos)).toBe(true);
    return f;
  }

  it("takes 2 seconds to call, then heals 40 a second", () => {
    const { world, friend } = tree();
    run(world, 1.9);
    expect(count(world, "tree")).toBe(0);
    run(world, 0.2);
    expect(count(world, "tree")).toBe(1);
    run(world, 5);
    expect(friend.hp).toBeCloseTo(500 + 5 * 40);
  });

  it("a stun breaks it, and the spell is lost", () => {
    const { world, me } = tree();
    run(world, 1);
    stun(world, me, 0.5);
    run(world, 3);
    expect(count(world, "tree")).toBe(0);
    expect(count(world, "interrupted")).toBe(1);
    expect(me.cooldowns.r).toBeGreaterThan(world.time);
  });

  it("friends who fall inside get up where they fell, when it ends", () => {
    const { world, friend, foe } = tree();
    run(world, 3);
    hurt(world, foe, friend, 5000, true, "true");
    expect(friend.dead).toBe(true);
    run(world, 3);
    expect(friend.dead).toBe(true);
    run(world, 1.2);
    expect(friend.dead).toBe(false);
    expect(friend.hp).toBeCloseTo(200, -1);
    expect(friend.pos.x).toBeCloseTo(5, 0);
  });

  it("not if they fell outside, or before it grew", () => {
    const a = tree({ x: -12, z: 0 });
    run(a.world, 3);
    hurt(a.world, a.foe, a.friend, 5000, true, "true");
    run(a.world, 4.5);
    expect(a.friend.dead).toBe(true);
    const b = tree();
    run(b.world, 1);
    hurt(b.world, b.foe, b.friend, 5000, true, "true");
    run(b.world, 6.5);
    expect(count(b.world, "revived")).toBe(0);
  });

  it("never gives back more than half", () => {
    const { world, me, friend, foe } = tree();
    me.ap = 5000;
    run(world, 2.5);
    hurt(world, foe, friend, 50000, true, "true");
    run(world, 5);
    expect(friend.hp).toBeCloseTo(500, -1);
  });
});

it("healing someone who takes down an enemy counts as helping", () => {
  const { world, me, friend, foe } = pair();
  friend.hp = 400;
  cast(world, me, "q", friend.pos);
  run(world, 0.8);
  const { gold } = me;
  hurt(world, friend, foe, 99999, true, "true");
  expect([friend.kills, me.assists]).toEqual([1, 1]);
  expect(me.gold - gold).toBe(110);
});

it("a support earns a share of the lanterns a friend puts out", () => {
  const { world, me, friend } = pair();
  world.nextWave = 0;
  step(world, 1 / 60);
  const lantern = world.units.find((u) => u.kind === "lantern" && u.team === 1)!, { gold } = me;
  hurt(world, friend, lantern, 99999, false, "true");
  expect(me.gold - gold).toBe(14);
});
