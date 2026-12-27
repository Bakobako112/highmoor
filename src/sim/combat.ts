import { caught, hunting, smell, STALK } from "./champions/marten";
import { shrink, TENACITY } from "./champions/tayra";
import { GOWN, VANITY } from "./champions/tiffany";
import { CROWN, CUP, FOX, has, HOOK, KIND, MAUL, MIRROR, NETTLE, RIBBON, SICKLE, STONE, THIRD, THORNS } from "./items";
import { dist, stoneBetween } from "./map";
import { type Blessing, type DamageKind, type Growth, HARM, type Projectile, type Unit, type Vec, type Via, type World } from "./types";

export const MAX_LEVEL = 8;
export const R_LEVEL = 3;
export const xpFor = (level: number) => 70 + level * 45;

export const byId = (world: World, id: number) => world.units.find((u) => u.id === id);
export const enemiesOf = (world: World, unit: { team: number }) => world.units.filter((u) => !u.dead && u.team !== unit.team && u.awayUntil <= world.time);
export const near = (world: World, unit: { team: number }, pos: Vec, radius: number) =>
  enemiesOf(world, unit).filter((u) => dist(u.pos, pos) <= radius + u.radius);

// long matches have to end some time: both watchfires get weaker
export const BURN_LOW = 900;

// a hidden champion is only seen up close, a dimmed one only sees what is close
export const HIDE_RANGE = 4;
export const DIM_SIGHT = 5;
export const HEATHER_SIGHT = 2.4;
export function canSee(world: World, unit: Unit, target: Unit) {
  const now = world.time, d = dist(unit.pos, target.pos) - target.radius, hunt = hunting(world, unit);
  if (hunt?.prey === target.id) return true;
  if (target.hiddenUntil > now && d > (target.champion === "marten" && stoneBetween(unit.pos, target.pos) ? STALK.behindStone : HIDE_RANGE)) return false;
  if (target.brush < 0 || target.loudUntil > now || d <= HEATHER_SIGHT || target.brush === unit.brush || (hunt && d < 14)) return true;
  // a friend in there tells the others
  return world.units.some((u) => u.team === unit.team && !u.dead && (u.brush === target.brush || dist(u.pos, target.pos) <= HEATHER_SIGHT + target.radius));
}
/** Seen, and not up on a stone or gone. */
export const canTarget = (world: World, unit: Unit, target: Unit) => !target.cling && target.awayUntil <= world.time && canSee(world, unit, target);

export function later(world: World, seconds: number, run: (world: World) => void) {
  world.timers.push({ at: world.time + seconds, run });
}

// the void doesn't hold still for long
const tough = (world: World, unit: Unit) => (unit.titan && unit.titan.until > world.time ? 1 - TENACITY : 1);

export function slow(world: World, unit: Unit, amount: number, seconds: number) {
  if (unit.kind === "watchfire" || unit.steadyUntil > world.time) return;
  seconds *= tough(world, unit);
  const current = unit.slow.until > world.time ? unit.slow.amount : 0;
  unit.slow = { amount: Math.max(current, amount), until: Math.max(unit.slow.until, world.time + seconds) };
}

/** Hard control: whatever they were casting is lost. */
export function interrupt(world: World, unit: Unit) {
  if (unit.casting) world.events.push({ type: "interrupted", unit: unit.id, key: unit.casting.key });
  unit.casting = null;
}

export function stun(world: World, unit: Unit, seconds: number) {
  if (unit.kind === "watchfire") return;
  unit.stunUntil = Math.max(unit.stunUntil, world.time + seconds * tough(world, unit));
  interrupt(world, unit);
  unit.windup = null;
}

/** Feet stuck to the ground. They can still fight. */
export function root(world: World, unit: Unit, seconds: number) {
  if (unit.kind === "watchfire" || unit.dead) return;
  unit.rootUntil = Math.max(unit.rootUntil, world.time + seconds * tough(world, unit));
  unit.dash = null;
  world.events.push({ type: "rooted", unit: unit.id });
}

// healing and shields are stronger if whoever gives them stands in a garden or carries a Kind Lantern
const power = (world: World, from: Unit) => 1 + (from.garden.until > world.time ? from.garden.power : 0) + (has(from, "kind") ? KIND : 0);

