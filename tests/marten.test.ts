import { describe, expect, it } from "vitest";
import { canSee, gainXp, hurt, stun, xpFor } from "../src/sim/combat";
import { far } from "../src/sim/champions/numbers";
import { HEATHER, STONES } from "../src/sim/map";
import type { Unit, World } from "../src/sim/types";
import { attack, attackTime, cast, createWorld, heroesOf, moveTo, speedOf, step } from "../src/sim/world";

function night(gap = 3, foes = ["oru", "maren"]) {
  const world = createWorld([["marten", "zella"], foes]);
  world.nextWave = Infinity;
  const [me, friend] = heroesOf(world, 0), [foe, other] = heroesOf(world, 1);
  me.pos = { x: 0, z: 0 };
  foe.pos = { x: gap, z: 0 };
  friend.pos = { x: -14, z: -1 };
  other.pos = { x: 24, z: 4 };
  for (const u of [me, friend, foe, other]) { u.hpRegen = 0; u.growth = {}; u.armor = 0; u.magicResist = 0; u.maxHp = u.hp = 3000; }
  me.facing = 0;
  foe.stunUntil = Infinity;
  step(world, 1 / 60);
  return { world, me, friend, foe, other };
}
function run(world: World, seconds: number, each?: () => void) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { step(world, 1 / 60); each?.(); } }
const levelTo = (world: World, unit: Unit, level: number) => { while (unit.level < level) gainXp(world, unit, xpFor(unit.level)); };
const events = (world: World, type: string) => world.events.filter((e) => e.type === type);
const lost = (u: Unit) => 3000 - u.hp;
const together = (f: ReturnType<typeof night>) => { f.other.pos = { x: f.foe.pos.x + 2, z: 2 }; f.other.stunUntil = Infinity; };

describe("Hunter's Instinct", () => {
  it("marks somebody who is alone, and nobody who has a friend close by", () => {
    const f = night();
    hurt(f.world, f.me, f.foe, 10);
    expect(events(f.world, "scent")).toHaveLength(1);
    const g = night();
    together(g);
    hurt(g.world, g.me, g.foe, 10);
    expect(events(g.world, "scent")).toHaveLength(0);
  });

  it("runs at them 15% faster, only towards them, and hits 25% faster from further away", () => {
    const { world, me, foe, other } = night(6);
    const walk = speedOf(world, me), every = attackTime(world, me);
    hurt(world, me, foe, 10);
    expect(speedOf(world, me)).toBeCloseTo(walk * 1.15);
    me.facing = Math.PI;
    expect(speedOf(world, me)).toBeCloseTo(walk);
    attack(world, me, foe);
    expect(attackTime(world, me)).toBeCloseTo((every * (1 + me.attackSpeed)) / (1 + me.attackSpeed + 0.25));
    // the moment a friend arrives it is over
    other.pos = { x: 7, z: 2 };
    expect(attackTime(world, me)).toBeCloseTo(every);
  });

  it("three hits on somebody alone: he pounces for 30 and slows them", () => {
    const { world, me, foe } = night(2.6);
    attack(world, me, foe);
    const { hits } = { hits: 3 };
    run(world, 8, () => { if (events(world, "pounce").length) me.order = { type: "idle" }; });
    expect(events(world, "pounce")).toHaveLength(1);
    expect(events(world, "swing").length).toBeGreaterThanOrEqual(hits);
    expect(lost(foe)).toBeCloseTo(3 * me.damage + 30, 0);
  });

  it("a kill gives half of the cooldowns back and makes him fast", () => {
    const { world, me, foe } = night();
    hurt(world, me, foe, 10);
    me.cooldowns.e = world.time + 10;
    hurt(world, me, foe, 99999);
    expect(me.cooldowns.e - world.time).toBeCloseTo(5);
    expect(me.haste.amount).toBeCloseTo(0.4);
  });
});

describe("Raking Claws", () => {
  it("30, then 45 and a Hunt, and 30% attack speed for both", () => {
    const f = night(2.6), { world, me, foe } = f;
    together(f);
    const every = attackTime(world, me);
    cast(world, me, "q", foe.pos);
    expect(lost(foe)).toBeCloseTo(30);
    run(world, 0.3);
    expect(lost(foe)).toBeCloseTo(75);
    expect(me.hunted).toMatchObject({ target: foe.id, count: 1 });
    expect(attackTime(world, me)).toBeCloseTo((every * (1 + me.attackSpeed)) / (1.3 + me.attackSpeed));
  });

  it("does nothing to somebody behind him", () => {
    const { world, me, foe } = night(2.6);
    cast(world, me, "q", { x: -5, z: 0 });
    run(world, 0.3);
    expect(lost(foe)).toBe(0);
  });

  it("second press: 40 where he lands, 64 on somebody alone", () => {
    for (const friends of [true, false]) {
      const f = night(6), { world, me, foe } = f;
      if (friends) together(f);
      cast(world, me, "q", foe.pos);
      run(world, 0.4);
      expect(cast(world, me, "q", { x: 4.6, z: 0 })).toBe(true);
      run(world, 0.4);
      expect(lost(foe)).toBeCloseTo(friends ? 40 : 64);
      expect(me.pos.x).toBeGreaterThan(4);
      expect(cast(world, me, "q", foe.pos)).toBe(false);
    }
  });
});

