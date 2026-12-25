import type { Growth, Key, Unit, Vec, World } from "../types";
import { alina } from "./alina";
import { maren } from "./maren";
import { oru } from "./oru";

export type Ability = {
  name: string;
  text: (level: number, ap?: number) => string;
  cooldown: (level: number) => number;
  mana?: (level: number) => number;
  castTime: number;
  range: number;
  // what to draw while aiming
  aim: { shape: "line"; width: number } | { shape: "circle"; radius: number } | { shape: "self"; radius: number } | { shape: "friend" } | { shape: "everyone" };
  fire: (world: World, unit: Unit, aim: Vec) => void;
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
  // added every level
  growth: Growth;
  perGold: Growth;
  passive: { name: string; text: string };
  abilities: Record<Key, Ability>;
  onAttack: (world: World, unit: Unit, target: Unit) => void;
  // what the computer casts on this target right now, if anything
  think: (world: World, unit: Unit, target: Unit, distance: number) => Key | null;
};

export const CHAMPIONS: Champion[] = [alina, maren, oru];
export const champion = (id: string) => CHAMPIONS.find((c) => c.id === id)!;
