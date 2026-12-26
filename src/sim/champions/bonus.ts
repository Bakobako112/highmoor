import { item } from "../items";
import type { Unit } from "../types";

/** Attack damage from items only. */
export const bonusDamage = (unit: Unit) => unit.items.reduce((sum, i) => sum + (item(i.id).stats.damage ?? 0), 0);
