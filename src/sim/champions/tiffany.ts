import type { Champion } from ".";
import { heal, hurt, later, near, resist, root, slow, wasTurned } from "../combat";
import { clampTo, direction, dist } from "../map";
import type { Unit, Vec, Via, World } from "../types";
import { far, lastRank, n, rank } from "./numbers";

// the gown itself: more damage, and one very good save
export const GOWN = { ap: 0.2, less: 0.7, seconds: 20, wait: 180 };
export const VANITY = 0.1;
const Q = { mana: [45, 50, 55, 60, 65], wait: [8, 7.5, 7, 6.5, 6], hit: [60, 90, 120, 150, 180], ap: [0.5, 0.55, 0.6, 0.65, 0.7], range: far(850), width: 1.05 };
const W = { mana: [60, 65, 70, 75, 80], wait: [14, 13, 12, 11, 10], heal: [70, 100, 130, 160, 190], ap: [0.25, 0.3, 0.35, 0.4, 0.45], above: 0.7, seconds: 4, range: far(700) };
const E = { mana: [60, 65, 70, 75, 80], wait: [12, 11, 10, 9, 8], hit: [70, 110, 150, 190, 230], ap: [0.45, 0.5, 0.55, 0.6, 0.65], tick: 20, tickAp: 0.08, seconds: 3, more: 1.25, pull: far(110), range: far(850), radius: far(260) };
const R = { mana: 100, wait: [140, 120, 100], hit: 30, ap: 0.1, last: [250, 400, 550], lastAp: [0.75, 0.9, 1.05], range: far(900), radius: far(600), seconds: 5, first: 0.9, every: 0.8, fall: 0.45 };
const DRESS = { slow: 0.4, slowFor: 1.5, sheer: 0.25, sheerFor: 4, burn: 15, burnAp: 0.05, burnFor: 3, drag: 0.3, dragFor: 3, root: 0.75 };
// matches are much shorter here, so the big spell comes back sooner
const R_SPEED = 1.35;

const ours = (world: World, unit: Unit) => world.units.filter((u) => u.kind === "champion" && u.team === unit.team && !u.dead);

/** One spell. The gown adds its damage the first time that spell hits somebody. */
function spell(unit: Unit) {
  const dressed = new Set<number>();
  return (world: World, target: Unit, amount: number, via: Via, big = true) => {
    const more = dressed.has(target.id) ? 0 : unit.ap * GOWN.ap;
    dressed.add(target.id);
    hurt(world, unit, target, amount + more, big, "magic", via);
  };
}

/** Fashion Rhythm: after three spells the next storm is a better one. */
function beat(world: World, unit: Unit) {
  if (unit.rhythm >= 3) return;
  unit.rhythm++;
  if (unit.rhythm === 3) world.events.push({ type: "rhythm", unit: unit.id });
}

// what each dress does to whoever it lands on
const DRESSES: ((world: World, unit: Unit, target: Unit) => void)[] = [
  (w, _, u) => slow(w, u, DRESS.slow, DRESS.slowFor),
  (w, _, u) => { u.sheer = { amount: DRESS.sheer, until: w.time + DRESS.sheerFor }; },
  (w, unit, u) => { u.crimson = { source: unit.id, perSecond: (DRESS.burn + unit.ap * DRESS.burnAp) * resist(u, "magic"), until: w.time + DRESS.burnFor }; },
  (w, _, u) => { u.drag = { amount: DRESS.drag, until: w.time + DRESS.dragFor }; },
  (w, _, u) => root(w, u, DRESS.root),
];

