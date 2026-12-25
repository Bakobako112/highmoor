import { describe, expect, it } from "vitest";
import { canSee, gainXp, hurt, xpFor } from "../src/sim/combat";
import { abilityNow } from "../src/sim/champions";
import type { Unit, World } from "../src/sim/types";
import { attack, canCast, cast, createWorld, heroesOf, moveTo, step } from "../src/sim/world";

function duel(gap = 6) {
  const world = createWorld(["zella", ["oru", "maren"]]);
  world.nextWave = Infinity;
  const [me] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  other.pos = { x: 30, z: 0 };
  for (const u of [me, foe, other]) u.hpRegen = 0;
  foe.maxHp = foe.hp = 5000;
  return { world, me, foe, other };
}
function run(world: World, seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) step(world, 1 / 60); }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const count = (world: World, type: string) => world.events.filter((e) => e.type === type).length;
const ready = (u: Unit) => { u.cooldowns = { q: 0, w: 0, e: 0, r: 0 }; u.mana = u.maxMana; };

describe("Opposition", () => {
  it("every spell switches sides, in any order", () => {
    const { world, me } = duel(40);
    const seen: (string | null)[] = [me.phase];
    for (const key of ["q", "w", "e", "w"] as const) { cast(world, me, key, { x: 5, z: 0 }); run(world, 0.4); seen.push(me.phase); ready(me); }
    expect(seen).toEqual(["solar", "lunar", "solar", "lunar", "solar"]);
  });

  it("sun then moon makes an Eclipse and uses up both marks", () => {
    const { world, me, foe } = duel();
    cast(world, me, "q", foe.pos);
    run(world, 0.4);
    expect(foe.scorch).not.toBeNull();
    expect(count(world, "eclipse")).toBe(0);
    cast(world, me, "w", foe.pos);
    run(world, 1);
    expect(count(world, "eclipse")).toBe(1);
    expect([foe.scorch, foe.gloom]).toEqual([null, null]);
    expect(foe.revealedUntil).toBeGreaterThan(world.time);
  });

  it("moon then sun works too", () => {
    const { world, me, foe } = duel();
    me.phase = "lunar";
    cast(world, me, "q", foe.pos);
    run(world, 0.7);
    expect(foe.gloom).not.toBeNull();
    cast(world, me, "w", foe.pos);
    run(world, 1);
    expect(count(world, "eclipse")).toBe(1);
  });

  it("the same half twice, or too late, does not", () => {
    const { world, me, foe } = duel();
    cast(world, me, "q", foe.pos);
    run(world, 0.4);
    ready(me);
    me.phase = "solar";
    cast(world, me, "q", foe.pos);
    run(world, 4.6);
    expect(foe.scorch).toBeNull();
    me.phase = "lunar";
    ready(me);
    cast(world, me, "q", foe.pos);
    run(world, 0.8);
    expect(count(world, "eclipse")).toBe(0);
  });
});

describe("Q", () => {
  it("the lance is thin and long, the crescent wide and shorter", () => {
    const hits = (phase: "solar" | "lunar", pos: { x: number; z: number }) => {
      const { world, me, foe } = duel();
      me.phase = phase;
      foe.pos = pos;
      cast(world, me, "q", { x: 10, z: 0 });
      run(world, 1.4);
      return foe.hp < foe.maxHp;
    };
    expect([hits("solar", { x: 13, z: 0 }), hits("lunar", { x: 14, z: 0 })]).toEqual([true, false]);
    expect([hits("solar", { x: 6, z: 2.5 }), hits("lunar", { x: 6, z: 2.5 })]).toEqual([false, true]);
  });

  it("the lance hurts more on Gloom, the crescent slows more on Scorch", () => {
    const a = duel(), b = duel();
    b.foe.gloom = { source: -1, until: 99 };
    for (const { world, me, foe } of [a, b]) { cast(world, me, "q", foe.pos); run(world, 0.26); }
    expect((5000 - b.foe.hp) / (5000 - a.foe.hp)).toBeCloseTo(1.3, 1);
    const c = duel(), d = duel();
    d.foe.scorch = { source: -1, perSecond: 0, until: 99 };
    for (const { world, me, foe } of [c, d]) { world.units.push({ ...me, id: -1, dead: true, respawnAt: 999 }); me.phase = "lunar"; cast(world, me, "q", foe.pos); run(world, 0.7); }
    expect(c.foe.slow.amount).toBeCloseTo(0.25);
    expect(d.foe.slow.amount).toBeCloseTo(0.45);
  });
});

