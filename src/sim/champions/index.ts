import type { Key, Unit, Vec, World } from "../types";
import { maren } from "./maren";
import { oru } from "./oru";

export type Ability = {
  name: string;
  text: (level: number) => string;
  cooldown: (level: number) => number;
  castTime: number;
  range: number;
  // what to draw while aiming
  aim: { shape: "line"; width: number } | { shape: "circle"; radius: number } | { shape: "self"; radius: number };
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
  stats: Pick<Unit, "maxHp" | "damage" | "range" | "attackEvery" | "speed" | "armor" | "radius" | "ranged">;
  passive: { name: string; text: string };
  abilities: Record<Key, Ability>;
  onAttack: (world: World, unit: Unit, target: Unit) => void;
  // what the computer casts on this target right now, if anything
  think: (world: World, unit: Unit, target: Unit, distance: number) => Key | null;
};

export const CHAMPIONS: Champion[] = [oru, maren];
export const champion = (id: string) => CHAMPIONS.find((c) => c.id === id)!;