function helped(world: World, unit: Unit, from: Unit) {
  unit.helpedBy.set(from.id, world.time);
  if (has(from, "ribbon")) for (const u of [unit, from]) if (u.haste.until <= world.time || u.haste.amount <= RIBBON.speed) u.haste = { amount: RIBBON.speed, until: world.time + RIBBON.seconds };
}

// Tiffany gets more out of everything nice
const taken = (unit: Unit) => (unit.champion === "tiffany" ? 1 + VANITY : 1);

function cover(world: World, unit: Unit, amount: number, seconds: number) {
  unit.shield = (unit.shieldUntil > world.time ? unit.shield : 0) + amount;
  unit.shieldUntil = Math.max(unit.shieldUntil, world.time + seconds);
}

export function shield(world: World, unit: Unit, amount: number, seconds: number, from = unit) {
  cover(world, unit, amount * power(world, from) * taken(unit), seconds);
  if (from !== unit) helped(world, unit, from);
}

export function heal(world: World, unit: Unit, amount: number, spare?: { seconds: number }, from = unit) {
  if (unit.dead) return;
  amount *= power(world, from) * taken(unit) * (unit.nettleUntil > world.time ? 1 - NETTLE.less : 1);
  const used = Math.min(amount, unit.maxHp - unit.hp);
  if (from !== unit && used > 0) helped(world, unit, from);
  unit.hp += used;
  world.events.push({ type: "heal", target: unit.id, amount: Math.round(amount) });
  if (spare && amount > used) cover(world, unit, amount - used, spare.seconds);
}

export function bless(world: World, unit: Unit, b: Omit<Blessing, "until" | "ready"> & { seconds: number }) {
  const { seconds, ...rest } = b;
  unit.blessings = unit.blessings.filter((x) => x.name !== b.name);
  unit.blessings.push({ ...rest, until: world.time + seconds, ready: new Map() });
  world.events.push({ type: "blessed", unit: unit.id, name: b.name, seconds });
}

export function dash(world: World, unit: Unit, to: Vec, speed: number) {
  const d = dist(unit.pos, to);
  if (d < 0.05 || unit.kind === "watchfire" || unit.rootUntil > world.time) return;
  unit.dash = { vx: ((to.x - unit.pos.x) / d) * speed, vz: ((to.z - unit.pos.z) / d) * speed, until: world.time + d / speed };
}

// what a spell looks like on its way back, if it wasn't something that flies
const ECHO: Record<string, Projectile["look"]> = { alina: "star", zella: "crescent", jessie: "werewolf", wanderer: "miracle", maren: "ember", oru: "toll", mimi: "paw", laura: "lance", tiffany: "heel", marten: "claws", tayra: "horns" };
const ECHO_PART = 0.7;

/** Rainbow Ruff: true if this spell did nothing, because the target's shield took it. */
export function turnAside(world: World, source: Unit, target: Unit, amount: number, kind: DamageKind, bewitch = 0) {
  if (target.aside?.at === world.time && target.aside.from === source.id) return true;
  if (target.ruffUntil <= world.time || source.kind !== "champion" || source.team === target.team) return false;
  target.ruffUntil = 0;
  const before = Object.fromEntries(HARM.map((key) => [key, target[key]])) as Pick<Unit, (typeof HARM)[number]>;
  target.aside = { at: world.time, from: source.id, amount, kind, bewitch, look: world.striking?.owner === source.id ? world.striking.look : ECHO[source.champion!] ?? "star", before };
  world.turned.push(target);
  world.events.push({ type: "ruffed", unit: target.id, from: source.id });
  return true;
}
export const wasTurned = (world: World, target: Unit) => target.aside?.at === world.time;

