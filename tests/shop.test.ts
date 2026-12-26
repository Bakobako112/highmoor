import { describe, expect, it } from "vitest";
import { createAi } from "../src/sim/ai";
import { CHAMPIONS } from "../src/sim/champions";
import { gainXp, heal, hurt, shield } from "../src/sim/combat";
import { BUILDS, CROWN, CUP, ITEMS, item, SLOTS, START_GOLD, THIRD, THORNS } from "../src/sim/items";
import { buy, buyNext, costFor, nextFor, sell, whyNot } from "../src/sim/shop";
import type { Unit, World } from "../src/sim/types";
import { attack, attackTime, cast, cooldownOf, createWorld, heroesOf, speedOf, step } from "../src/sim/world";

function moor(a = ["alina", "wanderer"], b = ["maren", "oru"]) {
  const world = createWorld([a, b]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  for (const u of [me, friend, foe, other]) { u.hpRegen = 0; u.manaRegen = 0; u.growth = {}; }
  return { world, me, friend, foe, other };
}
const give = (world: World, unit: Unit, ...ids: string[]) => { const { pos } = unit; unit.pos = { x: unit.team ? 40 : -40, z: pos.z }; for (const id of ids) { unit.gold += item(id).price; expect(buy(world, unit, id)).toBe(true); } unit.pos = pos; };
const run = (world: World, seconds: number) => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) step(world, 1 / 60); };

describe("the item list", () => {
  it("has a price above its parts, and only real parts", () => {
    for (const i of ITEMS) for (const part of i.from ?? []) expect(item(part).kind).toBe("parts");
    for (const i of ITEMS) if (i.from) expect(i.price).toBeGreaterThan(i.from.reduce((sum, p) => sum + item(p).price, 0));
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
  });

  it("gives every champion six items they can really wear together", () => {
    for (const c of CHAMPIONS) {
      const { world, me } = moor([c.id, c.id === "alina" ? "zella" : "alina"]);
      expect(BUILDS[c.id]).toHaveLength(SLOTS);
      give(world, me, ...BUILDS[c.id]);
      expect(me.items).toHaveLength(SLOTS);
      expect(nextFor(me)).toBeNull();
      expect(buyNext(world, me)).toBe(false);
    }
  });
});

describe("buying and selling", () => {
  it("starts with some gold and adds what the item gives", () => {
    const { world, me } = moor(), { ap } = me;
    expect(me.gold).toBe(START_GOLD);
    expect(buy(world, me, "sprig")).toBe(true);
    expect([me.gold, me.ap - ap]).toEqual([START_GOLD - 250, item("sprig").stats.ap]);
    expect(whyNot(world, me, "crown")).toBe("You need 700 more gold");
  });

  it("only works at the hearth, or while waiting to come back", () => {
    const { world, me, foe } = moor();
    me.pos = { x: 0, z: 0 };
    expect(whyNot(world, me, "sprig")).toBe("Go back to your hearth to buy");
    expect(sell(world, me, 0)).toBe(false);
    hurt(world, foe, me, 99999, false, "true");
    expect(buy(world, me, "river")).toBe(true);
    expect(me.hp).toBe(0);
    me.respawnAt = world.time;
    run(world, 0.1);
    expect(me.hp).toBeCloseTo(me.maxHp, 0);
  });

  it("parts you carry make the big item cheaper, and are used up", () => {
    const { world, me } = moor();
    const before = { ap: me.ap, quick: me.quick };
    give(world, me, "sprig", "candle");
    expect(costFor(me, "foxfire")).toMatchObject({ cost: 500, missing: ["sprig"] });
    me.gold = 500;
    expect(buy(world, me, "foxfire")).toBe(true);
    expect(me.gold).toBe(0);
    expect(me.items.map((s) => s.id)).toEqual(["foxfire"]);
    expect(me.ap - before.ap).toBeCloseTo(item("foxfire").stats.ap!);
    expect(me.quick - before.quick).toBeCloseTo(item("foxfire").stats.quick!);
  });

  it("six slots, one of each big item, one pair of boots", () => {
    const { world, me } = moor();
    give(world, me, "crown", "boots");
    me.gold = 9999;
    expect(whyNot(world, me, "crown")).toBe("You already have it");
    expect(whyNot(world, me, "boots")).toBe("You already wear boots");
    expect(buy(world, me, "pilgrim")).toBe(true);
    expect(whyNot(world, me, "iron")).toBe("You already wear boots");
    for (let i = 0; i < 4; i++) buy(world, me, "sprig");
    expect(whyNot(world, me, "river")).toMatch("slots are full");
    // two sprigs turn into one mirror, so that still fits
    expect(whyNot(world, me, "mirror")).toBeNull();
  });

  it("gives everything back until you leave, 70% after that", () => {
    const { world, me } = moor(), before = { hp: me.maxHp, armor: me.armor };
    give(world, me, "standing");
    me.gold = 0;
    sell(world, me, 0);
    expect(me.gold).toBe(1000);
    expect([me.maxHp, me.armor]).toEqual([before.hp, before.armor]);
    buy(world, me, "standing");
    me.pos = { x: -20, z: 0 };
    run(world, 0.1);
    me.pos = { x: -40, z: 0 };
    me.gold = 0;
    sell(world, me, 0);
    expect(me.gold).toBe(700);
  });

  it("selling the crown takes its extra power back too", () => {
    const { world, me, foe } = moor(), { ap } = me;
    give(world, me, "crown");
    hurt(world, me, foe, 99999, false, "true");
    expect(me.ap - ap).toBe(item("crown").stats.ap! + CROWN.ap);
    me.pos = { x: -40, z: 0 };
    sell(world, me, 0);
    expect(me.ap).toBe(ap);
  });

  it("mana does nothing for a champion without mana", () => {
    const { world, foe } = moor();
    give(world, foe, "well");
    expect([foe.maxMana, foe.manaRegen]).toEqual([0, 0]);
  });
});

