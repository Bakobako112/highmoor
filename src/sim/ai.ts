import { champion } from "./champions";
import { canSee } from "./combat";
import { dist, HEARTH, laneZ } from "./map";
import { buyNext, canShop, costFor, nextFor } from "./shop";
import type { Team, Unit, Vec, World } from "./types";
import { attack, canCast, cast, fireOf, heroesOf, moveTo, speedOf } from "./world";

export type Skill = "calm" | "fierce";
const SKILL = {
  calm: { think: 0.5, miss: 2.6, castChance: 0.35, brave: 0.85, lead: 0 },
  fierce: { think: 0.18, miss: 0.7, castChance: 0.9, brave: 1.1, lead: 0.4 },
};

export function createAi(team: Team, skill: Skill, slot = 0) {
  const s = SKILL[skill];
  let next = 0;
  let resting = false, shopping = false;
  const might = (list: Unit[]) => list.reduce((sum, u) => sum + (u.hp / u.maxHp) * (1 + u.level * 0.12), 0);

  return function think(world: World) {
    if (world.time < next) return;
    next = world.time + s.think * (0.8 + world.rng() * 0.4);
    const ours = heroesOf(world, team), theirs = heroesOf(world, team === 0 ? 1 : 0).filter((u) => !u.dead && canSee(world, ours[slot], u));
    const me = ours[slot];
    if (canShop(world, me)) { while (buyNext(world, me)); shopping = false; }
    if (me.dead || me.casting || me.dash || me.charge) return;
    // the closest one, or a weaker one a bit further away
    const foe = theirs.sort((a, b) => dist(me.pos, a.pos) + (a.hp / a.maxHp) * 4 - dist(me.pos, b.pos) - (b.hp / b.maxHp) * 4)[0] as Unit | undefined;
    const theirFire = fireOf(world, team === 0 ? 1 : 0);
    const side = team === 0 ? 1 : -1;
    const d = foe ? dist(me.pos, foe.pos) : Infinity;

    const dangerousFor = (u: Unit, pos: Vec) => dist(pos, theirFire.pos) < theirFire.range + 1 && dist(u.pos, theirFire.pos) < theirFire.range + 6 && !world.units.some((x) => x.kind === "lantern" && x.team === team && !x.dead && dist(x.pos, theirFire.pos) < theirFire.range);
    // nobody can see me, get out of here
    if (me.hiddenUntil > world.time && me.stalk <= world.time && foe && d < 9) { if (me.shadow) tryCast(world, me, foe); return moveTo(world, me, { x: me.pos.x - side * 6, z: me.pos.z }); }
    if (me.dragonUntil > world.time) {
      // burn whoever is closest, and lanterns if nobody is
      const prey = foe && d < 17 ? foe : world.units.filter((u) => u.kind === "lantern" && u.team !== team && !u.dead).sort((a, b) => dist(a.pos, me.pos) - dist(b.pos, me.pos))[0];
      // home in time: hurt, outnumbered, or almost human again
      const crowd = theirs.filter((u) => dist(u.pos, me.pos) < 8).length, together = ours.filter((u) => !u.dead && dist(u.pos, me.pos) < 11).length;
      const leave = !prey || me.hp < me.maxHp * (crowd > together ? 0.6 : 0.38) || me.dragonUntil - world.time < 1.5 || dangerousFor(me, prey.pos);
      return moveTo(world, me, leave ? HEARTH[team] : prey.pos);
    }
    // supports look after their friend before anything else
    const { care } = champion(me.champion!), friend = ours.find((u) => u !== me && !u.dead);
    const help = care?.(world, me);
    if (help && world.rng() < s.castChance && canCast(world, me, help.key)) { cast(world, me, help.key, help.aim); return; }
    if (me.hp < me.maxHp * 0.27) resting = true;
    if (me.hp > me.maxHp * 0.9 && me.mana >= me.maxMana * 0.8) resting = false;
    // enough gold for something good, and nobody around to fight
    const want = nextFor(me);
    if (want && !shopping && d > 14 && me.gold >= costFor(me, want).cost) shopping = true;
    if (resting || shopping) {
      if (foe && d < 7) tryCast(world, me, foe);
      return moveTo(world, me, HEARTH[team]);
    }

    const friends = world.units.filter((u) => u.kind === "lantern" && u.team === team && !u.dead);
    const front = friends.length ? Math.max(...friends.map((u) => u.pos.x * side)) : -25;
    const shielded = friends.some((u) => dist(u.pos, theirFire.pos) < theirFire.range);
    const dangerous = (pos: Vec) => !shielded && dist(pos, theirFire.pos) < theirFire.range + 1.5;
    if (dangerous(me.pos)) return moveTo(world, me, { x: me.pos.x - side * 8, z: laneZ(me.pos.x - side * 8) });

    if (me.support && friend && dist(me.pos, friend.pos) > 7.5 && !dangerous(friend.pos)) return moveTo(world, me, { x: friend.pos.x - side * 3.5, z: friend.pos.z });

    if (foe && d < 12.5 && !dangerous(foe.pos)) {
      const us = might(ours.filter((u) => !u.dead && (u === me || dist(u.pos, me.pos) < 11))), them = might(theirs.filter((u) => dist(u.pos, foe.pos) < 11));
      if (us * s.brave > them * 0.85 || d < 5) {
        tryCast(world, me, foe);
        // archers keep their distance
        if (me.ranged && d < 4 && me.nextAttack > world.time + 0.3) return moveTo(world, me, { x: me.pos.x - side * 5, z: me.pos.z });
        return attack(world, me, foe);
      }
    }

    const prey = world.units
      .filter((u) => u.kind === "lantern" && u.team !== team && !u.dead && dist(u.pos, me.pos) < 13 && !dangerous(u.pos))
      .sort((a, b) => a.hp - b.hp)[0];
    if (prey) { if (world.rng() < 0.25) tryCast(world, me, prey); return attack(world, me, prey); }
    if (shielded && dist(me.pos, theirFire.pos) < 16) return attack(world, me, theirFire);
    const x = side * Math.max(-34, Math.min(front - 2.5, 24));
    moveTo(world, me, { x, z: laneZ(x) + (slot ? 2 : 0) });
  };

  function tryCast(world: World, me: Unit, target: Unit) {
    const d = dist(me.pos, target.pos);
    if (world.rng() > s.castChance || (me.dimUntil > world.time && d > me.dimTo)) return;
    const key = champion(me.champion!).think(world, me, target, d);
    if (!key || !canCast(world, me, key)) return;
    // aims where a walking target will be
    const spot = champion(me.champion!).point?.(world, me, target, key);
    if (spot) { cast(world, me, key, spot); return; }
    const off = () => (world.rng() - 0.5) * 2 * s.miss, ahead = target.moving ? speedOf(world, target) * s.lead : 0;
    cast(world, me, key, { x: target.pos.x + Math.cos(target.facing) * ahead + off(), z: target.pos.z + Math.sin(target.facing) * ahead + off() });
  }
}