/** Right after the spell: take back all it did, and send 70% of it home. */
function sendBack(world: World, unit: Unit) {
  const { aside } = unit;
  unit.aside = null;
  const caster = aside && byId(world, aside.from);
  if (!aside || !caster) return;
  const { before } = aside, now = world.time, left = (until: number) => (until - now) * ECHO_PART;
  const slowed = unit.slow !== before.slow ? { ...unit.slow } : null, stunned = unit.stunUntil > before.stunUntil ? left(unit.stunUntil) : 0, flying = unit.airUntil > before.airUntil, stuck = unit.rootUntil > before.rootUntil ? left(unit.rootUntil) : 0, dim = unit.dimUntil > before.dimUntil ? left(unit.dimUntil) : 0;
  const fires = (["burn", "starburn", "scorch", "dragonfire", "crimson"] as const).flatMap((key) => { const f = unit[key]; return f && f !== before[key] ? [{ key, perSecond: f.perSecond * ECHO_PART, seconds: f.until - now }] : []; });
  const worn = (["sheer", "drag"] as const).flatMap((key) => { const f = unit[key]; return f && f !== before[key] ? [{ key, amount: f.amount * ECHO_PART, seconds: f.until - now }] : []; });
  Object.assign(unit, before);
  if (unit.dead || caster.dead) return;
  world.projectiles.push({
    id: world.nextId++, look: aside.look, team: unit.team, owner: unit.id, pos: { ...unit.pos }, vel: { x: 0, z: 0 }, speed: 17, radius: 0.6, left: 80, target: caster.id, hit: new Set(), rainbow: true,
    onHit(w, u) {
      if (aside.amount) hurt(w, unit, u, aside.amount * ECHO_PART, true, aside.kind, "basic");
      if (u.dead) return;
      if (slowed) slow(w, u, slowed.amount * ECHO_PART, slowed.until - now);
      if (stunned) { stun(w, u, stunned); if (flying) u.airUntil = w.time + stunned; }
      if (stuck) root(w, u, stuck);
      if (dim) u.dimUntil = w.time + dim;
      if (aside.bewitch) u.bewitched = { by: unit.id, until: w.time + aside.bewitch * ECHO_PART };
      for (const f of worn) u[f.key] = { amount: f.amount, until: w.time + f.seconds };
      for (const f of fires) u[f.key] = { source: unit.id, perSecond: f.perSecond, until: w.time + f.seconds };
    },
  });
}

export function settle(world: World) { for (const u of world.turned.splice(0)) sendBack(world, u); }

export const resist = (target: Unit, kind: DamageKind) => (kind === "true" ? 1 : 100 / (100 + (kind === "magic" ? target.magicResist * (1 - (target.sheer?.amount ?? 0)) : target.armor)));

/** How much of any damage still gets through, for those who are hard to hurt right now. */
export const softer = (world: World, target: Unit) => (target.motion.calmUntil > world.time ? 1 - target.motion.less : 1) * (target.gown.until > world.time ? 1 - GOWN.less : 1);

export function hurt(world: World, source: Unit, target: Unit, amount: number, big = false, kind: DamageKind = "physical", via: Via = "extra") {
  if (target.dead || world.winner !== null || target.awayUntil > world.time) return;
  if (target.aside?.at === world.time && target.aside.from === source.id && via !== "attack") return;
  if ((via === "basic" || via === "ult") && target.ruffUntil > world.time && turnAside(world, source, target, amount, kind)) return;
  const duel = source.kind === "champion" && target.kind === "champion" && source.team !== target.team;
  // small ticks don't use up the mirror
  if (duel && kind === "magic" && amount > 20 && has(target, "mirror") && (target.itemReady.mirror ?? 0) <= world.time) {
    target.itemReady.mirror = world.time + MIRROR;
    world.events.push({ type: "blocked", unit: target.id });
    return;
  }
  let left = amount * (kind === "physical" && via === "attack" && has(source, "maul") ? 100 / (100 + target.armor * (1 - MAUL)) : resist(target, kind));
  if (duel && has(source, "sickle") && target.hp < target.maxHp * SICKLE.below) left *= 1 + SICKLE.more;
  left *= softer(world, target);
  target.hurtAt = world.time;
  if (target.kind === "watchfire") {
    // the fire is hard to put out without lanterns next to it
    const helped = world.units.some((u) => u.kind === "lantern" && !u.dead && u.team !== target.team && dist(u.pos, target.pos) < 10);
    left *= (helped ? 0.8 : 0.25) * (world.time > BURN_LOW ? 2 : 1);
  }
  if (source.kind === "champion" && target.kind === "champion") {
    // hitting a friend is the fault of whoever cast the spell
    if (source.team === target.team) target.hurtBy.set(source.bewitched.by, world.time);
    else { source.lastHitChampionAt = world.time; target.hurtBy.set(source.id, world.time); }
  }
  world.events.push({ type: "damage", target: target.id, source: source.id, amount: Math.round(left), big });
  if (target.shield > 0 && target.shieldUntil > world.time) {
    const soaked = Math.min(target.shield, left);
    target.shield -= soaked;
    left -= soaked;
  }
  if (left >= target.hp && target.champion === "tiffany" && target.gown.ready <= world.time) {
    // not in this dress
    target.gown = { until: world.time + GOWN.seconds, ready: world.time + GOWN.wait };
    left = Math.min(left * (1 - GOWN.less), target.hp - 1);
    world.events.push({ type: "gown", unit: target.id, seconds: GOWN.seconds });
  }
  const { fragments } = target;
  if (left >= target.hp && fragments.count >= 3 && fragments.ready <= world.time) {
    // a life forgotten: this hit never happened
    target.fragments = { count: 0, restore: 0, ready: world.time + 90 };
    target.hp = Math.min(target.maxHp, target.hp + target.maxHp * fragments.restore);
    world.events.push({ type: "saved", unit: target.id });
    return;
  }
  target.hp -= left;
  if (target.hp <= 0) die(world, target, source);
  if (source.items.length || target.items.length) useItems(world, source, target, left, kind, via, duel);
  if (via !== "extra" && target.kind === "champion" && target.team !== source.team) useBlessings(world, source, target, via);
  if (duel && source.champion === "marten" && !target.dead) smell(world, source, target);
}

