export type Vec = { x: number; z: number };
export type Team = 0 | 1;
export type Key = "q" | "w" | "e" | "r";
export const KEYS: Key[] = ["q", "w", "e", "r"];
export type UnitKind = "champion" | "lantern" | "watchfire";

export type Order =
  | { type: "idle" }
  | { type: "move"; to: Vec }
  | { type: "attack"; target: number };

export type Dash = { vx: number; vz: number; until: number };
export type Burn = { source: number; perSecond: number; until: number };

export type Unit = {
  id: number;
  kind: UnitKind;
  team: Team;
  champion?: string;
  ranged: boolean;
  pos: Vec;
  facing: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldUntil: number;
  damage: number;
  range: number;
  attackEvery: number;
  speed: number;
  armor: number;
  order: Order;
  nextAttack: number;
  // attack already started, lands at this time
  windup: { target: number; at: number } | null;
  casting: { key: Key; aim: Vec; at: number } | null;
  cooldowns: Record<Key, number>;
  slow: { amount: number; until: number };
  haste: { amount: number; until: number };
  steadyUntil: number;
  stunUntil: number;
  dash: Dash | null;
  burn: Burn | null;
  hits: number;
  level: number;
  xp: number;
  kills: number;
  deaths: number;
  lanterns: number;
  dead: boolean;
  respawnAt: number;
  lastHitChampionAt: number;
  // last champion who hurt this one
  rival: { id: number; at: number } | null;
  moving: boolean;
};

export type Projectile = {
  id: number;
  look: "ember" | "spark" | "toll" | "bolt";
  team: Team;
  owner: number;
  pos: Vec;
  vel: Vec;
  radius: number;
  left: number;
  // set = follows this unit, null = flies straight
  target: number | null;
  hit: Set<number>;
  onHit: (world: World, target: Unit) => void;
};

export type Ring = {
  id: number;
  owner: number;
  team: Team;
  center: Vec;
  radius: number;
  speed: number;
  max: number;
  returns: boolean;
  back: boolean;
  hit: Set<number>;
  onHit: (world: World, target: Unit, back: boolean) => void;
};

export type Patch = { id: number; team: Team; owner: number; pos: Vec; radius: number; until: number; perSecond: number };

export type GameEvent =
  | { type: "damage"; target: number; amount: number; source: number; big: boolean }
  | { type: "heal"; target: number; amount: number }
  | { type: "swing"; unit: number }
  | { type: "cast"; unit: number; key: Key; aim: Vec }
  | { type: "land"; unit: number; key: Key; pos: Vec; radius: number }
  | { type: "chime"; unit: number }
  | { type: "death"; unit: number; killer: number }
  | { type: "respawn"; unit: number }
  | { type: "level"; unit: number }
  | { type: "flask"; from: Vec; to: Vec; time: number }
  | { type: "lamp"; pos: Vec; radius: number; bursts: number }
  | { type: "wave" }
  | { type: "over"; winner: Team };

export type World = {
  time: number;
  nextId: number;
  units: Unit[];
  projectiles: Projectile[];
  rings: Ring[];
  patches: Patch[];
  timers: { at: number; run: (world: World) => void }[];
  events: GameEvent[];
  wave: number;
  nextWave: number;
  winner: Team | null;
  rng: () => number;
};
