import { describe, expect, it } from "vitest";
import { gainXp, hurt, xpFor } from "../src/sim/combat";
import { STONES } from "../src/sim/map";
import type { Unit, World } from "../src/sim/types";
import { attack, canCast, cast, createWorld, fireOf, heroesOf, moveTo, speedOf, step } from "../src/sim/world";

function duel(gap = 6) {
  const world = createWorld(["jessie", ["oru", "maren"]]);
  world.nextWave = Infinity;
  const [me] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  other.pos = { x: 30, z: 0 };
  for (const u of [me, foe, other]) { u.hpRegen = 0; u.manaRegen = 0; }
  foe.maxHp = foe.hp = other.maxHp = other.hp = 5000;
  return { world, me, foe, other };
}
function run(world: World, seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) step(world, 1 / 60); }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const magic = (u: Unit) => 100 / (100 + u.magicResist);
const count = (world: World, type: string) => world.events.filter((e) => e.type === type).length;
const beasts = (world: World) => world.projectiles.filter((p) => p.look === "beast").length;

describe("Werewolf and Bestial Companions", () => {
  it("70 damage, a beast that bites for 20, and 15% more for hitting one champion", () => {
    const { world, me, foe } = duel();
    cast(world, me, "q", foe.pos);
    expect(me.mana).toBeCloseTo(470 - 50);
    run(world, 0.55);
    expect(5000 - foe.hp).toBeCloseTo(70 * magic(foe));
    expect(beasts(world)).toBe(1);
    run(world, 1.2);
    expect(count(world, "bite")).toBe(1);
    expect(5000 - foe.hp).toBeCloseTo((70 * 1.15 + 20) * magic(foe));
  });

  it("runs through two champions: no bonus, and only one beast", () => {
    const { world, me, foe, other } = duel(5);
    other.pos = { x: 8, z: 0 };
    cast(world, me, "q", foe.pos);
    run(world, 2);
    expect(count(world, "bite")).toBe(1);
    expect(5000 - foe.hp).toBeCloseTo((70 + 20) * magic(foe));
    expect(5000 - other.hp).toBeCloseTo(70 * magic(other));
  });

  it("the same enemy is bitten every 3 seconds at most", () => {
    const { world, me, foe } = duel();
    for (let i = 0; i < 2; i++) { cast(world, me, "q", foe.pos); run(world, 1.4); me.cooldowns.q = 0; }
    expect(count(world, "bite")).toBe(1);
    run(world, 1);
    cast(world, me, "q", foe.pos);
    run(world, 1.4);
    expect(count(world, "bite")).toBe(2);
  });

  it("goes 700 units and no further", () => {
    const { world, me, foe } = duel(14);
    cast(world, me, "q", foe.pos);
    run(world, 2);
    expect(foe.hp).toBe(5000);
  });
});

describe("Beastguard", () => {
  it("shields, speeds her up, and gives mana back if it holds", () => {
    const { world, me } = duel(30);
    const normal = speedOf(world, me);
    cast(world, me, "w", me.pos);
    expect(me.shield).toBe(80);
    expect(speedOf(world, me) / normal).toBeCloseTo(1.1);
    const { mana } = me;
    run(world, 3.05);
    expect(me.shield).toBe(0);
    expect(me.mana - mana).toBeCloseTo((470 - mana) * 0.04, 0);
    expect(speedOf(world, me)).toBe(normal);
  });

  it("a broken guard gives nothing", () => {
    const { world, me, foe } = duel(30);
    cast(world, me, "w", me.pos);
    const { mana } = me;
    hurt(world, foe, me, 200, false, "true");
    run(world, 0.05);
    expect(me.guard).toBeNull();
    run(world, 3);
    expect(me.mana).toBe(mana);
  });
});