function useItems(world: World, source: Unit, target: Unit, dealt: number, kind: DamageKind, via: Via, duel: boolean) {
  if (duel && has(source, "nettle")) target.nettleUntil = world.time + NETTLE.seconds;
  if (duel && kind === "magic" && !target.dead && has(source, "foxfire")) target.foxfire = { source: source.id, perSecond: ((target.maxHp * FOX.share) / FOX.seconds) * resist(target, "magic"), until: world.time + FOX.seconds };
  if (!target.dead && target.hp < target.maxHp * STONE.below && has(target, "standing") && (target.itemReady.standing ?? 0) <= world.time) {
    target.itemReady.standing = world.time + STONE.wait;
    shield(world, target, target.maxHp * STONE.shield, STONE.seconds);
    world.events.push({ type: "braced", unit: target.id });
  }
  if (via !== "attack") return;
  if (!source.dead && has(source, "hook")) source.hp = Math.min(source.maxHp, source.hp + dealt * HOOK * (source.nettleUntil > world.time ? 1 - NETTLE.less : 1));
  if (has(source, "kestrel") && ++source.strikes % 3 === 0) {
    world.events.push({ type: "peck", target: target.id });
    hurt(world, source, target, THIRD(source), false, "magic");
  }
  if (duel && has(target, "thorns")) hurt(world, target, source, THORNS(target), false, "magic");
}

function useBlessings(world: World, holder: Unit, target: Unit, via: Via) {
  for (const b of holder.blessings) {
    const key = b.perTarget ? target.id : 0;
    if (b.until <= world.time || b.left <= 0 || !b.via.includes(via) || (b.ready.get(key) ?? 0) > world.time) continue;
    b.left--;
    b.ready.set(key, world.time + b.every);
    b.onHit(world, holder, target);
  }
}

