import { grow } from "./combat";
import { BUILDS, CROWN, has, item, SLOTS } from "./items";
import { dist, HEARTH, HEARTH_RADIUS } from "./map";
import type { Growth, Unit, World } from "./types";

export const atHome = (unit: Unit) => dist(unit.pos, HEARTH[unit.team]) < HEARTH_RADIUS;
// at your own hearth, or while you wait to come back
export const canShop = (world: World, unit: Unit) => world.winner === null && (unit.dead || atHome(unit));

/** What it costs with the parts you already carry, and which slots those are. */
export function costFor(unit: Unit, id: string) {
  const { price, from = [] } = item(id), uses: number[] = [], missing: string[] = [];
  let cost = price;
  for (const part of from) {
    const slot = unit.items.findIndex((s, i) => s.id === part && !uses.includes(i));
    if (slot < 0) { missing.push(part); continue; }
    uses.push(slot);
    cost -= item(part).price;
  }
  return { cost, uses, missing };
}

const isBoots = (id: string) => id === "boots" || item(id).kind === "boots";

/** Why this can't be bought right now. null = go ahead */
export function whyNot(world: World, unit: Unit, id: string): string | null {
  const { cost, uses } = costFor(unit, id);
  if (item(id).kind !== "parts" && has(unit, id)) return "You already have it";
  if (isBoots(id) && unit.items.some((s, i) => isBoots(s.id) && !uses.includes(i))) return "You already wear boots";
  if (unit.items.length - uses.length >= SLOTS) return "All six slots are full. Sell something first";
  if (!canShop(world, unit)) return "Go back to your hearth to buy";
  if (unit.gold < cost) return `You need ${Math.ceil(cost - unit.gold)} more gold`;
  return null;
}

// Maren and Oru need no mana, so it does nothing for them
const useful = (unit: Unit, stats: Growth): Growth => (unit.usesMana ? stats : { ...stats, maxMana: 0, manaRegen: 0 });

export function buy(world: World, unit: Unit, id: string) {
  if (whyNot(world, unit, id)) return false;
  const { cost, uses } = costFor(unit, id), { stats } = item(id);
  unit.gold -= cost;
  for (const i of uses) grow(unit, useful(unit, item(unit.items[i].id).stats), -1);
  unit.items = unit.items.filter((_, i) => !uses.includes(i));
  unit.items.push({ id, fresh: true });
  grow(unit, useful(unit, stats), 1);
  world.events.push({ type: "bought", unit: unit.id, item: id });
  return true;
}

// changed your mind? the full price comes back until you walk away from the hearth
export const worth = (slot: Unit["items"][number]) => Math.floor(item(slot.id).price * (slot.fresh ? 1 : 0.7));

export function sell(world: World, unit: Unit, index: number) {
  const slot = unit.items[index];
  if (!slot || !canShop(world, unit)) return false;
  unit.gold += worth(slot);
  unit.items.splice(index, 1);
  grow(unit, useful(unit, item(slot.id).stats), -1);
  if (slot.id === "crown") { unit.ap -= unit.crown * CROWN.ap; unit.crown = 0; }
  world.events.push({ type: "sold", unit: unit.id, item: slot.id });
  return true;
}

export const nextFor = (unit: Unit) => (BUILDS[unit.champion!] ?? []).find((id) => !has(unit, id)) ?? null;

/** Buys the next thing that fits this champion: the whole item, or a part of it. */
export function buyNext(world: World, unit: Unit) {
  const next = nextFor(unit);
  if (!next) return false;
  if (buy(world, unit, next)) return true;
  const { missing } = costFor(unit, next);
  return missing.sort((a, b) => item(b).price - item(a).price).some((part) => buy(world, unit, part));
}