describe("what items do", () => {
  it("foxfire burns for 3% of health over 3 seconds", () => {
    const { world, me, foe } = moor();
    give(world, me, "foxfire");
    foe.magicResist = 0;
    foe.pos = { x: 5, z: 0 };
    hurt(world, me, foe, 50, false, "magic", "basic");
    const { hp } = foe;
    run(world, 3.2);
    expect(hp - foe.hp).toBeCloseTo(foe.maxHp * 0.03, 0);
  });

  it("the mirror stops one spell, then needs 40 seconds", () => {
    const { world, me, foe } = moor();
    give(world, me, "mirror");
    hurt(world, foe, me, 60, false, "physical", "attack");
    expect(me.hp).toBeLessThan(me.maxHp);
    const { hp } = me;
    hurt(world, foe, me, 300, true, "magic", "basic");
    expect(me.hp).toBe(hp);
    hurt(world, foe, me, 100, true, "magic", "basic");
    expect(me.hp).toBeLessThan(hp);
  });

  it("the third attack with a Kestrel Charm strikes twice", () => {
    const { world, me, foe } = moor();
    give(world, me, "kestrel");
    foe.magicResist = 0;
    const lost = () => { const { hp } = foe; hurt(world, me, foe, 10, false, "true", "attack"); return hp - foe.hp; };
    expect([lost(), lost(), lost()].map(Math.round)).toEqual([10, 10, Math.round(10 + THIRD(me))]);
  });

  it("sickle, maul and hook change how attacks land", () => {
    const { world, me, foe } = moor();
    foe.armor = 100;
    const lost = (kind: "physical" | "true" = "physical") => { const { hp } = foe; hurt(world, me, foe, 100, false, kind, "attack"); return hp - foe.hp; };
    expect(lost()).toBeCloseTo(50);
    give(world, me, "maul");
    expect(lost()).toBeCloseTo(10000 / 165);
    give(world, me, "hook");
    me.hp = 100;
    lost("true");
    expect(me.hp).toBeCloseTo(112);
    give(world, me, "sickle");
    foe.hp = foe.maxHp * 0.39;
    expect(lost("true")).toBeCloseTo(115);
  });

  it("nettles make healing weaker, a Kind Lantern makes it stronger", () => {
    const { world, me, friend, foe } = moor();
    friend.hp = 10;
    heal(world, friend, 100, undefined, me);
    expect(friend.hp).toBeCloseTo(110);
    give(world, me, "kind");
    heal(world, friend, 100, undefined, me);
    expect(friend.hp).toBeCloseTo(228);
    give(world, foe, "nettle");
    hurt(world, foe, friend, 8, false, "true");
    heal(world, friend, 100, undefined, me);
    expect(friend.hp).toBeCloseTo(220 + 118 * 0.6);
  });

  it("a Standing Stone shields you once when you are low", () => {
    const { world, me, foe } = moor();
    give(world, me, "standing");
    hurt(world, foe, me, me.maxHp * 0.7, false, "true");
    expect(me.shield).toBeCloseTo(me.maxHp * 0.15);
    hurt(world, foe, me, me.shield + 5, false, "true");
    expect(me.shield).toBe(0);
  });

  it("thorns hurt whoever attacks, even two coats don't go on forever", () => {
    const { world, me, foe } = moor();
    give(world, me, "thorns");
    give(world, foe, "thorns");
    foe.magicResist = 0;
    hurt(world, foe, me, 10, false, "true", "attack");
    expect(foe.maxHp - foe.hp).toBeCloseTo(THORNS(me));
    expect(me.maxHp - me.hp).toBeCloseTo(10);
  });

  it("a Fog Cloak heals after 6 quiet seconds", () => {
    const { world, me, foe } = moor();
    give(world, me, "fog");
    me.pos = { x: -20, z: 0 };
    foe.pos = { x: 30, z: 0 };
    hurt(world, foe, me, 300, false, "true");
    const { hp } = me;
    run(world, 5.9);
    expect(me.hp).toBeCloseTo(hp);
    run(world, 2.1);
    expect(me.hp - hp).toBeCloseTo(me.maxHp * 0.06, 0);
  });

  it("a Cracked Bell slows attacks nearby, boots and candles make you quick", () => {
    const { world, me, friend, foe } = moor();
    me.pos = { x: 0, z: 0 };
    foe.pos = { x: 5, z: 0 };
    const slowly = attackTime(world, foe), walk = speedOf(world, me), wait = cooldownOf(me, "q");
    give(world, me, "bell", "pilgrim");
    expect(attackTime(world, foe)).toBeCloseTo(slowly / 0.8);
    foe.pos = { x: 20, z: 0 };
    expect(attackTime(world, foe)).toBeCloseTo(slowly);
    expect(speedOf(world, me) - walk).toBeCloseTo(0.6);
    expect(cooldownOf(me, "q")).toBeCloseTo(wait / 1.1);
    cast(world, me, "q", foe.pos);
    expect(me.cooldowns.q - world.time).toBeCloseTo(wait / 1.1);
    give(world, me, "ribbon");
    shield(world, friend, 50, 3, me);
    expect(friend.haste.amount).toBe(0.15);
    expect(me.haste.amount).toBe(0.15);
  });

  it("the Cup of Rain fills up when an enemy falls", () => {
    const { world, me, foe } = moor();
    give(world, me, "cup");
    me.mana = 0;
    hurt(world, me, foe, 99999, false, "true");
    expect(me.mana).toBeCloseTo(me.maxMana * CUP);
  });

  it("no item keeps working for the dead, and nobody ends up below zero", () => {
    const { world, me, foe } = moor();
    give(world, me, "foxfire", "kestrel", "hook", "sickle");
    foe.pos = { x: 2, z: 0 };
    foe.hp = 5;
    me.pos = { x: 0, z: 0 };
    attack(world, me, foe);
    run(world, 4);
    expect(foe.dead).toBe(true);
    expect([foe.hp, foe.foxfire]).toEqual([0, null]);
  });
});

it("the computer shops for itself, part by part", () => {
  const world = createWorld([["zella", "maren"], ["oru", "alina"]], 5), think = createAi(0, "fierce", 0), [me] = heroesOf(world, 0);
  think(world);
  expect(me.items.map((s) => s.id)).toEqual(["sprig"]);
  me.gold = 650;
  world.time = 5;
  think(world);
  expect(me.items.map((s) => s.id)).toEqual(["cup"]);
  gainXp(world, me, 1);
  // rich and far from anyone: goes home first
  me.pos = { x: -15, z: 0 };
  me.gold = 700;
  for (const u of heroesOf(world, 1)) u.pos = { x: 38, z: 0 };
  world.time = 10;
  think(world);
  expect(me.order).toMatchObject({ type: "move", to: { x: -40 } });
});