export const tiffany: Champion = {
  id: "tiffany",
  name: "Tiffany",
  title: "The Empress of Elegance",
  kind: "human",
  role: "Burst mage",
  splash: "art/tiffany/splash.webp",
  lore: [
    "Tiffany sewed her first gown from the curtains of a palace that had thrown her out. By spring, the queen was begging to be on her guest list.",
    "Every stitch she makes remembers something: a waltz, a slap, a promise somebody broke. Wear one of her dresses and you feel brave. Stand in front of one and you feel all the rest.",
    "She has come to the moor for her last show. The lighting is terrible, the audience is armed, and she has never been late for a finale.",
  ],
  stats: { maxHp: 440, damage: 52, range: far(525), attackEvery: 1.55, speed: 6.1, armor: 16, magicResist: 27, hpRegen: 5.5, maxMana: 400, manaRegen: 8, radius: 0.75, ranged: true },
  growth: { maxHp: 58, maxMana: 36, hpRegen: 0.55, manaRegen: 0.9, damage: 3, attackSpeed: 0.02, armor: 3, magicResist: 1.2, ap: 0 },
  passive: { name: "Couture Protection", text: "Her spells do 20% of her ability power as extra damage. A hit that would kill her wakes her gown instead: she takes 70% less damage for 20 seconds. Once every 180 seconds." },
  abilities: {
    q: {
      name: "Runway Ricochet",
      text: (l, ap = 0) => `Throws a crystal heel that comes back to her. It does ${n(Q.hit[rank(l)] + ap * Q.ap[rank(l)])} on the way out and again on the way back.`,
      cooldown: (l) => Q.wait[rank(l)], mana: (l) => Q.mana[rank(l)], castTime: 0.2, range: Q.range, aim: { shape: "line", width: Q.width * 2 },
      fire(world, unit, aim) {
        beat(world, unit);
        const d = direction(unit.pos, aim, unit.facing), k = rank(unit.level), strike = spell(unit);
        world.projectiles.push({
          id: world.nextId++, look: "heel", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: d.x * 19, z: d.z * 19 },
          radius: Q.width, left: Q.range, target: null, hit: new Set(), speed: 21, returns: true,
          onHit: (w, u) => strike(w, u, Q.hit[k] + unit.ap * Q.ap[k], "basic"),
        });
      },
    },
    w: {
      name: "Mirror, Mirror",
      text: (l, ap = 0) => `Heals herself or a friend for ${n(W.heal[rank(l)] + ap * W.ap[rank(l)])}. If they have more than 70% health, whatever is left over becomes a shield. Healing and shields on Tiffany are always 10% stronger.`,
      cooldown: (l) => W.wait[rank(l)], mana: (l) => W.mana[rank(l)], castTime: 0, range: W.range, aim: { shape: "friend" },
      fire(world, unit, aim) {
        beat(world, unit);
        const k = rank(unit.level), u = ours(world, unit).filter((x) => dist(x.pos, unit.pos) <= W.range + x.radius).sort((a, b) => dist(a.pos, aim) - dist(b.pos, aim))[0] ?? unit;
        world.events.push({ type: "powder", unit: unit.id, target: u.id });
        heal(world, u, W.heal[k] + unit.ap * W.ap[k], u.hp > u.maxHp * W.above ? { seconds: W.seconds } : undefined, unit);
      },
    },
    e: {
      name: "Couture Catastrophe",
      text: (l, ap = 0) => `A storm of clothes hits for ${n(E.hit[rank(l)] + ap * E.ap[rank(l)])}, then does ${n(E.tick + ap * E.tickAp)} a second to everyone inside for 3 seconds. After three spells the next storm hits 25% harder and pulls enemies to the middle.`,
      cooldown: (l) => E.wait[rank(l)], mana: (l) => E.mana[rank(l)], castTime: 0.25, range: E.range, aim: { shape: "circle", radius: E.radius },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, E.range), k = rank(unit.level), strike = spell(unit), grand = unit.rhythm >= 3;
        if (grand) unit.rhythm = 0; else beat(world, unit);
        world.events.push({ type: "storm", pos, radius: E.radius, seconds: E.seconds, grand });
        for (const u of near(world, unit, pos, E.radius)) {
          strike(world, u, (E.hit[k] + unit.ap * E.ap[k]) * (grand ? E.more : 1), "basic");
          if (grand && !u.dead && u.kind !== "watchfire") pull(world, u, pos);
        }
        // small steps, so walking out early helps
        for (let i = 1; i <= E.seconds * 2; i++) later(world, i / 2, (w) => {
          for (const u of near(w, unit, pos, E.radius)) if (u.kind !== "watchfire") hurt(w, unit, u, (E.tick + unit.ap * E.tickAp) / 2, false, "magic");
        });
      },
    },
    r: {
      name: "The Grand Collection",
      text: (l, ap = 0) => { const k = lastRank(l); return `Opens a show for 5 seconds. Five dresses fall on enemies inside, champions first, each for ${n(R.hit + ap * R.ap)}: one slows, one thins magic resist, one burns, one slows attacks and one roots. Then the whole stage goes up for ${n(R.last[k] + ap * R.lastAp[k])}.`; },
      cooldown: (l) => R.wait[lastRank(l)] / R_SPEED, mana: () => R.mana, castTime: 0.35, range: R.range, aim: { shape: "circle", radius: R.radius },
      fire(world, unit, aim) {
        beat(world, unit);
        const pos = clampTo(unit.pos, aim, R.range), k = lastRank(unit.level), strike = spell(unit);
        const guests = (w: World) => near(w, unit, pos, R.radius).filter((u) => u.kind !== "watchfire");
        world.events.push({ type: "venue", pos, radius: R.radius, seconds: R.seconds });
        DRESSES.forEach((wear, i) => later(world, R.first + i * R.every - R.fall, (w) => {
          const inside = guests(w), heroes = inside.filter((u) => u.kind === "champion"), from = heroes.length ? heroes : inside;
          const target = from[Math.floor(w.rng() * from.length)] as Unit | undefined;
          w.events.push({ type: "dress", look: i, pos: target ? { ...target.pos } : { ...pos }, target: target?.id ?? 0, time: R.fall });
          if (target) later(w, R.fall, (w2) => {
            if (target.dead || dist(target.pos, pos) > R.radius + target.radius) return;
            strike(w2, target, R.hit + unit.ap * R.ap, "ult");
            // a rainbow shield sends the dress back too
            if (!target.dead) wear(w2, unit, target);
          });
        }));
        later(world, R.seconds, (w) => {
          w.events.push({ type: "land", unit: unit.id, key: "r", pos, radius: R.radius });
          for (const u of near(w, unit, pos, R.radius)) strike(w, u, R.last[k] + unit.ap * R.lastAp[k], "ult");
        });
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: "pin", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit: (w, u) => hurt(w, unit, u, unit.damage, false, "physical", "attack"),
    });
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time;
    if (target.kind !== "champion") return unit.mana < unit.maxMana * 0.5 ? null : ready("q") && d < Q.range - 1 ? "q" : ready("e") && d < E.range ? "e" : null;
    const crowd = near(world, unit, target.pos, R.radius - 2).filter((u) => u.kind === "champion").length;
    if (ready("r") && unit.level >= 3 && unit.mana >= R.mana && d < R.range && (crowd > 1 || target.hp < target.maxHp * 0.7)) return "r";
    if (ready("e") && d < E.range - 0.5) return "e";
    return d < Q.range - 1 ? "q" : null;
  },
  // she helps, but she is not anybody's assistant
  carry: true,
  care(world, unit) {
    if (unit.cooldowns.w > world.time) return null;
    const worst = ours(world, unit).filter((u) => dist(u.pos, unit.pos) <= W.range).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    return worst && worst.hp < worst.maxHp * 0.62 ? { key: "w", aim: { ...worst.pos } } : null;
  },
};

function pull(world: World, unit: Unit, to: Vec) {
  if (wasTurned(world, unit) || unit.steadyUntil > world.time || unit.rootUntil > world.time || unit.dash) return;
  const d = dist(unit.pos, to), by = Math.min(E.pull, d);
  if (by > 0.1) unit.dash = { vx: ((to.x - unit.pos.x) / d) * 9, vz: ((to.z - unit.pos.z) / d) * 9, until: world.time + by / 9 };
}
