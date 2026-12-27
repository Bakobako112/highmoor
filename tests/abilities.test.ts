import { describe, expect, it } from "vitest";
import { champion } from "../src/sim/champions";
import { gainXp, hurt, xpFor } from "../src/sim/combat";
import type { Unit, World } from "../src/sim/types";
import { attack, canCast, cast, createWorld, fireOf, heroOf, moveTo, step } from "../src/sim/world";

function duel(a: string, b: string, gap = 4) {
  const world = createWorld([a, b]);
  world.nextWave = Infinity;
  const [me, foe] = [heroOf(world, 0), heroOf(world, 1)];
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  return { world, me, foe };
}
function run(world: World, seconds: number) { for (let t = 0; t < seconds; t += 1 / 60) step(world, 1 / 60); }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };

describe("Oru", () => {
  it("Toll hits in a line and misses to the side", () => {
    const { world, me, foe } = duel("oru", "maren", 9);
    cast(world, me, "q", { x: 9, z: 0 });
    run(world, 1.2);
    expect(foe.hp).toBeLessThan(foe.maxHp - 40);
    const other = duel("oru", "maren", 9);
    cast(other.world, other.me, "q", { x: 0, z: 9 });
    run(other.world, 1.2);
    expect(other.foe.hp).toBe(other.foe.maxHp);
  });

  it("Muffle soaks damage and blocks slows", () => {
    const { world, me, foe } = duel("oru", "oru");
    cast(world, me, "w", me.pos);
    hurt(world, foe, me, 60);
    expect(me.hp).toBe(me.maxHp);
    cast(world, foe, "e", foe.pos);
    run(world, 0.6);
    expect(me.slow.until).toBeLessThan(world.time);
  });

  it("Downbeat pulls enemies in", () => {
    const { world, me, foe } = duel("oru", "maren", 6.5);
    cast(world, me, "e", me.pos);
    run(world, 1);
    expect(Math.hypot(foe.pos.x - me.pos.x, foe.pos.z - me.pos.z)).toBeLessThan(3);
  });

  it("the big ring needs level 3, hits twice and stuns on the way back", () => {
    const { world, me, foe } = duel("oru", "maren", 6);
    expect(cast(world, me, "r", me.pos)).toBe(false);
    levelTo(world, me, 3);
    foe.maxHp = foe.hp = 5000;
    expect(cast(world, me, "r", me.pos)).toBe(true);
    run(world, 1.4);
    const once = 5000 - foe.hp;
    expect(foe.stunUntil).toBe(0);
    run(world, 1.2);
    expect(5000 - foe.hp).toBeGreaterThan(once * 1.7);
    expect(foe.stunUntil).toBeGreaterThan(0);
  });

  it("every fourth hit chimes", () => {
    const { world, me, foe } = duel("oru", "oru", 2.5);
    foe.maxHp = foe.hp = 9000;
    let chimes = 0;
    attack(world, me, foe);
    for (let i = 0; i < 60 * 13; i++) { step(world, 1 / 60); chimes += world.events.filter((e) => e.type === "chime").length; world.events.length = 0; }
    expect(chimes).toBe(2);
  });
});

describe("Maren", () => {
  it("abilities set fire, and the next hit bursts", () => {
    const { world, me, foe } = duel("maren", "oru", 6);
    cast(world, me, "q", foe.pos);
    run(world, 0.8);
    expect(foe.burn).not.toBeNull();
    attack(world, me, foe);
    run(world, 0.8);
    expect(me.haste.until).toBeGreaterThan(world.time - 0.8);
  });

  it("Pole Vault moves at most 7 and never through the edge of the moor", () => {
    const { world, me } = duel("maren", "oru", 30);
    cast(world, me, "e", { x: 0, z: 90 });
    run(world, 1);
    expect(me.pos.z).toBeCloseTo(7, 0);
    me.pos = { x: 0, z: 18 };
    me.cooldowns.e = 0;
    cast(world, me, "e", { x: 0, z: 90 });
    run(world, 1);
    expect(me.pos.z).toBeLessThan(20);
  });

  it("lamps burst one after another", () => {
    const { world, me, foe } = duel("maren", "oru", 14);
    levelTo(world, me, 3);
    cast(world, me, "r", foe.pos);
    run(world, 0.9);
    expect(foe.hp).toBe(foe.maxHp);
    run(world, 0.8);
    expect(foe.hp).toBeLessThan(foe.maxHp - 60);
  });
});

describe("rules", () => {
  it("cooldowns, death and stuns stop casting", () => {
    const { world, me } = duel("oru", "maren");
    expect(cast(world, me, "q", { x: 5, z: 0 })).toBe(true);
    run(world, 0.5);
    expect(canCast(world, me, "q")).toBe(false);
    me.stunUntil = world.time + 1;
    expect(canCast(world, me, "w")).toBe(false);
    me.stunUntil = 0;
    me.dead = true;
    expect(canCast(world, me, "w")).toBe(false);
  });

  it("moving cancels a hit that has not landed", () => {
    const { world, me, foe } = duel("oru", "maren", 3);
    attack(world, me, foe);
    run(world, 0.1);
    moveTo(world, me, { x: -5, z: 0 });
    run(world, 0.6);
    expect(foe.hp).toBe(foe.maxHp);
  });

  it("champions come back at their hearth with full health", () => {
    const { world, me, foe } = duel("oru", "maren");
    hurt(world, foe, me, 99999);
    expect(me.dead).toBe(true);
    expect(foe.kills).toBe(1);
    run(world, 7);
    expect(me.dead).toBe(false);
    expect(me.hp).toBe(me.maxHp);
    expect(me.pos.x).toBeLessThan(-35);
  });

  it("the champion who did the work gets the kill, even if a fire lands the last hit", () => {
    const { world, me, foe } = duel("oru", "maren");
    hurt(world, me, foe, 100);
    hurt(world, fireOf(world, 0), foe, 99999);
    expect(me.kills).toBe(1);
    run(world, 9);
    hurt(world, fireOf(world, 0), foe, 99999);
    expect(me.kills).toBe(1);
  });

  it("a watchfire is hard to put out alone, and putting it out wins", () => {
    const { world, me } = duel("oru", "maren");
    const fire = fireOf(world, 1);
    hurt(world, me, fire, 100);
    expect(fire.maxHp - fire.hp).toBeLessThan(25);
    hurt(world, me, fire, 99999);
    expect(world.winner).toBe(0);
  });

  it("ability text works at every level", () => {
    for (const id of ["oru", "maren", "alina", "zella", "jessie", "wanderer", "mimi", "laura", "tiffany", "marten", "tayra"]) for (const a of Object.values(champion(id).abilities)) for (let l = 1; l <= 8; l++) {
      expect(a.text(l)).not.toMatch(/NaN|undefined/);
      expect(a.cooldown(l)).toBeGreaterThan(2);
    }
  });
});
