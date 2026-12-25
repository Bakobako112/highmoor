import { champion } from "./champions";
import { dist, HEARTH, laneZ } from "./map";
import type { Team, Unit, Vec, World } from "./types";
import { attack, canCast, cast, fireOf, heroOf, moveTo } from "./world";

export type Skill = "calm" | "fierce";
const SKILL = {
  calm: { think: 0.5, miss: 2.6, castChance: 0.35, brave: 0.85 },
  fierce: { think: 0.18, miss: 0.7, castChance: 0.9, brave: 1.1 },
};

export function createAi(team: Team, skill: Skill) {
  const s = SKILL[skill];
  let next = 0;
  let resting = false;

  return function think(world: World) {
    if (world.time < next) return;
    next = world.time + s.think * (0.8 + world.rng() * 0.4);
    const me = heroOf(world, team);
    if (me.dead || me.casting || me.dash) return;
    const foe = heroOf(world, team === 0 ? 1 : 0);
    const theirFire = fireOf(world, team === 0 ? 1 : 0);
    const side = team === 0 ? 1 : -1;

    if (me.hp < me.maxHp * 0.27) resting = true;
    if (me.hp > me.maxHp * 0.9) resting = false;
    if (resting) {
      if (!foe.dead && dist(me.pos, foe.pos) < 7) tryCast(world, me, foe);
      return moveTo(world, me, HEARTH[team]);
    }

    const friends = world.units.filter((u) => u.kind === "lantern" && u.team === team && !u.dead);
    const front = friends.length ? Math.max(...friends.map((u) => u.pos.x * side)) : -25;
    const shielded = friends.some((u) => dist(u.pos, theirFire.pos) < theirFire.range);
    const dangerous = (pos: Vec) => !shielded && dist(pos, theirFire.pos) < theirFire.range + 1.5;
    if (dangerous(me.pos)) return moveTo(world, me, { x: me.pos.x - side * 8, z: laneZ(me.pos.x - side * 8) });

    const d = dist(me.pos, foe.pos);
    const strong = (me.hp / me.maxHp) * (1 + me.level * 0.12) * s.brave > (foe.hp / foe.maxHp) * (1 + foe.level * 0.12) * 0.85;
    if (!foe.dead && d < 12.5 && (strong || d < 5) && !dangerous(foe.pos)) {
      tryCast(world, me, foe);
      // archers keep their distance
      if (me.ranged && d < 4 && me.nextAttack > world.time + 0.3) return moveTo(world, me, { x: me.pos.x - side * 5, z: me.pos.z });
      return attack(world, me, foe);
    }

    const prey = world.units
      .filter((u) => u.kind === "lantern" && u.team !== team && !u.dead && dist(u.pos, me.pos) < 13 && !dangerous(u.pos))
      .sort((a, b) => a.hp - b.hp)[0];
    if (prey) { if (world.rng() < 0.25) tryCast(world, me, prey); return attack(world, me, prey); }
    if (shielded && dist(me.pos, theirFire.pos) < 16) return attack(world, me, theirFire);
    const x = side * Math.max(-34, Math.min(front - 2.5, 24));
    moveTo(world, me, { x, z: laneZ(x) });
  };

  function tryCast(world: World, me: Unit, target: Unit) {
    if (world.rng() > s.castChance) return;
    const key = champion(me.champion!).think(world, me, target, dist(me.pos, target.pos));
    if (!key || !canCast(world, me, key)) return;
    const off = () => (world.rng() - 0.5) * 2 * s.miss;
    cast(world, me, key, { x: target.pos.x + off(), z: target.pos.z + off() });
  }
}
