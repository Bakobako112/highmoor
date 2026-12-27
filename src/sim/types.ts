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

export type DamageKind = "physical" | "magic" | "true";
// what caused the damage. "extra" never sets off anything else
export type Via = "attack" | "basic" | "ult" | "extra";

/** Something a champion was given that does more when they hit an enemy champion. */
export type Blessing = {
  name: "wish" | "star" | "happy";
  until: number;
  left: number;
  via: Via[];
  // seconds between uses, counted for each target on its own if perTarget is set
  every: number;
  perTarget?: boolean;
  ready: Map<number, number>;
  onHit: (world: World, holder: Unit, target: Unit) => void;
  onTakedown?: (world: World, holder: Unit) => void;
};

export type Phase = "solar" | "lunar";

export type Growth = Partial<Record<"maxHp" | "damage" | "armor" | "magicResist" | "maxMana" | "hpRegen" | "manaRegen" | "attackSpeed" | "ap" | "speed" | "quick", number>>;

/** A spell that hit a rainbow shield, and how things were just before it. */
export type Aside = { at: number; from: number; amount: number; kind: DamageKind; look: Projectile["look"]; bewitch: number; before: Pick<Unit, (typeof HARM)[number]> };
// everything a spell can leave on somebody
export const HARM = ["slow", "stunUntil", "rootUntil", "airUntil", "dash", "casting", "windup", "order", "burn", "starburn", "scorch", "gloom", "dragonfire", "foxfire", "crimson", "sheer", "drag", "haunted", "mark", "eclipsed", "dimUntil", "hiddenUntil", "revealedUntil"] as const;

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
  magicResist: number;
  // 0.2 = hits 20% faster
  attackSpeed: number;
  ap: number;
  mana: number;
  maxMana: number;
  // both per 2 seconds
  hpRegen: number;
  manaRegen: number;
  // 0.2 = spells come back 20% faster
  quick: number;
  usesMana: boolean;
  gold: number;
  // all the gold of this match, spent or not
  earned: number;
  // fresh = bought just now, can go back for the full price
  items: { id: string; fresh: boolean }[];
  // when an item works again
  itemReady: Record<string, number>;
  foxfire: Burn | null;
  // healing is weaker until then
  nettleUntil: number;
  crown: number;
  strikes: number;
  hurtAt: number;
  growth: Growth;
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
  starburn: Burn | null;
  // Zella: which half is next, and what she leaves on people
  phase: Phase | null;
  scorch: Burn | null;
  gloom: { source: number; until: number } | null;
  eclipsed: { by: number; until: number } | null;
  // every spell is both sun and moon until then
  dualUntil: number;
  // the next damaging spell reaches further
  longUntil: number;
  shadow: { pos: Vec; facing: number; until: number } | null;
  hiddenUntil: number;
  // cannot hide until then
  revealedUntil: number;
  // cannot see far until then
  dimUntil: number;
  // how far they still see
  dimTo: number;
  // which patch of tall heather they stand in, -1 for none, and until when everybody noticed them anyway
  brush: number;
  loudUntil: number;
  // Marten: who he smells and how many Hunts are on them, his second claw, his lunge, the stone he holds on to, his prey
  hunted: { target: number; count: number; until: number; marked: number };
  rake: number;
  stalk: number;
  deeper: number;
  cling: { stone: number; angle: number; until: number; hops: number } | null;
  prowl: { prey: number; rank: number; until: number; ping: number; done: boolean; again: number; used: boolean } | null;
  // Tayra: her next hit uses both horns, how often she hit the same one, who she ate from, her shell, her charge, and the void
  horns: number;
  chew: { target: number; count: number };
  meals: Map<number, number>;
  fed: number;
  carapace: { until: number; rank: number } | null;
  charge: { way: Vec; left: number; rank: number; carry: number; hit: Set<number> } | null;
  titan: { until: number; health: number; radius: number } | null;
  // nothing can touch them until then
  awayUntil: number;
  blessings: Blessing[];
  // Jessie: the dragon's fire, her bats, her guard of beasts, and when she is human again
  dragonfire: Burn | null;
  haunted: { by: number; more: number; until: number } | null;
  biteReady: number;
  guard: { speed: number; until: number } | null;
  dragonUntil: number;
  // Lucia: three fragments stop one death, a garden makes healing stronger
  fragments: { count: number; restore: number; ready: number };
  garden: { power: number; until: number };
  diedAt: number;
  // Mimi: her count on one enemy, the wild cannon, the rainbow shield and the dream
  paws: { target: number; count: number };
  overdrive: { amount: number; until: number };
  ruffUntil: number;
  dreamUntil: number;
  // her attacks do more to this one
  vulnerable: { by: number; until: number } | null;
  // dream animals can stun this one again after that
  petStun: number;
  // cannot walk until then, and thrown up until then
  rootUntil: number;
  airUntil: number;
  // Laura: what the motion around her gives her, and what everyone on her side was doing a moment ago
  motion: { ap: number; powerUntil: number; less: number; calmUntil: number; ready: Map<string, number>; seen: Map<number, { haste: Unit["haste"]; slow: Unit["slow"]; quick: boolean }> };
  // Tiffany: when her gown wakes up and how long it stays awake, and how many spells since the last big storm
  gown: { until: number; ready: number };
  rhythm: number;
  // what her dresses leave on people: less magic resist, slower attacks, fire
  sheer: { amount: number; until: number } | null;
  drag: { amount: number; until: number } | null;
  crimson: Burn | null;
  // the spell that is being turned around right now
  aside: Aside | null;
  mark: { by: number; cast: number; until: number } | null;
  frenzy: { amount: number; until: number };
  // attacks a friend instead of an enemy
  bewitched: { by: number; until: number };
  // extra max health that wears off
  feast: { total: number; stacks: number; until: number };
  hits: number;
  level: number;
  xp: number;
  kills: number;
  deaths: number;
  assists: number;
  lanterns: number;
  dead: boolean;
  respawnAt: number;
  lastHitChampionAt: number;
  // champions who hurt this one, and when
  hurtBy: Map<number, number>;
  // friends who healed or shielded this one, and when
  helpedBy: Map<number, number>;
  // earns a share of what a friend nearby earns
  support: boolean;
  moving: boolean;
};