describe("Nightstep", () => {
  it("hidden from afar for 3 seconds, and 35% faster", () => {
    const { world, me, foe } = night(8), walk = speedOf(world, me);
    cast(world, me, "w", me.pos);
    expect(canSee(world, foe, me)).toBe(false);
    expect(speedOf(world, me)).toBeCloseTo(walk * 1.35);
    foe.pos = { x: 3.5, z: 0 };
    expect(canSee(world, foe, me)).toBe(true);
    foe.pos = { x: 8, z: 0 };
    run(world, 3.1);
    expect(canSee(world, foe, me)).toBe(true);
  });

  it("slipping into heather makes it a second longer", () => {
    const { world, me } = night(30), h = HEATHER[0];
    me.pos = { x: h.x + h.r + 0.6, z: h.z };
    step(world, 1 / 60);
    cast(world, me, "w", me.pos);
    const { hiddenUntil } = me;
    moveTo(world, me, h);
    run(world, 0.6);
    expect(me.brush).toBe(0);
    expect(me.hiddenUntil - hiddenUntil).toBeCloseTo(1);
  });

  it("a stone in between hides him from much closer", () => {
    const { world, me, foe } = night(), s = STONES[6];
    me.pos = { x: s.x - s.r - 0.8, z: s.z };
    foe.pos = { x: s.x + s.r + 0.6, z: s.z };
    cast(world, me, "w", me.pos);
    expect(canSee(world, foe, me)).toBe(false);
    foe.pos = { x: s.x - s.r - 0.8, z: s.z + 3 };
    expect(canSee(world, foe, me)).toBe(true);
  });

  it("the next hit is a lunge from further away: 40 more and 2 Hunts, and a cripple from behind", () => {
    for (const behind of [true, false]) {
      const f = night(5.6), { world, me, foe } = f;
      together(f);
      foe.facing = behind ? 0 : Math.PI;
      cast(world, me, "w", me.pos);
      attack(world, me, foe);
      run(world, 0.75, () => { if (events(world, "lunge").length) me.order = { type: "idle" }; });
      expect(events(world, "lunge")).toHaveLength(1);
      expect(lost(foe)).toBeCloseTo(me.damage + 40);
      expect(me.hunted.count).toBe(2);
      expect(foe.slow.amount).toBeCloseTo(behind ? 0.4 : 0);
      expect(me.hiddenUntil).toBe(0);
    }
  });
});

describe("Claw the Heights", () => {
  const stone = STONES[6];
  function up(foes?: string[]) {
    const f = night(3, foes);
    f.me.pos = { x: stone.x, z: stone.z - 6 };
    f.foe.pos = { x: stone.x + 7, z: stone.z };
    cast(f.world, f.me, "e", stone);
    run(f.world, 0.4);
    return f;
  }

  it("holds on to a stone, cannot attack there, and nobody can target him", () => {
    const { world, me, foe } = up();
    expect(me.cling?.stone).toBe(6);
    expect(cast(world, me, "q", foe.pos)).toBe(false);
    attack(world, me, foe);
    foe.stunUntil = 0;
    attack(world, foe, me);
    run(world, 1);
    expect(events(world, "swing")).toHaveLength(0);
    expect(foe.order.type).toBe("idle");
    // but he can climb around it
    expect(me.pos.x).toBeGreaterThan(stone.x + 1);
    run(world, 1.6);
    expect(me.cling).toBeNull();
  });

  it("jumps off it into somebody: 50, a shove and a Hunt", () => {
    const f = up(), { world, me, foe } = f;
    together(f);
    const { x } = foe.pos;
    expect(cast(world, me, "e", { x: foe.pos.x + 2, z: foe.pos.z })).toBe(true);
    run(world, 0.7, () => { if (events(world, "slam").length) { me.order = { type: "idle" }; me.windup = null; } });
    expect(lost(foe)).toBeCloseTo(50, 0);
    expect(foe.pos.x).toBeGreaterThan(x + 1);
    expect(events(world, "slam")).toHaveLength(1);
    expect(me.cooldowns.e).toBeGreaterThan(world.time + 10);
  });

  it("from stone to stone, three times at most", () => {
    const { world, me } = up();
    let clings = 1;
    for (const i of [11, 6, 11]) {
      me.pos = { x: STONES[me.cling!.stone].x + 1, z: STONES[me.cling!.stone].z + 1.6 };
      if (!cast(world, me, "e", STONES[i])) break;
      run(world, 0.7);
      if (!me.cling) break;
      clings++;
    }
    expect(clings).toBe(3);
  });

  it("without a stone it is only a jump, and a stun throws him off", () => {
    const f = night(20);
    cast(f.world, f.me, "e", { x: 5, z: 0 });
    run(f.world, 0.5);
    expect(f.me.pos.x).toBeCloseTo(5, 0);
    expect(f.me.cling).toBeNull();
    const g = up();
    stun(g.world, g.me, 1);
    run(g.world, 0.1);
    expect(g.me.cling).toBeNull();
  });
});

