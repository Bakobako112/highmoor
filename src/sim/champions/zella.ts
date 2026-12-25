import type { Champion } from ".";
import { enemiesOf, hurt, later, near, slow } from "../combat";
import { clampTo, direction, dist } from "../map";
import type { Phase, Unit, Vec, World } from "../types";

const rank = (level: number) => Math.round(((level - 1) * 4) / 7);
const lastRank = (level: number) => (level >= 8 ? 2 : level >= 5 ? 1 : 0);
const byLevel = (low: number, high: number, level: number) => low + ((high - low) * (level - 1)) / 7;
const n = Math.round;

// how long Scorch and Gloom wait for their other half
const MARK = 4;
const LONG = 1.35;
const LANCE = { hit: [80, 125, 170, 215, 260], ap: 0.7, range: 13, width: 1.3, bonus: 1.3 };
const CRESCENT = { hit: [65, 100, 135, 170, 205], ap: 0.55, range: 11, radius: 1.8, slow: [0.25, 0.3, 0.35, 0.4, 0.45], extra: 0.2 };
const DAYBREAK = { hit: [75, 115, 155, 195, 235], ap: 0.65, radius: 2.7, middle: 1.2, more: 1.6 };
const MOONFALL = { hit: [70, 105, 140, 175, 210], ap: 0.55, radius: 3.4, slow: 0.35, dim: 1.75 };
const SHADOW = { hit: [70, 105, 140, 175, 210], ap: 0.5, radius: 3 };
const FINALE = { hit: [150, 240, 330], ap: 0.55, seconds: [6, 7, 8] };
const W_RANGE = 10.5, FALL = 0.55;
const eclipseHit = (level: number, ap: number) => byLevel(60, 210, level) + ap * 0.45;

const isDual = (world: World, unit: Unit) => unit.dualUntil > world.time;
/** The halves this spell uses. Outside of her ultimate she switches after each one. */
function takeTurn(world: World, unit: Unit): Phase[] {
  if (isDual(world, unit)) return ["solar", "lunar"];
  const now = unit.phase!;
  unit.phase = now === "solar" ? "lunar" : "solar";
  return [now];
}
const reach = (world: World, unit: Unit, range: number) => (unit.longUntil > world.time ? range * LONG : range);

/** One half hits. If the other half is already there, the two make an Eclipse. */
function touch(world: World, unit: Unit, target: Unit, half: Phase, amount: number) {
  hurt(world, unit, target, half === "solar" ? amount * 1.1 : amount, true, "magic", "basic");
  if (target.dead || target.kind === "watchfire") return;
  if (half === "lunar") slow(world, target, 0.2, 1);
  const other = half === "solar" ? target.gloom : target.scorch;
  if (!other || other.source !== unit.id || other.until <= world.time) {
    if (half === "solar") target.scorch = { source: unit.id, perSecond: (byLevel(20, 70, unit.level) + unit.ap * 0.12) / MARK, until: world.time + MARK };
    else target.gloom = { source: unit.id, until: world.time + MARK };
    return;
  }
  target.scorch = target.gloom = null;
  target.hiddenUntil = 0;
  target.revealedUntil = world.time + 2;
  if (isDual(world, unit)) target.eclipsed = { by: unit.id, until: unit.dualUntil + 0.5 };
  world.events.push({ type: "eclipse", target: target.id });
  hurt(world, unit, target, eclipseHit(unit.level, unit.ap), true, "magic");
}

function lance(world: World, unit: Unit, d: Vec, range: number) {
  const from = { ...unit.pos }, to = { x: from.x + d.x * range, z: from.z + d.z * range };
  world.events.push({ type: "beam", unit: unit.id, from, to, width: LANCE.width });
  for (const u of enemiesOf(world, unit)) {
    const along = (u.pos.x - from.x) * d.x + (u.pos.z - from.z) * d.z, side = Math.abs((u.pos.x - from.x) * d.z - (u.pos.z - from.z) * d.x);
    if (along < -u.radius || along > range + u.radius || side > LANCE.width / 2 + u.radius) continue;
    const gloomy = u.gloom !== null && u.gloom.until > world.time;
    touch(world, unit, u, "solar", (LANCE.hit[rank(unit.level)] + unit.ap * LANCE.ap) * (gloomy ? LANCE.bonus : 1));
  }
}

function crescent(world: World, unit: Unit, d: Vec, range: number) {
  world.projectiles.push({
    id: world.nextId++, look: "crescent", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: d.x * 17, z: d.z * 17 },
    radius: CRESCENT.radius, left: range, target: null, hit: new Set(),
    onHit(w, u) {
      const k = rank(unit.level), scorched = u.scorch !== null && u.scorch.until > w.time;
      touch(w, unit, u, "lunar", CRESCENT.hit[k] + unit.ap * CRESCENT.ap);
      slow(w, u, CRESCENT.slow[k] + (scorched ? CRESCENT.extra : 0), 1.5);
    },
  });
}

