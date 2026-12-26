import { describe, expect, it } from "vitest";
import { gainXp, hurt, stun, xpFor } from "../src/sim/combat";
import { mimi, PETS } from "../src/sim/champions/mimi";
import type { Unit, World } from "../src/sim/types";
import { attack, attackTime, cast, createWorld, heroesOf, step } from "../src/sim/world";

function duel(foes = ["oru", "zella"], gap = 6) {
  const world = createWorld([["mimi", "maren"], foes]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  friend.pos = { x: -30, z: 0 };
  other.pos = { x: 34, z: 3 };
  for (const u of [me, friend, foe, other]) { u.hpRegen = 0; u.manaRegen = 0; u.growth = {}; u.armor = 0; u.magicResist = 0; u.maxHp = u.hp = 3000; }
  return { world, me, friend, foe, other };
}
function run(world: World, seconds: number, each?: () => void) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { step(world, 1 / 60); each?.(); } }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); unit.maxHp = unit.hp = 3000; };
const count = (world: World, type: string) => world.events.filter((e) => e.type === type).length;
const steps = (values: number[]) => values.slice(1).map((v, i) => Math.round((values[i] - v) * 10) / 10);

/** What each attack took away. */
function attacks(world: World, me: Unit, foe: Unit, hits: number) {
  me.damage = 60;
  const seen = [foe.hp];
  attack(world, me, foe);
  for (let t = 0; seen.length <= hits && t < 60 * 40; t++) { step(world, 1 / 60); if (foe.hp < seen[seen.length - 1]) seen.push(foe.hp); }
  return steps(seen);
}

describe("Oops, That Hurt!", () => {
  it("the third hit is magic, the ones after it do true damage, and every third one starts again", () => {
    const { world, me, foe } = duel();
    // 60 damage, third: +20 + 30%, vulnerable: +10 + 10%
    expect(attacks(world, me, foe, 7)).toEqual([60, 60, 98, 76, 76, 98, 76]);
  });

  it("the bonus really is magic and true", () => {
    const { world, me, foe } = duel();
    foe.armor = 100;
    foe.magicResist = 300;
    expect(attacks(world, me, foe, 4)).toEqual([30, 30, 30 + 38 / 4, 30 + 16]);
  });

  it("counts on one enemy at a time", () => {
    const { world, me, foe, other } = duel();
    other.pos = { x: 6, z: 3 };
    attacks(world, me, foe, 2);
    expect(me.paws).toEqual({ target: foe.id, count: 2 });
    expect(attacks(world, me, other, 1)).toEqual([60]);
    expect(me.paws).toEqual({ target: other.id, count: 1 });
  });

  it("each attack starts the 3 seconds again, and it does end", () => {
    const { world, me, foe } = duel();
    attacks(world, me, foe, 4);
    expect(foe.vulnerable!.until).toBeCloseTo(world.time + 3);
    me.stunUntil = world.time + 3.2;
    run(world, 3.1);
    expect(foe.vulnerable!.until).toBeLessThan(world.time);
    me.paws.count = 0;
    foe.hp = 3000;
    expect(attacks(world, me, foe, 1)).toEqual([60]);
  });
});

describe("Kitten Cannon", () => {
  it("does 70 to the first enemy and stops there", () => {
    const { world, me, foe, other } = duel(undefined, 5);
    other.pos = { x: 9, z: 0 };
    expect(cast(world, me, "q", foe.pos)).toBe(true);
    expect(me.maxMana - me.mana).toBe(50);
    run(world, 1.4);
    expect(3000 - foe.hp).toBeCloseTo(70);
    expect(other.hp).toBe(3000);
  });

  it("grows with 70% of the attack damage from items, not with her own", () => {
    const { world, me, foe } = duel();
    levelTo(world, me, 8);
    me.damage += 100 + mimi.growth.damage! * 7;
    cast(world, me, "q", foe.pos);
    run(world, 1.4);
    expect(3000 - foe.hp).toBeCloseTo(210 + 70);
  });
});

