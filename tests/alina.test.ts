import { describe, expect, it } from "vitest";
import { gainXp, hurt, xpFor } from "../src/sim/combat";
import type { Unit, World } from "../src/sim/types";
import { attack, canCast, cast, createWorld, heroesOf, step } from "../src/sim/world";

// Alina and Oru against Maren and Oru, standing still on open ground
function fight(gap = 6) {
  const world = createWorld([["alina", "oru"], ["maren", "oru"]]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, foe2] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  friend.pos = { x: -3, z: 2 };
  foe.pos = { x: gap, z: 0 };
  foe2.pos = { x: gap, z: 9.5 };
  for (const u of [me, friend, foe, foe2]) u.hpRegen = 0;
  return { world, me, friend, foe, foe2 };
}
function run(world: World, seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) step(world, 1 / 60); }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const magic = (u: Unit) => 100 / (100 + u.magicResist);
const hits = (world: World, unit: Unit) => world.events.flatMap((e) => (e.type === "damage" && e.target === unit.id ? [e.amount] : []));

describe("Starfall Rain and Falling Stars", () => {
  it("rains 0.6 seconds after the cast, slows, burns, then a star falls and leaves a mark", () => {
    const { world, me, foe } = fight();
    cast(world, me, "q", foe.pos);
    expect(me.mana).toBeCloseTo(440 - 60);
    run(world, 0.55);
    expect(foe.hp).toBe(foe.maxHp);
    run(world, 0.1);
    expect(hits(world, foe)).toEqual([Math.round(70 * magic(foe))]);
    expect(foe.slow.amount).toBe(0.25);
    expect(foe.mark).toBeNull();
    run(world, 0.4);
    // 10 + 1% of max health, straight through the resistances
    expect(hits(world, foe)[1]).toBe(Math.round(10 + foe.maxHp * 0.01));
    expect(foe.mark).not.toBeNull();
    run(world, 2);
    expect(foe.maxHp - foe.hp).toBeCloseTo((70 + 20) * magic(foe) + 10 + foe.maxHp * 0.01, -0.5);
  });

  it("the next ability uses the mark, the same one does not", () => {
    const { world, me, foe } = fight();
    cast(world, me, "q", foe.pos);
    run(world, 2);
    const mark = foe.mark!;
    expect(mark).not.toBeNull();
    world.events.length = 0;
    me.cooldowns.q = 0;
    cast(world, me, "q", foe.pos);
    run(world, 0.65);
    expect(hits(world, foe)).toEqual([Math.round(70 * magic(foe)), Math.round(20 * magic(foe))]);
    run(world, 0.4);
    expect(foe.mark!.cast).not.toBe(mark.cast);
  });

  it("gets stronger with ability power", () => {
    const { world, me, foe } = fight();
    me.ap = 300;
    cast(world, me, "q", foe.pos);
    run(world, 0.65);
    expect(hits(world, foe)[0]).toBe(Math.round((70 + 180) * magic(foe)));
    run(world, 0.4);
    expect(hits(world, foe)[1]).toBe(Math.round(10 + 24 + foe.maxHp * 0.01));
  });
});

describe("Star Wishes and Three Stars", () => {
  it("W shields both, and three hits heal, no faster than every 0.6 seconds", () => {
    const { world, me, friend, foe } = fight();
    cast(world, me, "w", friend.pos);
    expect([me.shield, friend.shield]).toEqual([60, 60]);
    me.hp = friend.hp = 200;
    hurt(world, friend, foe, 10, false, "physical", "attack");
    hurt(world, friend, foe, 10, false, "physical", "attack");
    expect(friend.hp).toBeCloseTo(220);
    for (let i = 0; i < 5; i++) { run(world, 0.65); hurt(world, friend, foe, 10, false, "physical", "attack"); }
    expect(friend.hp).toBeCloseTo(260);
    expect(me.hp).toBe(200);
  });

  it("W only reaches a friend in range", () => {
    const { world, me, friend } = fight();
    friend.pos = { x: -20, z: 0 };
    cast(world, me, "w", friend.pos);
    expect([me.shield, friend.shield]).toEqual([60, 0]);
  });

  it("E throws a star with each hit, and healing over full health becomes a shield", () => {
    const { world, me, friend, foe } = fight();
    cast(world, me, "e", friend.pos);
    for (let i = 0; i < 4; i++) hurt(world, friend, foe, 1, false, "true", "attack");
    expect(foe.maxHp - foe.hp).toBeCloseTo(4 + 3 * 30 * magic(foe));
    expect(friend.shield).toBeCloseTo(45);
    run(world, 3.1);
    expect(friend.shield).toBe(0);
    // only stars Alina throws herself call the passive
    expect(foe.mark).toBeNull();
    hurt(world, me, foe, 1, false, "true", "attack");
    run(world, 0.5);
    expect(foe.mark).not.toBeNull();
  });

  it("lanterns do not use up wishes or stars", () => {
    const { world, me, friend } = fight();
    world.nextWave = 0;
    step(world, 1 / 60);
    const lantern = world.units.find((u) => u.kind === "lantern" && u.team === 1)!;
    cast(world, me, "e", friend.pos);
    hurt(world, me, lantern, 5, false, "physical", "attack");
    expect(me.blessings[0].left).toBe(3);
  });
});