function explode(world: World, unit: Unit) {
  const { pos } = unit.shadow!, halves: Phase[] = isDual(world, unit) ? ["lunar", "solar"] : ["lunar"];
  unit.shadow = null;
  world.events.push({ type: "land", unit: unit.id, key: "e", pos, radius: SHADOW.radius, mode: halves.length > 1 ? "both" : "lunar" });
  for (const u of near(world, unit, pos, SHADOW.radius)) for (const half of halves) touch(world, unit, u, half, (SHADOW.hit[rank(unit.level)] + unit.ap * SHADOW.ap) / halves.length);
}

export const zella: Champion = {
  id: "zella",
  name: "Zella",
  title: "The Eclipse Accomplice",
  kind: "human",
  role: "Mage",
  splash: "art/zella/splash.webp",
  phase: "solar",
  lore: [
    "The sun and the moon were never allowed to meet. Zella carried messages between them, and she always read them first.",
    "On the night of the fog they begged her for one minute together. She held them both still, the valley went dark, and nobody has forgiven her.",
    "She would do it again. One hand burns, the other one freezes, and when she brings them together the whole moor looks up.",
  ],
  stats: { maxHp: 624, damage: 51, range: 7.7, attackEvery: 1.6, speed: 6.1, armor: 24, magicResist: 30, hpRegen: 5.5, maxMana: 460, manaRegen: 9, radius: 0.75, ranged: true },
  growth: { maxHp: 102, maxMana: 46, hpRegen: 0.55, manaRegen: 0.9, damage: 3, attackSpeed: 0.02, armor: 4.5, magicResist: 1.3 },
  perGold: { ap: 5.7, maxHp: 4 },
  passive: { name: "Opposition", text: "Every spell switches her between sun and moon. Hit an enemy with both within 4 seconds and an Eclipse strikes them." },
  abilities: {
    q: {
      name: "Solar Lance / Lunar Crescent",
      text: (l, ap = 0) => `Sun: a long beam that burns for ${n((LANCE.hit[rank(l)] + ap * LANCE.ap) * 1.1)}. Moon: a wide crescent for ${n(CRESCENT.hit[rank(l)] + ap * CRESCENT.ap)} that slows by ${n(CRESCENT.slow[rank(l)] * 100)}%.`,
      cooldown: (l) => 6 - rank(l) * 0.4, mana: (l) => 50 + rank(l) * 5, castTime: 0.24, range: LANCE.range, aim: { shape: "line", width: LANCE.width },
      now(world, unit) {
        const moon = !isDual(world, unit) && unit.phase === "lunar";
        return { name: isDual(world, unit) ? "Lance and Crescent" : moon ? "Lunar Crescent" : "Solar Lance", range: reach(world, unit, moon ? CRESCENT.range : LANCE.range), aim: { shape: "line", width: moon || isDual(world, unit) ? CRESCENT.radius * 2 : LANCE.width } };
      },
      fire(world, unit, aim) {
        const d = direction(unit.pos, aim, unit.facing), long = reach(world, unit, 1);
        unit.longUntil = 0;
        for (const half of takeTurn(world, unit)) if (half === "solar") lance(world, unit, d, LANCE.range * long); else crescent(world, unit, d, CRESCENT.range * long);
      },
    },
    w: {
      name: "Daybreak / Moonfall",
      text: (l, ap = 0) => `Sun: light crashes down for ${n((DAYBREAK.hit[rank(l)] + ap * DAYBREAK.ap) * 1.1)}, more in the middle. Moon: darkness for ${n(MOONFALL.hit[rank(l)] + ap * MOONFALL.ap)} that slows and blinds.`,
      cooldown: (l) => 10 - rank(l) * 0.6, mana: (l) => 65 + rank(l) * 5, castTime: 0.2, range: W_RANGE, aim: { shape: "circle", radius: DAYBREAK.radius },
      now(world, unit) {
        const moon = !isDual(world, unit) && unit.phase === "lunar";
        return { name: isDual(world, unit) ? "Daybreak and Moonfall" : moon ? "Moonfall" : "Daybreak", range: reach(world, unit, W_RANGE), aim: { shape: "circle", radius: moon || isDual(world, unit) ? MOONFALL.radius : DAYBREAK.radius } };
      },
      fire(world, unit, aim) {
        const pos = clampTo(unit.pos, aim, reach(world, unit, W_RANGE)), k = rank(unit.level);
        unit.longUntil = 0;
        for (const half of takeTurn(world, unit)) {
          const radius = half === "solar" ? DAYBREAK.radius : MOONFALL.radius;
          world.events.push({ type: "sky", look: half, pos, radius, time: FALL });
          later(world, FALL, (w) => {
            w.events.push({ type: "land", unit: unit.id, key: "w", pos, radius, mode: half });
            for (const u of near(w, unit, pos, radius)) {
              if (half === "solar") touch(w, unit, u, half, (DAYBREAK.hit[k] + unit.ap * DAYBREAK.ap) * (dist(u.pos, pos) <= DAYBREAK.middle + u.radius ? DAYBREAK.more : 1));
              else {
                touch(w, unit, u, half, MOONFALL.hit[k] + unit.ap * MOONFALL.ap);
                slow(w, u, MOONFALL.slow, 1.5);
                if (u.kind === "champion" && !u.dead) u.dimUntil = w.time + MOONFALL.dim;
              }
            }
          });
        }
      },
    },
    e: {
      name: "Corona / Umbra",
      text: (l, ap = 0) => `Sun: speed, and a longer next spell. Moon: she hides and leaves a shadow. Press E again to blow it up for ${n(SHADOW.hit[rank(l)] + ap * SHADOW.ap)}.`,
      cooldown: (l) => 14 - rank(l), mana: () => 50, castTime: 0, range: 0, aim: { shape: "self", radius: 1.6 },
      now: (world, unit) => ({ name: unit.shadow ? "Blow up the shadow" : isDual(world, unit) ? "Corona and Umbra" : unit.phase === "lunar" ? "Umbra" : "Corona" }),
      again: { ready: (_world, unit) => unit.shadow !== null, fire: explode },
      fire(world, unit) {
        for (const half of takeTurn(world, unit)) {
          if (half === "solar") {
            unit.haste = { amount: 0.4, until: world.time + 2 };
            unit.longUntil = world.time + 4;
          } else {
            if (unit.haste.until < world.time) unit.haste = { amount: 0.3, until: world.time + 1.6 };
            unit.hiddenUntil = world.time + 1.6;
            unit.shadow = { pos: { ...unit.pos }, facing: unit.facing, until: world.time + 3.5 };
            unit.order = unit.order.type === "attack" ? { type: "idle" } : unit.order;
          }
        }
      },
    },
    r: {
      name: "Total Eclipse",
      text: (l, ap = 0) => `For ${FINALE.seconds[lastRank(l)]} seconds every spell is both sun and moon. At the end, each enemy she eclipsed takes ${n(FINALE.hit[lastRank(l)] + ap * FINALE.ap)} damage.`,
      cooldown: (l) => [75, 65, 55][lastRank(l)], mana: () => 100, castTime: 0.6, range: 0, aim: { shape: "everyone" },
      fire(world, unit) {
        const k = lastRank(unit.level), seconds = FINALE.seconds[k];
        unit.dualUntil = world.time + seconds;
        world.events.push({ type: "totality", unit: unit.id, pos: { ...unit.pos }, seconds });
        later(world, seconds, (w) => {
          const struck = w.units.filter((u) => !u.dead && u.eclipsed?.by === unit.id && u.eclipsed.until > w.time);
          w.events.push({ type: "finale", targets: struck.map((u) => u.id) });
          for (const u of struck) { u.eclipsed = null; hurt(w, unit, u, FINALE.hit[k] + unit.ap * FINALE.ap, true, "magic", "ult"); }
        });
      },
    },
  },
  onAttack(world, unit, target) {
    world.projectiles.push({
      id: world.nextId++, look: unit.phase === "lunar" ? "moon" : "sun", team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 },
      radius: 0.3, left: 40, target: target.id, hit: new Set(),
      onHit: (w, u) => hurt(w, unit, u, unit.damage, false, "physical", "attack"),
    });
  },
  think(world, unit, target, d) {
    const ready = (key: "q" | "w" | "e" | "r") => unit.cooldowns[key] <= world.time, dual = isDual(world, unit), moon = unit.phase === "lunar";
    if (unit.shadow && near(world, unit, unit.shadow.pos, SHADOW.radius - 0.4).some((u) => u.kind === "champion")) return "e";
    if (target.kind !== "champion") return unit.mana > unit.maxMana * 0.5 && d < 10 ? (ready("q") ? "q" : "w") : null;
    if (ready("r") && unit.level >= 3 && unit.mana > 220 && d < 9.5 && (ready("q") || ready("w")) && target.hp < target.maxHp * 0.8) return "r";
    if (ready("e") && !unit.shadow && (dual || (moon ? d < 5 : d > 9.5 && d < 13))) return "e";
    if (ready("w") && d < 9.5) return "w";
    return d < reach(world, unit, moon && !dual ? CRESCENT.range : LANCE.range) - 0.5 ? "q" : null;
  },
};