describe("Bat Swarm", () => {
  it("8 bites in 4 seconds, one beast for each champion", () => {
    const { world, me, foe, other } = duel();
    other.pos = { x: 6, z: 2.4 };
    cast(world, me, "e", foe.pos);
    run(world, 4.6);
    expect(count(world, "bite")).toBe(2);
    // the last five land on someone who is Haunted, and so does nothing before that
    expect(5000 - foe.hp).toBeCloseTo((15 * 4 + 15 * 4 * 1.04 + 20) * magic(foe), 0);
  });

  it("Haunted needs 2 seconds inside without leaving, and lasts 3", () => {
    const { world, me, foe } = duel();
    cast(world, me, "e", foe.pos);
    run(world, 1.9);
    expect(foe.haunted).toBeNull();
    run(world, 0.5);
    expect(foe.haunted).not.toBeNull();
    const b = duel();
    cast(b.world, b.me, "e", b.foe.pos);
    run(b.world, 1.4);
    b.foe.pos = { x: 14, z: 0 };
    run(b.world, 0.5);
    b.foe.pos = { x: 6, z: 0 };
    run(b.world, 1.6);
    expect(b.foe.haunted).toBeNull();
    run(world, 2.2);
    foe.pos = { x: 14, z: 0 };
    run(world, 3.1);
    expect(foe.haunted!.until).toBeLessThan(world.time);
  });
});

describe("Beast Ascension", () => {
  function dragon(gap = 6) {
    const f = duel(gap);
    levelTo(f.world, f.me, 3);
    f.me.ap = 0;
    f.me.mana = f.me.maxMana;
    expect(cast(f.world, f.me, "r", f.me.pos)).toBe(true);
    run(f.world, 0.9);
    expect(f.me.dragonUntil).toBeCloseTo(f.world.time + 12, 0);
    return f;
  }

  it("40% faster, no spells, no attacks, no beasts", () => {
    const { world, me, foe } = dragon(9);
    expect(speedOf(world, me) / me.speed).toBeCloseTo(1.4);
    expect(["q", "w", "e", "r"].map((k) => canCast(world, me, k as "q"))).toEqual([false, false, false, false]);
    attack(world, me, foe);
    run(world, 3);
    expect(count(world, "swing")).toBe(0);
    expect(count(world, "bite")).toBe(0);
    // told to attack, she flies over them and burns
    expect(Math.hypot(me.pos.x - foe.pos.x, me.pos.z - foe.pos.z)).toBeLessThan(1);
    expect(foe.hp).toBeLessThan(5000);
  });

  it("40 a second below her, then 20 a second for 4 seconds after", () => {
    const { world, me, foe } = dragon(0.5);
    run(world, 2.45);
    const fire = 40 * 2.5, burned = 5000 - foe.hp;
    expect(burned).toBeGreaterThan(fire * magic(foe));
    moveTo(world, me, { x: -30, z: 0 });
    run(world, 1.5);
    const away = foe.hp;
    run(world, 1);
    expect(away - foe.hp).toBeCloseTo(20 * magic(foe), 0);
    run(world, 4);
    expect(foe.dragonfire).toBeNull();
  });

  it("heals 2% of what the fire does", () => {
    const { world, me } = dragon(0.5);
    me.hp = 300;
    me.hpRegen = 0;
    const before = world.events.filter((e) => e.type === "damage").length;
    run(world, 4);
    const hits = world.events.slice().filter((e) => e.type === "damage").length - before;
    expect(me.hp - 300).toBeCloseTo(hits * 20 * (100 / 132) * 0.02, 0);
  });

  it("flies straight over a standing stone and lands beside it", () => {
    const { world, me } = dragon(20);
    const s = STONES[6];
    me.pos = { x: s.x - 4, z: s.z };
    moveTo(world, me, { x: s.x + 4, z: s.z });
    let closest = 9;
    for (let i = 0; i < 90; i++) { step(world, 1 / 60); closest = Math.min(closest, Math.hypot(me.pos.x - s.x, me.pos.z - s.z)); }
    expect(closest).toBeLessThan(0.3);
    me.pos = { x: s.x, z: s.z + 0.1 };
    me.order = { type: "idle" };
    run(world, 12);
    expect(me.dragonUntil).toBe(0);
    expect(Math.hypot(me.pos.x - s.x, me.pos.z - s.z)).toBeGreaterThan(s.r);
    expect(canCast(world, me, "q")).toBe(true);
  });

  it("dying ends it", () => {
    const { world, me, foe } = dragon();
    hurt(world, foe, me, 99999, false, "true");
    expect(me.dragonUntil).toBe(0);
    expect(count(world, "human")).toBe(1);
    expect(fireOf(world, 1).hp).toBe(fireOf(world, 1).maxHp);
  });
});