describe("Midnight Hunt", () => {
  function hunt(gap = 9, level = 3) { const f = night(gap); levelTo(f.world, f.me, level); f.me.maxHp = f.me.hp = 3000; f.me.facing = 0; expect(cast(f.world, f.me, "r", f.foe.pos)).toBe(true); step(f.world, 1 / 60); return f; }

  it("40% faster at the prey, 30% faster attacks, and spells come back sooner", () => {
    const { world, me, foe } = hunt();
    expect(me.prowl?.prey).toBe(foe.id);
    expect(speedOf(world, me)).toBeCloseTo(me.speed * 1.4);
    expect(attackTime(world, me)).toBeCloseTo(me.attackEvery / (1.3 + me.attackSpeed));
    me.cooldowns.w = world.time + 6;
    run(world, 2);
    expect(me.cooldowns.w - world.time).toBeCloseTo(3, 1);
  });

  it("the prey sees less and cannot hide", () => {
    const { world, me, foe } = hunt();
    expect(foe.dimUntil).toBeGreaterThan(world.time);
    expect(foe.dimTo).toBeCloseTo(far(520));
    foe.hiddenUntil = world.time + 5;
    expect(canSee(world, me, foe)).toBe(true);
    run(world, 2.2);
    expect(events(world, "footprint").length).toBeGreaterThanOrEqual(2);
  });

  it("when he reaches them nothing can touch him, and the last claw counts missing health", () => {
    const { world, me, foe } = hunt(6);
    foe.hp = 2000;
    moveTo(world, me, foe.pos);
    let touched = false;
    run(world, 2.4, () => { if (me.awayUntil > world.time) { touched = true; hurt(world, foe, me, 500); } if (events(world, "claw").length > 5) me.order = { type: "idle" }; });
    expect(touched).toBe(true);
    expect(me.hp).toBe(3000);
    expect(events(world, "claw")).toHaveLength(6);
    // five claws for 12, then 100 and 16% of what is missing
    expect(2000 - foe.hp).toBeCloseTo(60 + 100 + (1000 + 60) * 0.16, 0);
  });

  it("if the prey falls it goes on, once, for 60% of the time", () => {
    const { world, me, foe, other } = hunt();
    other.pos = { x: 8, z: 3 };
    hurt(world, me, foe, 99999);
    expect(events(world, "continues")).toHaveLength(1);
    expect(cast(world, me, "r", other.pos)).toBe(true);
    expect(me.prowl).toMatchObject({ prey: other.id, used: true });
    expect(me.prowl!.until - world.time).toBeCloseTo(3.6);
    hurt(world, me, other, 99999);
    expect(cast(world, me, "r", other.pos)).toBe(false);
  });

  it("nobody in reach: nothing is spent", () => {
    const f = night(30);
    levelTo(f.world, f.me, 3);
    f.other.pos = { x: 34, z: 3 };
    cast(f.world, f.me, "r", f.foe.pos);
    expect(f.me.prowl).toBeNull();
    expect(f.me.cooldowns.r - f.world.time).toBeLessThan(1);
  });
});

describe("tall heather", () => {
  it("hides anybody, until they attack, somebody comes close or walks in too", () => {
    const { world, me, friend, foe } = night(), h = HEATHER[1];
    foe.pos = { x: h.x, z: h.z };
    step(world, 1 / 60);
    expect(canSee(world, me, foe)).toBe(false);
    foe.loudUntil = world.time + 1;
    expect(canSee(world, me, foe)).toBe(true);
    foe.loudUntil = 0;
    friend.pos = { x: h.x - 2, z: h.z };
    step(world, 1 / 60);
    expect(canSee(world, me, foe)).toBe(true);
  });
});