describe("Wish Upon the Stars", () => {
  function wish(gap: number) {
    const f = fight(gap);
    levelTo(f.world, f.me, 3);
    expect(cast(f.world, f.me, "r", f.me.pos)).toBe(true);
    run(f.world, 0.55);
    return f;
  }

  it("reaches everyone, at any distance", () => {
    const f = fight();
    levelTo(f.world, f.me, 3);
    f.foe.pos = { x: 35, z: 5 };
    f.friend.pos = { x: -38, z: 0 };
    cast(f.world, f.me, "r", f.me.pos);
    run(f.world, 0.55);
    expect(f.friend.blessings.map((b) => b.name)).toEqual(["happy"]);
    expect(f.foe.frenzy.amount).toBe(0.3);
    expect(f.foe.bewitched.until).toBeCloseTo(f.world.time + 1.25, 1);
  });

  it("happy wishes add damage once a second for each target", () => {
    const { world, friend, foe, foe2 } = wish(6);
    const before = foe.hp;
    for (let i = 0; i < 3; i++) hurt(world, friend, foe, 1, false, "true", "attack");
    hurt(world, friend, foe2, 1, false, "true", "attack");
    expect(before - foe.hp).toBeCloseTo(3 + 15 * magic(foe));
    expect(foe2.maxHp - foe2.hp).toBeCloseTo(1 + 15 * magic(foe2));
  });

  it("bewitched enemies attack their own friend when one is close, then go back", () => {
    const { world, me, foe, foe2 } = wish(6);
    foe2.pos = { x: 6, z: 3 };
    me.maxHp = me.hp = 9000;
    attack(world, foe, me);
    run(world, 0.8);
    expect(foe2.hp).toBeLessThan(foe2.maxHp);
    expect(me.hp).toBe(9000);
    run(world, 2.5);
    expect(me.hp).toBeLessThan(9000);
  });

  it("they do not when nobody is close enough", () => {
    const { world, me, foe, foe2 } = wish(6);
    me.maxHp = me.hp = 9000;
    attack(world, foe, me);
    run(world, 0.9);
    expect(foe2.hp).toBe(foe2.maxHp);
    expect(me.hp).toBeLessThan(9000);
  });

  it("Alina's side gets the kill when friends finish each other", () => {
    const { world, me, foe, foe2 } = wish(6);
    foe2.pos = { x: 6, z: 3 };
    foe2.hp = 5;
    attack(world, foe, me);
    run(world, 0.8);
    expect(foe2.dead).toBe(true);
    expect([me.kills, foe.kills]).toEqual([1, 0]);
  });

  it("takedowns give gold and health for 30 seconds, three times at most", () => {
    const { world, me, friend, foe, foe2 } = wish(6);
    const [gold, health] = [friend.gold, friend.maxHp];
    hurt(world, friend, foe, 1, false, "true", "attack");
    hurt(world, me, foe, 99999, false, "true");
    expect(friend.assists).toBe(1);
    expect(friend.gold - gold).toBeCloseTo(110 + 40);
    // 100 gold is worth 34 health on Oru
    expect(friend.maxHp - health).toBe(40 + 34 * (Math.floor(friend.gold / 100) - Math.floor(gold / 100)));
    const happy = friend.blessings.find((b) => b.name === "happy")!;
    for (let i = 0; i < 5; i++) happy.onTakedown!(world, friend);
    expect(friend.feast).toMatchObject({ stacks: 3, total: 120 });
    foe2.pos = { x: 40, z: 5 };
    friend.growth = {};
    const full = friend.maxHp;
    run(world, 31);
    expect(friend.feast.stacks).toBe(0);
    expect(friend.maxHp).toBeLessThan(full);
  });
});

it("without enough mana nothing is cast", () => {
  const { world, me, foe } = fight();
  me.mana = 59;
  expect(canCast(world, me, "q")).toBe(false);
  expect(cast(world, me, "q", foe.pos)).toBe(false);
  me.mana = 60;
  expect(cast(world, me, "q", foe.pos)).toBe(true);
});