export type Projectile = {
  id: number;
  look: "ember" | "spark" | "toll" | "bolt" | "star" | "crescent" | "sun" | "moon" | "werewolf" | "beast" | "spirit" | "miracle" | "petal" | "paw" | "pawshot" | "lance" | "ringlet" | "heel" | "pin" | "claws" | "horns";
  team: Team;
  owner: number;
  pos: Vec;
  vel: Vec;
  radius: number;
  left: number;
  // set = follows this unit, null = flies straight
  target: number | null;
  // only for those that follow, or come back
  speed?: number;
  hit: Set<number>;
  // stops at the first enemy
  single?: boolean;
  // comes back to whoever threw it, and hits everyone again
  returns?: boolean;
  back?: boolean;
  // flies past everything but champions
  heroes?: boolean;
  // a spell on its way back
  rainbow?: boolean;
  onHit: (world: World, target: Unit) => void;
  onEnd?: (world: World) => void;
  // stops at the first one it touches, and this happens if that is a friend
  onFriend?: (world: World, target: Unit) => void;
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

export type Flower = { id: number; team: Team; owner: number; pos: Vec; until: number; onPick: (world: World, by: Unit) => void };

/** A dream cat or dog. Nobody can hurt it. */
export type Pet = { id: number; owner: number; kind: "cat" | "dog"; look: number; pos: Vec; facing: number; running: boolean; target: number | null; nextBite: number; bitAt: number; until: number };

export type Patch = { id: number; team: Team; owner: number; pos: Vec; radius: number; until: number; perSecond: number };

export type GameEvent =
  | { type: "damage"; target: number; amount: number; source: number; big: boolean }
  | { type: "heal"; target: number; amount: number }
  | { type: "swing"; unit: number }
  | { type: "cast"; unit: number; key: Key; aim: Vec; mode?: Phase | "both"; again?: boolean }
  | { type: "land"; unit: number; key: Key; pos: Vec; radius: number; mode?: Phase | "both" }
  | { type: "chime"; unit: number }
  | { type: "death"; unit: number; killer: number }
  | { type: "respawn"; unit: number }
  | { type: "level"; unit: number }
  | { type: "flask"; from: Vec; to: Vec; time: number }
  | { type: "lamp"; pos: Vec; radius: number; bursts: number }
  | { type: "starfall"; pos: Vec; radius: number; time: number }
  | { type: "star"; target: number; time: number }
  | { type: "blessed"; unit: number; name: Blessing["name"]; seconds: number }
  | { type: "wishes"; caster: number; happy: number[]; bad: number[] }
  | { type: "beam"; unit: number; from: Vec; to: Vec; width: number }
  | { type: "sky"; look: Phase; pos: Vec; radius: number; time: number }
  | { type: "eclipse"; target: number }
  | { type: "totality"; unit: number; pos: Vec; seconds: number }
  | { type: "finale"; targets: number[] }
  | { type: "bite"; target: number }
  | { type: "slash"; target: number }
  | { type: "swarm"; pos: Vec; radius: number; seconds: number }
  | { type: "haunted"; target: number }
  | { type: "dragon"; unit: number; seconds: number }
  | { type: "human"; unit: number }
  | { type: "fragment"; unit: number; count: number }
  | { type: "saved"; unit: number }
  | { type: "picked"; pos: Vec }
  | { type: "breath"; unit: number; seconds: number }
  | { type: "pulse"; pos: Vec; radius: number }
  | { type: "garden"; pos: Vec; radius: number; seconds: number }
  | { type: "bloom"; pos: Vec; radius: number }
  | { type: "tree"; unit: number; pos: Vec; radius: number; seconds: number }
  | { type: "marked"; unit: number }
  | { type: "revived"; unit: number }
  | { type: "interrupted"; unit: number; key: Key }
  | { type: "pawed"; target: number }
  | { type: "oops"; target: number }
  | { type: "ruffed"; unit: number; from: number }
  | { type: "dream"; unit: number; seconds: number; radius: number }
  | { type: "petbite"; target: number; stun: boolean }
  | { type: "motion"; unit: number; from: number; fast: boolean }
  | { type: "shatter"; pos: Vec; radius: number }
  | { type: "field"; unit: number; radius: number; seconds: number }
  | { type: "zero"; pos: Vec; radius: number; seconds: number; after: number }
  | { type: "rooted"; unit: number }
  | { type: "catastrophe"; unit: number; radius: number; delay: number }
  | { type: "gown"; unit: number; seconds: number }
  | { type: "rhythm"; unit: number }
  | { type: "powder"; unit: number; target: number }
  | { type: "storm"; pos: Vec; radius: number; seconds: number; grand: boolean }
  | { type: "venue"; pos: Vec; radius: number; seconds: number }
  | { type: "dress"; look: number; pos: Vec; target: number; time: number }
  | { type: "scent"; unit: number; target: number }
  | { type: "pounce" | "slam"; unit: number; target: number }
  | { type: "rake"; unit: number; way: Vec; second: boolean }
  | { type: "leap"; unit: number; to: Vec; wall: boolean; seconds: number }
  | { type: "cling" | "nightstep" | "deeper" | "continues"; unit: number }
  | { type: "lunge"; unit: number; target: number; behind: boolean }
  | { type: "hunt"; unit: number; target: number; seconds: number }
  | { type: "footprint"; unit: number; target: number }
  | { type: "flurry"; unit: number; target: number; seconds: number }
  | { type: "claw"; unit: number; target: number; last: boolean }
  | { type: "gore" | "chomp" | "ram" | "crash"; unit: number; target: number }
  | { type: "carapace" | "extinction"; unit: number; seconds: number }
  | { type: "erupt"; unit: number; pos: Vec; radius: number }
  | { type: "charge" | "calm"; unit: number }
  | { type: "bought" | "sold"; unit: number; item: string }
  | { type: "blocked"; unit: number }
  | { type: "braced"; unit: number }
  | { type: "peck"; target: number }
  | { type: "wave" }
  | { type: "over"; winner: Team };

export type World = {
  time: number;
  nextId: number;
  units: Unit[];
  projectiles: Projectile[];
  rings: Ring[];
  patches: Patch[];
  flowers: Flower[];
  pets: Pet[];
  // the projectile that is hitting somebody right now
  striking: Projectile | null;
  // whose rainbow shield just took a spell
  turned: Unit[];
  timers: { at: number; run: (world: World) => void }[];
  events: GameEvent[];
  wave: number;
  nextWave: number;
  winner: Team | null;
  rng: () => number;
};