describe("W", () => {
  it("Daybreak hits hardest in the middle", () => {
    const dealt = (off: number) => { const { world, me, foe } = duel(); cast(world, me, "w", { x: 6 + off, z: 0 }); run(world, 0.88); return 5000 - foe.hp; };
    expect(dealt(0) / dealt(3)).toBeCloseTo(1.6, 1);
  });

  it("Moonfall dims, so a marksman has to come close", () => {
    const { world, me, other } = duel(20);
    other.pos = { x: 7.5, z: 0 };
    other.maxHp = other.hp = 5000;
    me.phase = "lunar";
    cast(world, me, "w", other.pos);
    run(world, 0.9);
    expect(other.dimUntil).toBeGreaterThan(world.time);
    other.slow.until = 0;
    attack(world, other, me);
    run(world, 0.1);
    expect(other.moving).toBe(true);
    run(world, 0.8);
    expect(Math.hypot(other.pos.x - me.pos.x, other.pos.z - me.pos.z)).toBeLessThan(6.5);
  });
});

describe("E", () => {
  it("Corona gives speed and one longer spell", () => {
    const { world, me } = duel(30);
    cast(world, me, "e", me.pos);
    expect(me.haste.amount).toBe(0.4);
    me.phase = "solar";
    expect(abilityNow(world, me, "q").range).toBeCloseTo(13 * 1.35);
    cast(world, me, "q", { x: 5, z: 0 });
    run(world, 0.3);
    me.phase = "solar";
    expect(abilityNow(world, me, "q").range).toBe(13);
  });

  it("Umbra hides her from anyone who is not close, until she attacks", () => {
    const { world, me, foe } = duel(7);
    me.phase = "lunar";
    attack(world, foe, me);
    cast(world, me, "e", me.pos);
    run(world, 0.1);
    expect(canSee(world, foe, me)).toBe(false);
    expect(foe.order.type).toBe("idle");
    foe.pos = { x: 3, z: 0 };
    expect(canSee(world, foe, me)).toBe(true);
    attack(world, me, foe);
    run(world, 0.1);
    expect(me.hiddenUntil).toBe(0);
  });

  it("E again blows up the shadow where she left it, for free", () => {
    const { world, me, foe } = duel(2.5);
    me.phase = "lunar";
    cast(world, me, "e", me.pos);
    const { mana } = me;
    moveTo(world, me, { x: -8, z: 0 });
    run(world, 1);
    expect(canCast(world, me, "e")).toBe(true);
    expect(cast(world, me, "e", me.pos)).toBe(true);
    expect(me.mana).toBeGreaterThanOrEqual(mana);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    expect(foe.gloom).not.toBeNull();
    expect(canCast(world, me, "e")).toBe(false);
  });

  it("a shadow nobody blows up just fades", () => {
    const { world, me, foe } = duel(2.5);
    me.phase = "lunar";
    cast(world, me, "e", me.pos);
    run(world, 4);
    expect(me.shadow).toBeNull();
    expect(foe.hp).toBe(foe.maxHp);
  });
});

describe("Total Eclipse", () => {
  it("one spell is both halves, and the end strikes whoever was eclipsed", () => {
    const { world, me, foe, other } = duel();
    levelTo(world, me, 3);
    cast(world, me, "r", me.pos);
    run(world, 0.65);
    cast(world, me, "q", foe.pos);
    run(world, 0.8);
    expect(count(world, "eclipse")).toBe(1);
    expect(foe.eclipsed).not.toBeNull();
    expect(me.phase).toBe("solar");
    const before = foe.hp;
    run(world, 5.5);
    expect(before - foe.hp).toBeGreaterThan(100);
    expect(count(world, "finale")).toBe(1);
    expect(other.hp).toBe(other.maxHp);
  });

  it("E gives speed, reach, hiding and a shadow all at once", () => {
    const { world, me, foe } = duel(2.5);
    levelTo(world, me, 3);
    cast(world, me, "r", me.pos);
    run(world, 0.65);
    cast(world, me, "e", me.pos);
    expect([me.haste.amount, me.longUntil > world.time, me.hiddenUntil > world.time, me.shadow !== null]).toEqual([0.4, true, true, true]);
    cast(world, me, "e", me.pos);
    expect(count(world, "eclipse")).toBe(1);
    expect(foe.hp).toBeLessThan(foe.maxHp);
  });
});

it("a dead enemy keeps no marks", () => {
  const { world, me, foe } = duel();
  cast(world, me, "q", foe.pos);
  run(world, 0.4);
  hurt(world, me, foe, 99999);
  expect([foe.dead, foe.scorch, foe.gloom]).toEqual([true, null, null]);
});