describe("Rainbow Ruff!", () => {
  it("turns a flying spell around with 70% of its damage", () => {
    const { world, me, foe } = duel();
    cast(world, foe, "q", me.pos);
    run(world, 0.3);
    cast(world, me, "w", me.pos);
    const toll = foe.hp;
    run(world, 1.6);
    expect(me.hp).toBe(3000);
    expect(count(world, "ruffed")).toBe(1);
    expect(me.ruffUntil).toBe(0);
    const plain = duel();
    cast(plain.world, plain.foe, "q", plain.me.pos);
    run(plain.world, 1.2);
    expect(toll - foe.hp).toBeCloseTo((3000 - plain.me.hp) * 0.7, 0);
  });

  it("blocks only one spell, and lasts 3 seconds", () => {
    const { world, me, foe } = duel();
    cast(world, me, "w", me.pos);
    hurt(world, foe, me, 100, true, "magic", "basic");
    run(world, 0.05);
    hurt(world, foe, me, 100, true, "magic", "basic");
    expect(me.hp).toBeCloseTo(2900);
    me.cooldowns.w = 0;
    cast(world, me, "w", me.pos);
    run(world, 3.05);
    hurt(world, foe, me, 100, true, "magic", "basic");
    expect(me.hp).toBeCloseTo(2800);
  });

  it("attacks go through and don't use it up", () => {
    const { world, me, foe } = duel();
    cast(world, me, "w", me.pos);
    hurt(world, foe, me, 50, false, "physical", "attack");
    expect(me.hp).toBeCloseTo(2950);
    expect(me.ruffUntil).toBeGreaterThan(world.time);
  });

  it("no slow, no burn and no star stays on her. the caster gets 70% of them", () => {
    const { world, me, foe } = duel(["alina", "oru"], 6);
    cast(world, foe, "q", me.pos);
    run(world, 0.35);
    cast(world, me, "w", me.pos);
    run(world, 1.6);
    expect(me.hp).toBe(3000);
    expect([me.starburn, me.mark, me.slow.until]).toEqual([null, null, 0]);
    expect(count(world, "star")).toBe(0);
    expect(foe.slow.amount).toBeCloseTo(0.25 * 0.7);
    expect(foe.starburn).toMatchObject({ source: me.id, perSecond: 10 * 0.7 });
    expect(3000 - foe.hp).toBeGreaterThan(70 * 0.7);
  });

  it("Oru can't pull her, and she keeps shooting", () => {
    const { world, me, foe } = duel(undefined, 5);
    const { x } = me.pos;
    attack(world, me, foe);
    run(world, 0.1);
    cast(world, me, "w", me.pos);
    cast(world, foe, "e", me.pos);
    run(world, 0.6);
    expect(count(world, "ruffed")).toBe(1);
    expect(me.pos.x).toBeCloseTo(x);
    expect(me.order.type).toBe("attack");
    expect(me.slow.until).toBe(0);
  });

  it("a returned stun lasts 70% as long", () => {
    const { world, me, foe } = duel();
    cast(world, me, "w", me.pos);
    world.timers.push({ at: world.time + 0.1, run(w) { hurt(w, foe, me, 10, true, "magic", "ult"); stun(w, me, 1); } });
    run(world, 0.15);
    expect(me.stunUntil).toBe(0);
    let longest = 0;
    run(world, 1.2, () => { longest = Math.max(longest, foe.stunUntil - world.time); });
    expect(longest).toBeCloseTo(0.7, 1);
  });

  it("Bad Wishes come back to Alina", () => {
    const { world, me, friend, foe } = duel(["alina", "oru"]);
    levelTo(world, foe, 3);
    cast(world, me, "w", me.pos);
    cast(world, foe, "r", me.pos);
    run(world, 0.6);
    expect(me.bewitched.until).toBe(0);
    expect(friend.bewitched.until).toBeGreaterThan(world.time);
    let back = 0;
    run(world, 1, () => { back = Math.max(back, foe.bewitched.until - world.time); });
    expect(back).toBeCloseTo(1.25 * 0.7, 1);
  });
});

it("Pawsitive Overdrive: 25% faster for 4 seconds", () => {
  const { world, me } = duel(), slowly = attackTime(world, me);
  cast(world, me, "e", me.pos);
  expect(attackTime(world, me)).toBeCloseTo(slowly / 1.25);
  run(world, 4.05);
  expect(attackTime(world, me)).toBeCloseTo(slowly);
});

describe("Lucid Pawdream", () => {
  function asleep(gap = 5) {
    const f = duel(undefined, gap);
    levelTo(f.world, f.me, 3);
    f.me.mana = f.me.maxMana;
    f.me.hp = 1000;
    expect(cast(f.world, f.me, "r", f.me.pos)).toBe(true);
    run(f.world, 0.45);
    return f;
  }

  it("six animals, an 80 shield, gone after 5 seconds", () => {
    const { world, me } = asleep(30);
    expect(world.pets).toHaveLength(PETS);
    expect([world.pets.filter((p) => p.kind === "cat").length, me.shield]).toEqual([3, 80]);
    run(world, 5.1);
    expect(world.pets).toHaveLength(0);
    expect(me.shield).toBe(0);
  });

  it("heals 2% of what is missing every second", () => {
    const { world, me } = asleep(30);
    run(world, 5.1);
    let hp = 1000;
    for (let i = 0; i < 5; i++) hp += (3000 - hp) * 0.02;
    expect(me.hp).toBeCloseTo(hp, 0);
  });

  it("they bite, and stun for a second, once every 2 seconds", () => {
    const { world, foe } = asleep();
    let stunned = 0;
    run(world, 5, () => { if (foe.stunUntil > world.time) stunned += 1 / 60; });
    const bites = world.events.filter((e) => e.type === "petbite"), stuns = bites.filter((e) => e.type === "petbite" && e.stun);
    expect(bites.length).toBeGreaterThan(18);
    expect(stuns.length).toBe(3);
    expect(stunned).toBeGreaterThan(2.3);
    expect(stunned).toBeLessThan(3.1);
    expect(foe.hp).toBeLessThan(2800);
  });

  it("they stay near her and wake up when she falls", () => {
    const { world, me, foe } = asleep(14);
    run(world, 2);
    expect(foe.hp).toBe(3000);
    for (const p of world.pets) expect(Math.hypot(p.pos.x - me.pos.x, p.pos.z - me.pos.z)).toBeLessThan(4);
    hurt(world, foe, me, 99999, false, "true");
    run(world, 0.05);
    expect(world.pets).toHaveLength(0);
  });
});