function die(world: World, unit: Unit, killer: Unit) {
  unit.hp = 0;
  unit.dead = true;
  unit.diedAt = world.time;
  unit.garden.until = 0;
  unit.casting = unit.windup = unit.dash = unit.burn = unit.starburn = unit.mark = unit.scorch = unit.gloom = unit.eclipsed = unit.shadow = unit.dragonfire = unit.haunted = unit.guard = unit.foxfire = unit.vulnerable = unit.sheer = unit.drag = unit.crimson = null;
  unit.gown.until = unit.rhythm = unit.rake = unit.stalk = unit.awayUntil = 0;
  unit.cling = unit.prowl = unit.carapace = unit.charge = null;
  unit.horns = unit.chew.count = 0;
  shrink(unit);
  unit.ruffUntil = unit.dreamUntil = unit.overdrive.until = 0;
  unit.paws = { target: 0, count: 0 };
  unit.ap -= unit.motion.ap;
  unit.motion.ap = unit.motion.powerUntil = unit.motion.calmUntil = unit.rootUntil = unit.airUntil = 0;
  unit.order = { type: "idle" };
  unit.blessings = [];
  if (unit.dragonUntil > world.time) { unit.dragonUntil = 0; world.events.push({ type: "human", unit: unit.id }); }
  unit.frenzy.until = unit.bewitched.until = unit.hiddenUntil = unit.dimUntil = unit.longUntil = 0;

  // everyone who helped, latest first
  const helpers = [...unit.hurtBy].filter(([, at]) => world.time - at < 8).sort((a, b) => b[1] - a[1])
    .map(([id]) => byId(world, id)).filter((u): u is Unit => !!u && u.team !== unit.team);
  // a watchfire, a lantern or a bewitched friend may land the last hit, the champion who did the work still gets it
  if (unit.kind === "champion" && (killer.kind !== "champion" || killer.team === unit.team) && helpers[0]) killer = helpers[0];
  // and whoever kept those people on their feet
  for (const u of [...helpers]) for (const [id, at] of u.helpedBy) { const healer = byId(world, id); if (healer && world.time - at < 8 && !helpers.includes(healer)) helpers.push(healer); }
  unit.hurtBy.clear();
  world.events.push({ type: "death", unit: unit.id, killer: killer.id });

  if (unit.kind === "watchfire") {
    world.winner = unit.team === 0 ? 1 : 0;
    world.events.push({ type: "over", winner: world.winner });
    return;
  }
  const won = killer.kind === "champion" && killer.team !== unit.team;
  if (unit.kind === "champion") {
    unit.deaths++;
    unit.respawnAt = world.time + 5 + unit.level * 1.5;
    if (won) { killer.kills++; gainGold(killer, 220); if (killer.champion === "marten") caught(world, killer, unit); }
    for (const u of helpers) if (u !== killer) { u.assists++; gainGold(u, 110); }
    for (const u of new Set(won ? [killer, ...helpers] : helpers)) {
      for (const b of u.blessings) if (b.until > world.time) b.onTakedown?.(world, u);
      if (has(u, "crown") && u.crown < CROWN.most) { u.crown++; u.ap += CROWN.ap; }
      if (has(u, "cup")) u.mana = Math.min(u.maxMana, u.mana + u.maxMana * CUP);
    }
  } else if (won) {
    killer.lanterns++;
    gainGold(killer, 20);
    for (const u of world.units) if (u.support && u !== killer && u.team === killer.team && !u.dead && dist(u.pos, killer.pos) < 14) gainGold(u, 14);
  }

  const xp = unit.kind === "champion" ? 80 + unit.level * 15 : 22;
  for (const u of world.units) {
    if (u.kind !== "champion" || u.team === unit.team || u.dead || dist(u.pos, unit.pos) > 16) continue;
    // finishing it yourself is worth more
    gainXp(world, u, u === killer ? xp * 1.4 : xp);
  }
}

/** Back on their feet where they fell. */
export function revive(world: World, unit: Unit, hp: number) {
  if (!unit.dead) return;
  unit.dead = false;
  unit.hp = Math.min(hp, unit.maxHp * 0.5);
  unit.slow.until = unit.stunUntil = 0;
  world.events.push({ type: "revived", unit: unit.id });
}

export function grow(unit: Unit, by: Growth, times: number) {
  for (const [key, amount] of Object.entries(by) as [keyof Growth, number][]) unit[key] += amount * times;
  if (!unit.dead) unit.hp = Math.max(1, unit.hp + (by.maxHp ?? 0) * times);
  unit.mana = Math.max(0, unit.mana + (by.maxMana ?? 0) * times);
}

export function gainGold(unit: Unit, amount: number) {
  unit.gold += amount;
  unit.earned += amount;
}

export function gainXp(world: World, unit: Unit, amount: number) {
  if (unit.level >= MAX_LEVEL) return;
  unit.xp += amount;
  while (unit.level < MAX_LEVEL && unit.xp >= xpFor(unit.level)) {
    unit.xp -= xpFor(unit.level);
    unit.level++;
    grow(unit, unit.growth, 1);
    world.events.push({ type: "level", unit: unit.id });
  }
}
