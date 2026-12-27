import type { Growth, Unit } from "./types";

export type Kind = "spells" | "attacks" | "toughness" | "friends" | "boots" | "parts";
export type Item = {
  id: string;
  name: string;
  kind: Kind;
  // the whole price, parts included
  price: number;
  from?: string[];
  stats: Growth;
  effect?: string;
};

export const SLOTS = 6;
export const START_GOLD = 400;

// numbers the effects use, see combat.ts and world.ts
export const FOX = { share: 0.03, seconds: 3 };
export const CROWN = { ap: 6, most: 5 };
export const CUP = 0.15;
export const MIRROR = 40;
export const THIRD = (unit: Unit) => 20 + unit.level * 6 + unit.ap * 0.25;
export const SICKLE = { below: 0.4, more: 0.15 };
export const HOOK = 0.12;
export const NETTLE = { less: 0.4, seconds: 3 };
export const MAUL = 0.35;
export const STONE = { below: 0.35, shield: 0.15, seconds: 5, wait: 60 };
export const THORNS = (unit: Unit) => 10 + unit.armor * 0.2;
export const FOG = { calm: 6, share: 0.03 };
export const BELL = { range: 7, slower: 0.2 };
export const KIND = 0.18;
export const RIBBON = { speed: 0.15, seconds: 2 };

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const ITEMS: Item[] = [
  { id: "foxfire", name: "Foxfire Lantern", kind: "spells", price: 1000, from: ["sprig", "sprig", "candle"], stats: { ap: 38, quick: 0.08 }, effect: `Your spells set enemy champions on fire. They lose ${pct(FOX.share)} of their health over ${FOX.seconds} seconds.` },
  { id: "crown", name: "Crown of Heather", kind: "spells", price: 1100, from: ["sprig", "sprig", "sprig"], stats: { ap: 60 }, effect: `Every takedown you help with adds ${CROWN.ap} ability power, ${CROWN.most} times at most.` },
  { id: "cup", name: "Cup of Rain", kind: "spells", price: 900, from: ["sprig", "well", "candle"], stats: { ap: 34, maxMana: 180, manaRegen: 4, quick: 0.05 }, effect: `Every takedown you help with gives back ${pct(CUP)} of your mana.` },
  { id: "mirror", name: "Rain Mirror", kind: "spells", price: 1000, from: ["sprig", "sprig", "scarf"], stats: { ap: 34, magicResist: 28 }, effect: `The next spell that hits you does no damage. Ready again after ${MIRROR} seconds.` },

  { id: "kestrel", name: "Kestrel Charm", kind: "attacks", price: 1000, from: ["feather", "feather", "whetstone"], stats: { attackSpeed: 0.35, damage: 12 }, effect: "Every third attack strikes twice. The second strike is magic and grows with your level." },
  { id: "sickle", name: "Harvest Sickle", kind: "attacks", price: 1050, from: ["whetstone", "whetstone", "whetstone"], stats: { damage: 42 }, effect: `${pct(SICKLE.more)} more damage to champions below ${pct(SICKLE.below)} health.` },
  { id: "hook", name: "Bramble Hook", kind: "attacks", price: 950, from: ["whetstone", "whetstone", "river"], stats: { damage: 26, maxHp: 130 }, effect: `Attacks heal you for ${pct(HOOK)} of their damage.` },
  { id: "maul", name: "Splitting Maul", kind: "attacks", price: 1000, from: ["whetstone", "whetstone", "river"], stats: { damage: 30, maxHp: 90 }, effect: `Your attacks ignore ${pct(MAUL)} of armor.` },
  { id: "nettle", name: "Nettle Whip", kind: "attacks", price: 950, from: ["whetstone", "sprig", "sprig"], stats: { damage: 20, ap: 28 }, effect: `Champions you hurt get ${pct(NETTLE.less)} less healing for ${NETTLE.seconds} seconds.` },

  { id: "standing", name: "Standing Stone", kind: "toughness", price: 1000, from: ["river", "river", "buckle"], stats: { maxHp: 240, armor: 22 }, effect: `Below ${pct(STONE.below)} health you get a shield worth ${pct(STONE.shield)} of your health. Ready again after ${STONE.wait} seconds.` },
  { id: "thorns", name: "Thorn Coat", kind: "toughness", price: 900, from: ["buckle", "buckle", "buckle"], stats: { armor: 45, maxHp: 60 }, effect: "Champions who attack you get hurt too. More armor, more thorns." },
  { id: "fog", name: "Fog Cloak", kind: "toughness", price: 950, from: ["scarf", "scarf", "river"], stats: { magicResist: 30, maxHp: 200 }, effect: `If nobody hurts you for ${FOG.calm} seconds, you heal ${pct(FOG.share)} of your health every second.` },
  { id: "bell", name: "Cracked Bell", kind: "toughness", price: 1000, from: ["river", "buckle", "scarf"], stats: { maxHp: 200, armor: 16, magicResist: 16 }, effect: `Enemy champions near you attack ${pct(BELL.slower)} slower.` },

  { id: "kind", name: "Kind Lantern", kind: "friends", price: 950, from: ["sprig", "sprig", "well"], stats: { ap: 32, manaRegen: 4 }, effect: `Your healing and shields are ${pct(KIND)} stronger.` },
  { id: "ribbon", name: "Ribbon of Two", kind: "friends", price: 900, from: ["river", "candle", "candle"], stats: { maxHp: 160, quick: 0.12 }, effect: `Heal or shield a friend, and you both walk ${pct(RIBBON.speed)} faster for ${RIBBON.seconds} seconds.` },

  { id: "runner", name: "Runner's Boots", kind: "boots", price: 700, from: ["boots", "feather"], stats: { speed: 0.6, attackSpeed: 0.2 } },
  { id: "pilgrim", name: "Pilgrim Boots", kind: "boots", price: 700, from: ["boots", "candle"], stats: { speed: 0.6, quick: 0.1 } },
  { id: "iron", name: "Iron Boots", kind: "boots", price: 700, from: ["boots", "buckle"], stats: { speed: 0.5, armor: 18, magicResist: 18 } },

  { id: "sprig", name: "Heather Sprig", kind: "parts", price: 250, stats: { ap: 12 } },
  { id: "candle", name: "Candle Stub", kind: "parts", price: 250, stats: { quick: 0.05 } },
  { id: "well", name: "Well Water", kind: "parts", price: 200, stats: { maxMana: 90, manaRegen: 2 } },
  { id: "whetstone", name: "Whetstone", kind: "parts", price: 250, stats: { damage: 11 } },
  { id: "feather", name: "Kestrel Feather", kind: "parts", price: 250, stats: { attackSpeed: 0.12 } },
  { id: "river", name: "River Stone", kind: "parts", price: 250, stats: { maxHp: 80 } },
  { id: "buckle", name: "Iron Buckle", kind: "parts", price: 200, stats: { armor: 12 } },
  { id: "scarf", name: "Wool Scarf", kind: "parts", price: 200, stats: { magicResist: 12 } },
  { id: "boots", name: "Moor Boots", kind: "parts", price: 250, stats: { speed: 0.35 } },
];
export const item = (id: string) => ITEMS.find((i) => i.id === id)!;
export const has = (unit: Unit, id: string) => unit.items.some((s) => s.id === id);

// what fits each champion, first one first. the computer follows this too
export const BUILDS: Record<string, string[]> = {
  wanderer: ["kind", "pilgrim", "ribbon", "cup", "mirror", "standing"],
  jessie: ["foxfire", "pilgrim", "standing", "crown", "fog", "mirror"],
  zella: ["cup", "pilgrim", "crown", "foxfire", "mirror", "standing"],
  alina: ["cup", "pilgrim", "foxfire", "kind", "crown", "mirror"],
  maren: ["nettle", "runner", "kestrel", "sickle", "hook", "standing"],
  mimi: ["kestrel", "runner", "sickle", "hook", "maul", "mirror"],
  tayra: ["standing", "iron", "bell", "fog", "hook", "thorns"],
  marten: ["nettle", "runner", "sickle", "hook", "maul", "standing"],
  tiffany: ["foxfire", "pilgrim", "cup", "crown", "mirror", "standing"],
  laura: ["standing", "pilgrim", "foxfire", "bell", "crown", "fog"],
  oru: ["standing", "iron", "bell", "foxfire", "fog", "thorns"],
};
