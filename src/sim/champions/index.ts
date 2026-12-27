import type { Growth, Key, Phase, Unit, Vec, World } from "../types";
import { alina } from "./alina";
import { laura } from "./laura";
import { maren } from "./maren";
import { marten } from "./marten";
import { mimi } from "./mimi";
import { jessie } from "./jessie";
import { oru } from "./oru";
import { tayra } from "./tayra";
import { tiffany } from "./tiffany";
import { wanderer } from "./wanderer";
import { zella } from "./zella";

export type Ability = {
  name: string;
  text: (level: number, ap?: number, bonusDamage?: number) => string;
  cooldown: (level: number) => number;
  mana?: (level: number) => number;
  castTime: number;
  range: number;
  // what to draw while aiming
  aim: { shape: "line"; width: number } | { shape: "circle"; radius: number } | { shape: "self"; radius: number } | { shape: "friend" } | { shape: "everyone" };
  fire: (world: World, unit: Unit, aim: Vec) => void;
  // for spells that change: what this press would do right now
  now?: (world: World, unit: Unit) => Partial<Pick<Ability, "name" | "range" | "aim">>;
  // while this is true it can be pressed again, for free
  again?: { ready: (world: World, unit: Unit) => boolean; fire: (world: World, unit: Unit, aim: Vec) => void };
};

export type Champion = {
  id: string;
  name: string;
  title: string;
  kind: "human" | "monster";
  role: string;
  lore: string[];
  // put an image here to use it as splash art, otherwise the 3D model is shown
  splash?: string;
  stats: Pick<Unit, "maxHp" | "damage" | "range" | "attackEvery" | "speed" | "armor" | "magicResist" | "hpRegen" | "radius" | "ranged"> & Partial<Pick<Unit, "maxMana" | "manaRegen">>;
  // which half comes first, for champions who switch
  phase?: Phase;
  // added every level
  growth: Growth;
  passive: { name: string; text: string };
  abilities: Record<Key, Ability>;
  onAttack: (world: World, unit: Unit, target: Unit) => void;
  // what the computer casts on this target right now, if anything
  think: (world: World, unit: Unit, target: Unit, distance: number) => Key | null;
  // where the computer aims, if not straight at the target
  point?: (world: World, unit: Unit, target: Unit, key: Key) => Vec | null;
  // supports: what a friend needs right now, and where. they also stay close to that friend
  // has care, but goes her own way and earns her own gold
  carry?: boolean;
  care?: (world: World, unit: Unit) => { key: Key; aim: Vec } | null;
};

export const CHAMPIONS: Champion[] = [tayra, marten, tiffany, laura, mimi, wanderer, jessie, zella, alina, maren, oru];
export const champion = (id: string) => CHAMPIONS.find((c) => c.id === id)!;

export { bonusDamage } from "./bonus";

export function abilityNow(world: World, unit: Unit, key: Key): Ability {
  const ability = champion(unit.champion!).abilities[key];
  return ability.now ? { ...ability, ...ability.now(world, unit) } : ability;
}
