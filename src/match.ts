import * as THREE from "three";
import { sound } from "./audio";
import { createAi, type Skill } from "./sim/ai";
import { abilityNow, champion } from "./sim/champions";
import { hunting, isQuarry } from "./sim/champions/marten";
import { canSee } from "./sim/combat";
import { clampTo, dist } from "./sim/map";
import type { GameEvent, Key, Unit, Vec, World } from "./sim/types";
import { withFriend } from "./sim/champions/alina";
import { attack, attackTime, canCast, cast, createWorld, fireOf, heroesOf, moveTo, step, stop } from "./sim/world";
import { themeOf } from "./ui/theme";
import { createShop } from "./ui/shop";
import { createHud } from "./ui/hud";
import { SHAPES } from "./view/effects";
import { ease, halo, light, mat, TEAM_COLOR, type Rig } from "./view/kit";
import { buildLantern, buildWatchfire } from "./view/models/others";
import { buildPaw, dreamTime, printSprite, RAINBOW, rainbow, rainbowSkin } from "./view/dream";
import { type Act, buildCompact, buildFalling, buildGuard, buildHeel, buildStorm, buildVenue, DRESS, heelTrail } from "./view/couture";
import { buildAwakening, buildCarapace, buildEruption, buildMaw, buildRift } from "./view/voidform";
import { AMBER, buildClaws, buildMark, buildMoonrise, buildSmoke, MOONLIT } from "./view/hunt";
import { buildField, buildLance, buildShackle, buildSpring, buildZero, motionTime } from "./view/motion";
import { buildOrb, buildTree, butterfly, lily, LEAF, shell } from "./view/life";
import { type Beast, buildBats, buildBeast, EDGE } from "./view/models/beasts";
import { flame, sunDisc } from "./view/surface";
import { RIGS, type Stage } from "./view/stage";

const TICK = 1 / 60;
const ORBIT = new THREE.TorusGeometry(1.35, 0.025, 6, 40, 1.5).rotateX(Math.PI / 2);
type Look = { unit: Unit; rig: Rig; from: Vec; to: Vec; facing: number; moving: number; swingAt: number; castAt: number; castKey: Key | null; castFor: number; diedAt: number; ring?: THREE.Mesh; bubble?: THREE.Mesh; stars?: THREE.Group; shadow?: Rig; lag?: number; mode?: "solar" | "lunar" | "both"; solid?: number; pack?: Beast[]; dragon?: Beast & { fire: THREE.Group; flames: THREE.Object3D[]; from: number; until: number; last: Vec }; breath?: THREE.Group & { until?: number }; crystals?: THREE.Group; calling?: THREE.Group; foxfire?: THREE.Group; ruff?: THREE.Group; shackle?: THREE.Group; guard?: ReturnType<typeof buildGuard>; shell?: ReturnType<typeof buildCarapace> & { from: number }; prey?: ReturnType<typeof buildMark>; hop?: { from: number; seconds: number; up: number; down: number }; perch?: number; high?: number; threads?: THREE.Mesh[]; aura?: THREE.Mesh[]; field?: ReturnType<typeof buildField> & { from: number; until: number }; spring?: ReturnType<typeof buildSpring> & { from: number; until: number }; dream?: THREE.Group & { until?: number; from?: number; radius?: number }; soul?: THREE.Group };
export type Match = ReturnType<typeof createMatch>;

export function createMatch(stage: Stage, ours: string[], theirs: string[], skill: Skill, onOver: (won: boolean, world: World, me: Unit) => void) {
  const { scene, camera, effects } = stage;
  const world = createWorld([ours, theirs], Math.floor(Math.random() * 1e9));
  const mine = ours[0], [me, friend] = heroesOf(world, 0), [foe] = heroesOf(world, 1);
  // Zella's total eclipse: the sun in the sky and how dark it is
  const sun = sunDisc(1), dial = new THREE.Group(), half = [new THREE.Mesh(SHAPES.rays, light("#ffb04a", 0.12)), new THREE.Mesh(SHAPES.thinRing, light("#ffd98a", 0.7)), new THREE.Mesh(SHAPES.thinRing, light("#a98cff", 0.7))];
  let totality: { by: Unit; from: number; until: number } | null = null, darkness = 0;
  dial.add(...half);
  sun.visible = dial.visible = false;
  scene.add(sun, dial);
  const brains = [createAi(0, skill, 1), createAi(1, skill, 0), createAi(1, skill, 1)];
  // "your Maren" and "their Maren" can be in the same match
  const nameOf = (u: Unit) => (u === me ? "you" : `${u.team === 0 ? "your" : "their"} ${champion(u.champion!).name}`), capital = (text: string) => text[0].toUpperCase() + text.slice(1);
  const looks = new Map<number, Look>(), shots = new Map<number, THREE.Object3D>(), rings = new Map<number, THREE.Group>(), fires = new Map<number, THREE.Group>();
  const overlay = document.getElementById("overlay") as HTMLCanvasElement, pen = overlay.getContext("2d")!;
  const canvas = stage.renderer.domElement;
  const numbers: { at: THREE.Vector3; text: string; age: number; big: boolean; mine: boolean; heal?: boolean }[] = [];
  // two hits at once: the second one goes above the first
  const write = (n: (typeof numbers)[number]) => { while (numbers.some((o) => o.age < 0.25 && Math.hypot(o.at.x - n.at.x, o.at.z - n.at.z) < 1.2 && Math.abs(o.at.y - n.at.y) < 0.6)) n.at.y += 0.62; numbers.push(n); };
  let spare = 0, zoom = 1, finished = 0, taught = false, shake = 0, held = false, nextHold = 0;
  let aiming: Key | null = null;
  const pointer = { x: innerWidth / 2, y: innerHeight / 2 }, focus = new THREE.Vector3(me.pos.x, 0, me.pos.z), cursor: Vec = { x: 0, z: 0 };

  const hud = createHud(world, me, (key) => quickCast(key));
  const touch = matchMedia("(pointer: coarse)").matches, shop = createShop(world, me, (text, seconds) => hud.say(text, seconds));
  hud.hint(touch ? "<span>Tap the ground to move</span><span>Tap an enemy to attack</span><span>Tap your gold to shop</span>" : "<span><kbd>Right-click</kbd> move and attack</span><span><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd><kbd>R</kbd> hold to aim</span><span><kbd>P</kbd> shop</span>");
  hud.say(`With ${champion(ours[1]).name}, against ${theirs.map((id) => champion(id).name).join(" and ")}`, 3.8);

  // Jessie's spirits. they are kept after use, the next one is ready at once
  const resting: Record<"wolf" | "fox" | "bird" | "werewolf", Beast[]> = { wolf: [], fox: [], bird: [], werewolf: [] }, out = new Map<number, { beast: Beast; kind: keyof typeof resting; born: number }>();
  const swarms: { pos: Vec; radius: number; from: number; until: number; bats: THREE.InstancedMesh; floor: THREE.Group }[] = [];
  // life magic: gardens and trees on the ground, and what circles the people in them
  const gardens: { from: number; until: number; root: THREE.Group; lilies: THREE.Group[]; dome: ReturnType<typeof shell>; flies: ReturnType<typeof butterfly>[]; drift: THREE.Mesh[]; radius: number }[] = [], trees: { from: number; until: number; tree: ReturnType<typeof buildTree>; floor: THREE.Group }[] = [], blooms = new Map<number, THREE.Group>();
  const LEAFY = mat("#a6e04a", { glow: 0.7, double: true }), CRYSTAL = mat("#7fe6d2", { glow: 1.1, rough: 0.2 });
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
  function call(kind: keyof typeof resting) {
    const beast = resting[kind].pop() ?? buildBeast(kind);
    scene.add(beast.root);
    beast.fade(0);
    return beast;
  }
  // z is forward for the beasts, x for the game
  const head = (o: THREE.Object3D, angle: number) => { o.rotation.y = Math.PI / 2 - angle; };

  // looks

  function lookFor(unit: Unit): Look {
    const rig = unit.kind === "champion" ? RIGS[unit.champion!]() : unit.kind === "watchfire" ? buildWatchfire(unit.team) : buildLantern(unit.team, unit.ranged);
    const look: Look = { unit, rig, from: { ...unit.pos }, to: { ...unit.pos }, facing: unit.facing, moving: 0, swingAt: -9, castAt: -9, castKey: null, castFor: 1, diedAt: Infinity };
    if (unit.kind === "champion") {
      look.ring = new THREE.Mesh(SHAPES.ring, light(TEAM_COLOR[unit.team], 0.75));
      look.ring.scale.setScalar(unit.radius + 0.5);
      look.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
        vertexShader: "varying vec3 n; varying vec3 e; varying float y; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); y=position.y; gl_Position=projectionMatrix*p; }",
        fragmentShader: "uniform float t; varying vec3 n; varying vec3 e; varying float y; void main(){ float f=pow(1.-abs(dot(n,e)),2.2); float b=.12*step(.93,sin(y*16.-t*3.)); gl_FragColor=vec4(vec3(1.,.86,.6)*(f+b)*.5,1.); }",
      }));
      look.bubble.visible = false;
      look.stars = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const one = new THREE.Group(), star = new THREE.Mesh(SHAPES.star, mat("#fff0cf", { glow: 1.8, rough: 0.3 })), trail = new THREE.Mesh(ORBIT, light("#ffd98f", 0.7));
        star.scale.setScalar(0.2);
        star.position.set(1.35, 0, 0);
        one.add(star, trail);
        one.rotation.y = (i / 3) * Math.PI * 2;
        look.stars.add(one);
      }
      look.stars.visible = false;
      scene.add(look.ring, look.bubble, look.stars);
      if (unit.phase) {
        look.shadow = RIGS[unit.champion!]();
        look.shadow.shade?.();
        look.shadow.root.visible = false;
        scene.add(look.shadow.root);
      }
    }
    rig.root.position.set(unit.pos.x, 0, unit.pos.z);
    scene.add(rig.root);
    looks.set(unit.id, look);
    return look;
  }
  function drop(id: number) {
    const look = looks.get(id);
    if (!look) return;
    scene.remove(look.rig.root);
    if (look.ring) scene.remove(look.ring);
    if (look.bubble) scene.remove(look.bubble);
    if (look.stars) scene.remove(look.stars);
    if (look.shadow) scene.remove(look.shadow.root);
    for (const b of look.pack ?? []) scene.remove(b.root);
    for (const g of [look.breath, look.crystals, look.calling, look.soul, look.foxfire, look.ruff, look.dream, look.shackle, look.field?.root, look.spring?.root, look.guard?.root, look.shell?.root, look.prey?.root, ...(look.threads ?? []), ...(look.aura ?? [])]) if (g) scene.remove(g);
    if (look.dragon) scene.remove(look.dragon.root, look.dragon.fire);
    look.rig.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.Sprite) o.material.dispose(); });
    looks.delete(id);
  }

  /** A spell on its way back drags two rainbows behind it. */
  function shotOf(p: { look: string; team: 0 | 1; rainbow?: boolean }) {
    const g = shotLook(p.look, p.team);
    if (!p.rainbow) return g;
    for (const k of [0, Math.PI]) g.add(rainbow(Array.from({ length: 10 }, (_, i) => { const t = i / 9; return new THREE.Vector3(-t * 4.6, Math.sin(t * 7 + k) * 0.45 * t, Math.cos(t * 7 + k) * 0.55 * t); }), 0.32));
    g.add(halo("#ffd0f4", 2.4, 0.5));
    return g;
  }
  function shotLook(look: string, team: 0 | 1) {
    const g = new THREE.Group(), color = look === "ember" ? "#ffb04a" : TEAM_COLOR[team];
    if (look === "toll") {
      for (let i = 0; i < 4; i++) { const arc = new THREE.Mesh(SHAPES.arc, light("#ffd890", 0.9 - i * 0.2)); arc.scale.set(1, 1.05 - i * 0.12, 1.25 - i * 0.16); arc.position.set(-i * 0.5, 0.1, 0); g.add(arc); }
      const h = halo("#ffd890", 2.6, 0.5); h.position.y = 0.9; g.add(h);
    } else if (look === "horns") {
      for (const z of [-1, 1]) { const c = new THREE.Mesh(SHAPES.crescent, light("#c86bff", 0.95)); c.scale.set(1, 1, 0.9); c.rotation.y = z * 0.7; c.position.z = z * 0.45; g.add(c); }
      g.add(halo("#d58aff", 3, 0.6));
    } else if (look === "claws") {
      for (const z of [-0.5, -0.17, 0.17, 0.5]) { const c = new THREE.Mesh(SHAPES.crescent, light(MOONLIT, 0.9)); c.scale.set(0.55, 1, 0.8); c.position.set(-Math.abs(z) * 0.5, 0, z); g.add(c); }
      g.add(halo(MOONLIT, 2, 0.5));
    } else if (look === "heel") {
      const shoe = buildHeel(1.5); shoe.name = "spins";
      g.add(heelTrail(), shoe);
    } else if (look === "pin") {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.005, 1, 6).rotateZ(-Math.PI / 2 + Math.PI), mat("#f2c868", { glow: 0.9, metal: 0.9, rough: 0.2 })), head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat("#ffb8ea", { glow: 1.6 })), tail = new THREE.Mesh(SHAPES.tail, light("#ff9ae0", 0.5)); head.position.x = -0.5; tail.scale.set(0.2, 1.7, 0.2); tail.rotation.z = Math.PI / 2;
      g.add(pin, head, tail, halo("#ffc2ee", 1.1, 0.7));
    } else if (look === "lance") {
      g.add(buildLance(1.25).root);
    } else if (look === "ringlet") {
      const hoop = new THREE.Mesh(SHAPES.thinRing, mat("#dfe8ff", { glow: 0.9, metal: 0.8, rough: 0.2 })), tail = new THREE.Mesh(SHAPES.tail, light("#a07bff", 0.55)); hoop.scale.setScalar(0.42); hoop.rotation.z = Math.PI / 2 - 0.3; tail.scale.set(0.26, 1.8, 0.26); tail.rotation.z = Math.PI / 2;
      g.add(hoop, tail, halo("#b28bff", 1.3, 0.7));
    } else if (look === "paw") {
      const { root } = buildPaw(1.05); root.rotation.y = Math.PI / 2; g.add(root);
      RAINBOW.forEach((c, i) => { const s = printSprite(c, 0.5, 0.75 - i * 0.09); s.position.set(-1.6 - i * 0.62, Math.sin(i * 2.2) * 0.4, Math.cos(i * 2.2) * 0.45); g.add(s); });
    } else if (look === "pawshot") {
      const tail = new THREE.Mesh(SHAPES.tail, light("#ff9ad8", 0.6)); tail.scale.set(0.3, 1.9, 0.3); tail.rotation.z = Math.PI / 2;
      g.add(printSprite("#ffd0f0", 0.62, 1), halo("#ff8ad0", 1.3, 0.7), tail);
    } else if (look === "beast" || look === "werewolf") {
      // the animal itself is drawn in drawBeasts
    } else if (look === "miracle") {
      const orb = buildOrb(0.34), tail = new THREE.Mesh(SHAPES.tail, light("#b8f07a", 0.5));
      orb.move(1.3, 1.3);
      tail.scale.set(0.7, 3.4, 0.7); tail.rotation.z = Math.PI / 2;
      g.add(orb.root, tail);
    } else if (look === "petal") {
      const leaf = new THREE.Mesh(LEAF, LEAFY), tail = new THREE.Mesh(SHAPES.tail, light("#b8f07a", 0.5)); leaf.scale.setScalar(0.5); leaf.rotation.z = -Math.PI / 2; tail.scale.set(0.26, 1.7, 0.26); tail.rotation.z = Math.PI / 2;
      g.add(leaf, tail, halo("#c8f07a", 1.2, 0.6));
    } else if (look === "spirit") {
      g.add(halo("#a98cff", 1.5, 0.8), halo("#efe6ff", 0.6, 1));
      const tail = new THREE.Mesh(SHAPES.tail, light("#8f7bff", 0.6)); tail.scale.set(0.34, 2.1, 0.34); tail.rotation.z = Math.PI / 2; g.add(tail);
    } else if (look === "crescent") {
      const blade = new THREE.Mesh(SHAPES.crescent, mat("#e2eaff", { glow: 1.7 })), wake = new THREE.Mesh(SHAPES.crescent, light("#7f7cff", 0.2)), wake2 = new THREE.Mesh(SHAPES.crescent, light("#5a3dff", 0.1)), shine = halo("#a9bcff", 5, 0.4);
      blade.scale.set(1.35, 1, 1.8); wake.scale.set(1.5, 0.6, 1.75); wake2.scale.set(1.5, 0.5, 1.6);
      wake.position.x = -0.75; wake2.position.x = -1.5;
      g.add(blade, wake, wake2, shine);
    } else if (look === "sun" || look === "moon") {
      const warm = look === "sun";
      g.add(warm ? sunDisc(1) : new THREE.Mesh(SHAPES.crescent, mat("#dfe8ff", { glow: 1.8 })), halo(warm ? "#ff9a3c" : "#9db2ff", 1.7, 0.6));
      if (!warm) g.children[0].scale.setScalar(0.3);
      const tail = new THREE.Mesh(SHAPES.tail, light(warm ? "#ff9a3c" : "#8f8cff", 0.6)); tail.scale.set(0.3, 1.8, 0.3); tail.rotation.z = Math.PI / 2; g.add(tail);
    } else if (look === "star") {
      const star = new THREE.Mesh(SHAPES.star, mat("#fff0cf", { glow: 2.4, rough: 0.3 })), tail = new THREE.Mesh(SHAPES.tail, light("#a98cff", 0.7));
      star.scale.setScalar(0.2);
      tail.scale.set(0.3, 2, 0.3);
      tail.rotation.z = Math.PI / 2;
      g.add(star, tail, halo("#ffd98f", 1.3, 0.7));
    } else {
      const size = look === "bolt" ? 0.32 : look === "ember" ? 0.17 : 0.12;
      g.add(new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), mat(color, { glow: 3 })), halo(color, size * 8, 0.8));
      const tail = new THREE.Mesh(new THREE.ConeGeometry(size * 0.8, size * 8, 8, 1, true).rotateZ(Math.PI / 2).translate(-size * 4, 0, 0), light(color, 0.5));
      g.add(tail);
    }
    return g;
  }

  // things that happened this tick

  const at = (unit: Unit) => looks.get(unit.id)?.rig.root.position ?? new THREE.Vector3(unit.pos.x, 0, unit.pos.z);
  function show(e: GameEvent) {
    const unit = "unit" in e ? world.units.find((u) => u.id === e.unit) ?? looks.get(e.unit)?.unit : undefined;
    const close = unit ? dist(unit.pos, me.pos) < 24 : true;
    if (e.type === "swing" && unit) { const l = looks.get(unit.id); if (l) l.swingAt = world.time; if (unit.champion === "maren" && close) sound.shot(); if (unit.champion === "alina" && close) sound.twinkle(); if ((unit.phase || unit.champion === "jessie") && close) sound.shot(); if (unit.champion === "wanderer" && close) sound.twinkle(); if (unit.champion === "mimi" && close) sound.pop(); if (unit.champion === "laura" && close) sound.twinkle(); if (unit.champion === "marten" && close) sound.rake(false); if (unit.champion === "tayra" && close) sound.whoosh(); }
    if (e.type === "damage") {
      const target = looks.get(e.target);
      if (!target) return;
      const p = target.rig.root.position;
      const involved = e.source === me.id || e.target === me.id;
      if (involved && e.amount > 0) write({ at: new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.8, target.rig.height * 0.85, p.z), text: String(e.amount), age: 0, big: e.big, mine: e.target === me.id });
      if (dist(target.unit.pos, me.pos) < 24) {
        effects.sparks(target.unit.pos, target.rig.height * 0.5, "#ffe2b0", e.big ? 12 : 5, e.big ? 5 : 3, 0.4, 0.2);
        if (involved) sound.hit();
      }
      if (e.target === me.id && e.big) shake = Math.max(shake, 0.3);
    }
    if (e.type === "heal" && e.amount > 0) {
      const l = looks.get(e.target);
      if (l && l.unit.team === 0) write({ at: l.rig.root.position.clone().setY(l.rig.height * 0.7), text: `+${e.amount}`, age: 0, big: false, mine: false, heal: true });
    }
    if (e.type === "starfall") { effects.starfall(e.pos, e.radius, e.time); if (dist(e.pos, me.pos) < 26) sound.starfall(); }
    if (e.type === "star") { const l = looks.get(e.target); if (l) effects.fallOn(l.rig.root.position, l.rig.height * 0.5, e.time); }
    if (e.type === "blessed" && unit && e.name !== "happy") { effects.burst(unit.pos, 1.9, e.name === "wish" ? "#ffe2a0" : "#a98cff"); if (close) sound.blessing(); }
    if (e.type === "wishes") {
      const caster = looks.get(e.caster);
      if (caster) effects.ripple(caster.rig.root.position, 42, "#ffe2a0");
      for (const [ids, good] of [[e.happy, true], [e.bad, false]] as const) for (const id of ids) { const l = looks.get(id); if (l) effects.wish(l.rig.root.position, good); }
      sound.wish();
      shake = Math.max(shake, 0.35);
      if (e.bad.includes(me.id)) hud.say("You are bewitched", 1.8);
    }
    if (e.type === "cast" && unit) {
      const l = looks.get(unit.id);
      const time = champion(unit.champion!).abilities[e.key].castTime;
      if (l && !e.again) { l.castAt = world.time; l.castKey = e.key; l.castFor = Math.max(0.42, time * 1.75); l.mode = e.mode; }
      if (unit === me) taught = true;
      if (!close) return;
      const id = `${unit.champion}-${e.key}`;
      if (id === "oru-q") sound.toll();
      if (id === "oru-w") sound.muffled();
      if (id === "oru-r") { sound.great(); shake = 0.6; }
      if (id === "maren-q" || id === "maren-e") sound.whoosh();
      if (id === "maren-w") { sound.whoosh(); effects.burst(unit.pos, 1.6, "#8f8ad8"); }
      if (id === "maren-r") sound.whoosh();
      if (id === "zella-e" && !e.again) {
        if (e.mode !== "lunar") { effects.burst(unit.pos, 2.2, "#ffb04a"); effects.flames(unit.pos, 1.4, "#ff9a35"); effects.sparks(unit.pos, 0.6, "#ffd98a", 20, 6); sound.whoosh(); }
        if (e.mode !== "solar") { effects.smoke(unit.pos, 1.8); sound.shadow(); }
      }
      if (id === "tiffany-q" && close) sound.heel();
      if (id === "marten-r" && !e.again && close) sound.growl();
      if (id === "laura-q" && close) sound.lance();
      if (id === "laura-w" && close) sound.hasten();
      if (id === "laura-r" && close) sound.wound();
      if (id === "mimi-q" && close) sound.cannon();
      if (id === "mimi-w" && close) sound.ruff();
      if (id === "mimi-e" && close) { sound.overdrive(); effects.sparks(unit.pos, 1.2, "#ffb0e8", 26, 5, 0.6, 0.26); }
      if (id === "mimi-r" && close) sound.lullaby();
      if (id === "wanderer-q") sound.miracle();
      if (id === "wanderer-r") { sound.growing(); if (unit.team === 0) hud.say("Lucia is calling the tree", 2); }
      if (id === "jessie-q") { sound.howl(); sound.slash(); }
      if (id === "jessie-w") { sound.blessing(); effects.burst(unit.pos, 2.4, "#a98cff"); }
      if (id === "jessie-r") sound.howl();
      if (id === "zella-q" && e.mode !== "solar") sound.moonlight();
    }
    if (e.type === "land" && unit) {
      if (unit.champion === "zella") {
        if (e.mode !== "lunar") { effects.burst(e.pos, e.radius, "#ffb04a"); effects.flames(e.pos, e.radius * 0.7, "#ff9a35"); effects.sparks(e.pos, 0.4, "#ffe0a0", 26, 8, 0.7, 0.3); if (close) sound.fire(); }
        if (e.mode !== "solar") { effects.smoke(e.pos, e.radius); effects.sparks(e.pos, 0.4, "#b7a2ff", 22, 6, 0.8, 0.28); if (close) sound.shadow(); }
        if (close) shake = Math.max(shake, 0.22);
      } else if (unit.champion === "alina") { effects.burst(e.pos, e.radius, "#b59bff"); effects.sparks(e.pos, 0.4, "#ffd98f", 34, 8, 0.8, 0.34); if (close) shake = Math.max(shake, 0.2); }
      else if (unit.champion === "oru") { effects.slam(e.pos, e.radius); shake = Math.max(shake, 0.5); if (close) sound.stone(); }
      else if (unit.champion === "tiffany") {
        const p = new THREE.Vector3(e.pos.x, 0, e.pos.z);
        effects.ripple(p, e.radius * 1.1, "#ffd98a"); effects.ripple(p, e.radius * 0.7, "#ff9ae0"); effects.burst(e.pos, e.radius * 0.7, "#ffc4f0"); effects.pillar(p, "#e07bff", "#fff0d8", e.radius * 0.4);
        DRESS.forEach((d, i) => { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; effects.sparks({ x: e.pos.x + Math.cos(a) * e.radius * 0.58, z: e.pos.z + Math.sin(a) * e.radius * 0.58 }, 1.4, d.glow, 34, 11, 1.1, 0.34); });
        if (dist(e.pos, me.pos) < 28) sound.applause(); shake = Math.max(shake, 0.9);
      } else if (unit.champion === "marten") { effects.burst(e.pos, e.radius, MOONLIT); clawAt(e.pos, -unit.facing, 0.9, 1); if (close) sound.pounce(); shake = Math.max(shake, 0.22); }
      else if (unit.champion !== "laura") { effects.burst(e.pos, e.radius, "#ff9a3d"); effects.flames(e.pos, e.radius, "#ff8a30"); effects.sparks(e.pos, 0.5, "#ffc46b", 22, 7); if (close) sound.fire(); if (e.key === "r") shake = Math.max(shake, 0.25); }
    }
    if (e.type === "beam") { effects.beam(e.from, e.to, e.width); if (dist(e.from, me.pos) < 26) sound.sunbeam(); }
    if (e.type === "sky") effects.sky(e.look, e.pos, e.radius, e.time);
    if (e.type === "eclipse") { const l = looks.get(e.target); if (l) { effects.eclipse(l.rig.root.position, l.rig.height * 0.6, l.unit.kind === "champion" ? 3.8 : 2.4); if (dist(l.unit.pos, me.pos) < 24) sound.eclipse(); } }
    if (e.type === "totality" && unit) { totality = { by: unit, from: world.time, until: world.time + e.seconds }; sound.totality(); shake = Math.max(shake, 0.4); hud.say("Total Eclipse", 1.8); }
    if (e.type === "finale") { for (const id of e.targets) { const l = looks.get(id); if (l) effects.finale(l.rig.root.position, l.rig.height * 0.55); } if (e.targets.length) { sound.great(); shake = Math.max(shake, 0.6); } }
    if (e.type === "breath" && unit) { const l = looks.get(unit.id); if (l) breathOf(l).until = world.time + e.seconds; effects.petals(unit.pos, 10, 1.1, 2.4); if (close) sound.mend(); }
    if (e.type === "pulse") { effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius, "#b8f07a"); effects.petals(e.pos, 14, 2.4, 2.4); if (dist(e.pos, me.pos) < 24) sound.mend(); }
    if (e.type === "picked") { effects.petals(e.pos, 9, 0.7, 2.2); effects.burst(e.pos, 1.3, "#ffe6a0"); if (dist(e.pos, me.pos) < 24) sound.miracle(); }
    if (e.type === "garden") { plant(e.pos, e.radius, e.seconds); if (dist(e.pos, me.pos) < 28) sound.garden(); }
    if (e.type === "bloom") { effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius, "#fff0b8"); effects.petals(e.pos, 34, e.radius * 0.9, 4); if (dist(e.pos, me.pos) < 28) sound.saved(); }
    if (e.type === "tree") {
      const tree = buildTree(), floor = new THREE.Group(), glowing = new THREE.Mesh(SHAPES.disc, light("#8fd45a", 0.2)), edge = new THREE.Mesh(SHAPES.thinRing, light("#d8f58a", 0.9)), inner = new THREE.Mesh(SHAPES.thinRing, light("#7fe6d2", 0.6));
      inner.scale.setScalar(0.62); floor.add(glowing, edge, inner); floor.scale.setScalar(e.radius); floor.position.set(e.pos.x, 0.12, e.pos.z); tree.root.position.set(e.pos.x, 0, e.pos.z);
      scene.add(tree.root, floor);
      trees.push({ from: world.time, until: world.time + e.seconds, tree, floor });
      effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius * 1.4, "#d8f58a"); effects.petals(e.pos, 36, e.radius * 0.7, 6);
      sound.tree(); shake = Math.max(shake, 0.4);
    }
    if (e.type === "interrupted" && unit?.champion === "wanderer" && e.key === "r") hud.say("The calling is broken", 1.8);
    if (e.type === "saved" && unit) { effects.life(at(unit), false); sound.saved(); hud.say(unit === me ? "A forgotten life saves you" : `A forgotten life saves ${nameOf(unit)}`, 2); }
    if (e.type === "marked" && unit) { const l = looks.get(unit.id); if (l) { l.soul ??= soulFor(); l.soul.visible = true; l.soul.position.set(unit.pos.x, 0, unit.pos.z); } hud.say(`${capital(nameOf(unit))} will get up again`, 2); }
    if (e.type === "revived" && unit) {
      const l = looks.get(unit.id);
      if (l) { l.diedAt = Infinity; l.from = { ...unit.pos }; l.to = { ...unit.pos }; if (l.soul) l.soul.visible = false; }
      effects.life(at(unit), true); sound.risen(); shake = Math.max(shake, 0.4);
      hud.say(unit === me ? "You are back" : `${capital(nameOf(unit))} is back`, 2.4);
    }
    if (e.type === "bite" || e.type === "slash") { const l = looks.get(e.target); if (l) { effects.claws(l.rig.root.position, l.rig.height * 0.55, e.type === "bite" ? 1.0 : 1.5, "#b79aff"); if (dist(l.unit.pos, me.pos) < 24) sound.bite(); } }
    if (e.type === "swarm") {
      const bats = buildBats(quality() ? 46 : 26), floor = new THREE.Group(), shade = new THREE.Mesh(SHAPES.disc, new THREE.MeshBasicMaterial({ color: "#140a30", transparent: true, opacity: 0.42, depthWrite: false }));
      floor.add(shade, new THREE.Mesh(SHAPES.thinRing, light("#b79aff", 0.8)), new THREE.Mesh(SHAPES.thinRing, light("#6a4dff", 0.5)));
      floor.children[2].scale.setScalar(0.86);
      floor.position.set(e.pos.x, 0.13, e.pos.z);
      scene.add(bats, floor);
      swarms.push({ pos: e.pos, radius: e.radius, from: world.time, until: world.time + e.seconds, bats, floor });
      if (dist(e.pos, me.pos) < 26) sound.bats();
    }
    if (e.type === "haunted") { const l = looks.get(e.target); if (l) effects.burst(l.unit.pos, 1.7, "#7a4dff"); }
    if (e.type === "dragon" && unit) {
      const l = looks.get(unit.id);
      if (l) { const d = dragonOf(l); d.from = world.time; d.until = world.time + e.seconds; d.last = { ...unit.pos }; }
      effects.ripple(at(unit), 14, "#b79aff"); effects.burst(unit.pos, 4, "#8a5cff"); effects.sparks(unit.pos, 1.6, "#d9c8ff", 46, 10, 0.9, 0.36);
      if (close) { sound.roar(); shake = Math.max(shake, 0.7); }
      hud.say(unit === me ? "You are the dragon" : `${capital(nameOf(unit))} is a dragon`, 1.8);
    }
    if (e.type === "human" && unit) { effects.smoke(unit.pos, 2.2); effects.sparks(unit.pos, 1.4, "#d9c8ff", 30, 7, 0.8, 0.3); if (close) sound.whoosh(); }
    if (e.type === "flask") effects.flask(e.from, e.to, e.time);
    if (e.type === "lamp") effects.lamp(e.pos, e.radius, e.bursts - world.time);
    if (e.type === "chime" && unit) { effects.chime(at(unit), 5); if (close) sound.chime(); }
    if (e.type === "level" && unit) {
      effects.levelUp(at(unit));
      if (unit === me) { sound.level(); if (me.level === 3) hud.say(`${champion(mine).abilities.r.name} is ready. Press R`, 3); }
    }
    if (e.type === "respawn" && unit) { const l = looks.get(unit.id); if (l) { l.diedAt = Infinity; l.from = { ...unit.pos }; l.to = { ...unit.pos }; } effects.levelUp(at(unit)); }
    if (e.type === "death") {
      const l = looks.get(e.unit);
      if (!l) return;
      l.diedAt = world.time;
      effects.sparks(l.unit.pos, 0.7, TEAM_COLOR[l.unit.team], l.unit.kind === "lantern" ? 9 : 40, l.unit.kind === "lantern" ? 3.5 : 7, 0.8);
      if (l.unit.kind === "champion") {
        const killer = world.units.find((u) => u.id === e.killer), by = killer?.kind === "champion" && killer !== l.unit ? nameOf(killer) : l.unit.team === 0 ? "their fire" : "your fire";
        if (l.unit === me) aiming = null;
        if (dist(l.unit.pos, me.pos) < 30 || l.unit === me) sound.death();
        hud.fell(l.unit, killer?.kind === "champion" && killer !== l.unit ? killer : null);
        const little = l.unit.champion === "wanderer", mine = l.unit === me || killer === me;
        if (little) effects.petals(l.unit.pos, 26, 0.9, 4);
        // the rest is in the corner
        if (mine) hud.say(capital(little ? `${by} sent ${nameOf(l.unit)} home` : l.unit.champion === "mimi" ? `${by} put ${nameOf(l.unit)} to sleep` : `${by} put ${nameOf(l.unit)} down`));
      }
    }
    if (e.type === "gore" && unit) { const l = looks.get(e.target); if (l) { const a = Math.atan2(l.unit.pos.z - unit.pos.z, l.unit.pos.x - unit.pos.x); for (const t of [1.1, -1.1]) clawAt(l.unit.pos, a, t, 1.5, "#d58aff"); effects.sparks(l.unit.pos, l.rig.height * 0.5, "#f0c8ff", 34, 9, 0.6, 0.26); effects.burst(l.unit.pos, 2.4, "#b04dff"); } if (close) sound.gore(); shake = Math.max(shake, 0.3); }
    if (e.type === "chomp") { const l = looks.get(e.target); if (l) { const a = open(buildMaw(0.75 + l.unit.radius * 0.5), 0.42); a.follow = l; a.high = l.rig.height * 0.5; effects.sparks(l.unit.pos, l.rig.height * 0.5, "#c86bff", 16, 5, 0.5, 0.22); if (dist(l.unit.pos, me.pos) < 24) sound.chomp(); if (unit === me && l.unit.kind === "champion") effects.sparks(me.pos, 1.8, "#ff9af8", 14, 3, 0.8, 0.22); } }
    if (e.type === "carapace" && unit) { const l = looks.get(unit.id); if (l) { if (l.shell) scene.remove(l.shell.root); l.shell = Object.assign(buildCarapace(), { from: world.time }); scene.add(l.shell.root); } if (close) sound.shell(); }
    if (e.type === "erupt" && unit) { open(buildEruption(e.radius), 0.95, e.pos); effects.burst(e.pos, e.radius, "#b04dff"); effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius, "#f0b8ff"); effects.sparks(e.pos, 1.2, "#e2a8ff", 50, 11, 0.7, 0.28); if (close) sound.erupt(); shake = Math.max(shake, 0.5); }
    if (e.type === "charge" && unit) { const l = looks.get(unit.id); if (l) { l.hop = undefined; } riding = { by: unit, last: { ...unit.pos } }; if (close) sound.hooves(); shake = Math.max(shake, 0.25); }
    if ((e.type === "ram" || e.type === "crash") && unit) { const l = looks.get(e.target); if (l) { effects.sparks(l.unit.pos, 1.2, e.type === "ram" ? "#e2a8ff" : "#d8d0c4", e.type === "ram" ? 40 : 60, 10, 0.7, 0.28); effects.burst(l.unit.pos, e.type === "ram" ? 2.6 : 3.8, e.type === "ram" ? "#b04dff" : "#d9c2ff"); if (e.type === "crash") { effects.slam(l.unit.pos, 3); numbers.push({ at: l.rig.root.position.clone().setY(l.rig.height + 0.6), text: "Crushed", age: 0, big: true, mine: l.unit === me }); } } if (close) { if (e.type === "ram") sound.gore(); else sound.crash(); } shake = Math.max(shake, e.type === "ram" ? 0.45 : 0.8); }
    if (e.type === "extinction" && unit) { open(buildAwakening(), 1.8, unit.pos); const p = at(unit); effects.pillar(p, "#8f2fff", "#ffd8ff", 2.6); effects.ripple(p, 7, "#c86bff"); effects.ripple(p, 4, "#ff9af8"); effects.sparks(unit.pos, 0.6, "#d58aff", 70, 12, 1, 0.32); if (close || unit === me) sound.extinction(); hud.say(unit === me ? "The void is awake" : `${capital(nameOf(unit))} lets the void out`, 1.8); shake = Math.max(shake, 0.9); }
    if (e.type === "calm" && unit) { effects.sparks(unit.pos, 1.4, "#c86bff", 26, 4, 0.8, 0.24); }
    if (e.type === "rake" && unit) { const a = Math.atan2(e.way.z, e.way.x), p = { x: unit.pos.x + e.way.x * 1.9, z: unit.pos.z + e.way.z * 1.9 }; clawAt(p, a, e.second ? -0.7 : 0.7, e.second ? 1.7 : 1.4); if (close) sound.rake(e.second); }
    if ((e.type === "pounce" || e.type === "slam" || e.type === "lunge") && unit) {
      const l = looks.get(e.target);
      if (l) { const a = Math.atan2(l.unit.pos.z - unit.pos.z, l.unit.pos.x - unit.pos.x); clawAt(l.unit.pos, a, 0.8, 1.15); if (e.type !== "slam") clawAt(l.unit.pos, a, -0.8, 1.15); effects.sparks(l.unit.pos, l.rig.height * 0.5, "#c8f6ff", 30, 8, 0.5, 0.22); if (e.type === "lunge" && e.behind) { numbers.push({ at: l.rig.root.position.clone().setY(l.rig.height + 0.4), text: "Crippled", age: 0, big: true, mine: l.unit === me }); } }
      if (close) sound.pounce(); shake = Math.max(shake, 0.2);
    }
    if (e.type === "scent" && unit && (unit === me || e.target === me.id)) { sound.heartbeat(); const l = looks.get(e.target); if (l) effects.ripple(l.rig.root.position, 1.8, MOONLIT); }
    if (e.type === "leap" && unit) { const l = looks.get(unit.id); if (l) { l.hop = { from: world.time, seconds: e.seconds, up: l.perch ?? 0, down: e.wall ? 1.75 : 0 }; l.perch = e.wall ? 1.75 : 0; } effects.sparks(unit.pos, 0.3, "#b8a890", 16, 4, 0.5, 0.2); if (close) sound.leap(); }
    if (e.type === "cling" && unit) { effects.sparks(unit.pos, 1.9, "#cfc8bd", 22, 4, 0.6, 0.2); if (close) sound.grab(); }
    if (e.type === "nightstep" && unit) { open(buildSmoke(), 0.95, unit.pos); effects.sparks(unit.pos, 1.8, AMBER, 6, 2, 0.6, 0.18); if (close) sound.nightstep(); }
    if (e.type === "deeper" && unit) { effects.petals(unit.pos, 12, 1.2, 2.2); if (unit === me) sound.nightstep(); }
    if (e.type === "hunt" && unit) { const l = looks.get(e.target); if (l) { const m = open(buildMoonrise(e.seconds), 2.2); m.follow = l; m.faces = true; } if (close || e.target === me.id || unit === me) sound.hunt(); hud.say(unit === me ? "The hunt begins" : e.target === me.id ? "Marten is hunting you" : `Marten hunts ${l ? champion(l.unit.champion!).name : "somebody"}`, 1.8); shake = Math.max(shake, 0.25); }
    if (e.type === "footprint" && unit) { const l = looks.get(e.target); if (l && (unit.team === 0 || l.unit === me)) { const a = unit.pos, b = l.unit.pos, d = Math.min(5, Math.floor(dist(a, b) / 1.6)); for (let i = 1; i <= d; i++) effects.stamp({ x: a.x + (b.x - a.x) * (i / (d + 1)), z: a.z + (b.z - a.z) * (i / (d + 1)) }, 0.9, AMBER); effects.ripple(l.rig.root.position, 2.2, AMBER); if (l.unit === me || unit === me) sound.heartbeat(); } }
    if (e.type === "flurry" && unit) { if (close) sound.growl(); }
    if (e.type === "claw") { const l = looks.get(e.target), m = unit; if (l && m) { clawAt(l.unit.pos, m.facing, (Math.random() - 0.5) * 2.6, e.last ? 1.7 : 1.05, e.last ? "#ffd27a" : MOONLIT); effects.sparks(l.unit.pos, l.rig.height * 0.5, e.last ? "#ffe0a0" : "#c8f6ff", e.last ? 54 : 14, e.last ? 11 : 7, 0.6, 0.24); if (e.last) effects.burst(l.unit.pos, 2.6, MOONLIT); if (close) { if (e.last) sound.pounce(); else sound.rake(true); } shake = Math.max(shake, e.last ? 0.6 : 0.14); } }
    if (e.type === "continues" && unit) { hud.say(unit === me ? "The hunt continues. Press R" : "The hunt continues", 2.6); if (close || unit === me) sound.hunt(); }
    if (e.type === "gown" && unit) { const p = at(unit); effects.ripple(p, 4, "#ffd98a"); effects.sparks(unit.pos, 1.4, "#ffe6b0", 60, 9, 0.9, 0.3); effects.burst(unit.pos, 2.6, "#ff9ae0"); if (close) sound.gown(); hud.say(unit === me ? "Not in this dress" : `${capital(nameOf(unit))} is protected by the gown`, 1.8); }
    if (e.type === "rhythm" && unit === me) { sound.rhythm(); effects.sparks(me.pos, 1.6, "#ffd98a", 14, 4, 0.5, 0.2); }
    if (e.type === "powder") { const l = looks.get(e.target); if (l) { const a = open(buildCompact(), 1.1); a.follow = l; a.high = l.rig.height + 0.35; effects.sparks(l.unit.pos, l.rig.height * 0.8, "#ffb8dc", 26, 3, 0.9, 0.24); if (dist(l.unit.pos, me.pos) < 24) sound.powder(); } }
    if (e.type === "storm") { open(buildStorm(e.radius, e.grand), e.seconds + 0.2, e.pos); effects.burst(e.pos, e.radius, e.grand ? "#ffd98a" : "#e08bff"); effects.sparks(e.pos, 0.8, "#ffc4f0", e.grand ? 60 : 36, 9, 0.8, 0.28); if (dist(e.pos, me.pos) < 26) sound.storm(); shake = Math.max(shake, e.grand ? 0.45 : 0.2); }
    if (e.type === "venue") { venue = buildVenue(e.radius, e.seconds); open(venue, e.seconds + 0.3, e.pos); effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius, "#ffd98a"); if (dist(e.pos, me.pos) < 30) { sound.curtain(); hud.say("The Grand Collection", 1.5); } }
    if (e.type === "dress") { const a = open(buildFalling(e.look, e.time), e.time + 0.35, e.pos), stage = venue, { look, pos } = e; a.follow = looks.get(e.target); a.at = e.time; a.land = () => { const p = a.follow ? a.follow.unit.pos : pos; stage?.place(look); effects.burst(p, 2.2, DRESS[look].glow); effects.sparks(p, 1, DRESS[look].trim, 30, 7, 0.7, 0.28); if (dist(p, me.pos) < 28) sound.dress(look); }; }
    if (e.type === "motion" && unit && unit === me) { effects.sparks(unit.pos, 1.5, e.fast ? "#8fe6ff" : "#b58bff", 16, 4, 0.6, 0.2); sound.twinkle(); }
    if (e.type === "shatter") { effects.burst(e.pos, e.radius, "#8fdcff"); effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius * 1.2, "#c9f0ff"); effects.sparks(e.pos, 1.2, "#d6f4ff", 46, 9, 0.6, 0.26); if (dist(e.pos, me.pos) < 24) sound.shatter(); shake = Math.max(shake, 0.3); }
    if (e.type === "field" && unit) { const l = looks.get(unit.id); if (l) { if (l.field) scene.remove(l.field.root); l.field = Object.assign(buildField(e.radius), { from: world.time, until: world.time + e.seconds }); scene.add(l.field.root); } effects.ripple(at(unit), e.radius, "#a5e8ff"); }
    if (e.type === "zero") { const z = Object.assign(buildZero(e.radius), { from: world.time, until: world.time + e.seconds, after: e.after }); z.root.position.set(e.pos.x, 0.11, e.pos.z); scene.add(z.root); zeros.push(z); effects.ripple(new THREE.Vector3(e.pos.x, 0, e.pos.z), e.radius, "#8fdcff"); if (dist(e.pos, me.pos) < 26) sound.zero(); }
    if (e.type === "rooted" && unit) { const l = looks.get(unit.id); if (l && !l.shackle) { l.shackle = buildShackle(); scene.add(l.shackle); } effects.sparks(unit.pos, 0.6, "#a5e8ff", 20, 5, 0.5, 0.22); if (close && unit.kind === "champion") sound.rooted(); }
    if (e.type === "catastrophe" && unit) { const l = looks.get(unit.id); if (l) { if (l.spring) scene.remove(l.spring.root); l.spring = Object.assign(buildSpring(e.radius), { from: world.time, until: world.time + e.delay }); scene.add(l.spring.root); } hud.say(unit === me ? "Everything stops" : `${capital(nameOf(unit))} takes all the motion`, 1.4); }
    if (e.type === "land" && unit?.champion === "laura" && e.key === "r") {
      const p = new THREE.Vector3(e.pos.x, 0, e.pos.z);
      effects.ripple(p, e.radius * 1.15, "#c79bff"); effects.ripple(p, e.radius * 0.8, "#a5e8ff"); effects.burst(e.pos, e.radius * 0.6, "#b58bff"); effects.pillar(p, "#8f6bff", "#e6f6ff", e.radius * 0.42);
      effects.sparks(e.pos, 0.6, "#bfe9ff", 90, 15, 1.1, 0.34); if (close) sound.release(); shake = Math.max(shake, 1);
    }
    if (e.type === "pawed") { const l = looks.get(e.target); if (l) { effects.burst(l.unit.pos, 2.3, "#ff9ad8"); effects.sparks(l.unit.pos, 1.3, "#ffe0f4", 34, 7, 0.6, 0.3); effects.stamp(l.unit.pos, 2.4, "#ff9ad8"); if (dist(l.unit.pos, me.pos) < 24) sound.boop(); shake = Math.max(shake, 0.2); } }
    if (e.type === "oops") { const l = looks.get(e.target); if (l) { numbers.push({ at: l.rig.root.position.clone().setY(l.rig.height + 0.2), text: "Oops!", age: 0, big: true, mine: e.target === me.id }); effects.sparks(l.unit.pos, l.rig.height * 0.6, "#ff7ab0", 22, 6, 0.5, 0.24); if (dist(l.unit.pos, me.pos) < 24) sound.oops(); } }
    if (e.type === "ruffed" && unit) { const p = at(unit); effects.ripple(p, 3.4, "#ffb8f0"); effects.sparks(unit.pos, 1.4, "#c8f0ff", 40, 7, 0.7, 0.28); numbers.push({ at: p.clone().setY(2.7), text: "Ruff!", age: 0, big: true, mine: false }); if (close) sound.bark(); shake = Math.max(shake, 0.25); }
    if (e.type === "dream" && unit) { const l = looks.get(unit.id); if (l) dreamFor(l, e.radius, e.seconds); effects.ripple(at(unit), e.radius, "#c8a8ff"); hud.say(unit === me ? "You are dreaming" : `${capital(nameOf(unit))} is dreaming`, 1.8); }
    if (e.type === "petbite") { const l = looks.get(e.target); if (l) effects.sparks(l.unit.pos, l.rig.height * 0.45, e.stun ? "#ffe27a" : "#e8c8ff", e.stun ? 16 : 6, 4, 0.4, 0.2); if (e.stun && l && dist(l.unit.pos, me.pos) < 24) sound.yap(); }
    if ((e.type === "bought" || e.type === "sold") && unit === me) sound.coin();
    if (e.type === "blocked" && unit) { const p = at(unit); effects.ripple(p, 2.6, "#9cc4ff"); effects.sparks(unit.pos, 1.4, "#cfe2ff", 26, 5, 0.5, 0.2); numbers.push({ at: p.setY(2.2), text: "Blocked", age: 0, big: true, mine: false }); if (close) sound.mirror(); }
    if (e.type === "braced" && unit) { effects.burst(unit.pos, 2.4, "#8ff0d0"); if (close) sound.stone(); }
    if (e.type === "peck") { const l = looks.get(e.target); if (l) effects.sparks(l.unit.pos, l.rig.height * 0.55, "#ffd98a", 14, 5, 0.35, 0.16); }
    if (e.type === "wave" && world.wave === 1) hud.say("The lanterns are walking", 2.6);
    if (e.type === "over") { finished = 0.001; shop.end(); shake = 1; if (e.winner === 0) sound.win(); else sound.lose(); }
  }

  // input

  const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function findCursor() {
    ray.setFromCamera(new THREE.Vector2((pointer.x / innerWidth) * 2 - 1, -(pointer.y / innerHeight) * 2 + 1), camera);
    if (ray.ray.intersectPlane(floor, hit)) { cursor.x = hit.x; cursor.z = hit.z; }
  }
  const project = (v: THREE.Vector3): [number, number] => { v.project(camera); return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2]; };
  function under(): Unit | null {
    let best: Unit | null = null, bestD = Infinity;
    for (const { unit, rig } of looks.values()) {
      if (unit.dead || unit.team === 0 || !canSee(world, me, unit)) continue;
      const p = rig.root.position;
      const [x, y] = project(new THREE.Vector3(p.x, rig.height * 0.45, p.z)), [, top] = project(new THREE.Vector3(p.x, rig.height, p.z));
      const d = Math.hypot(pointer.x - x, pointer.y - y), size = Math.max(touch ? 34 : 24, (y - top) * 1.15);
      if (d < size && d < bestD) { best = unit; bestD = d; }
    }
    return best;
  }
  function command(first: boolean) {
    findCursor();
    const target = under();
    if (target) { attack(world, me, target); if (first) effects.click(target.pos, "#ff5a4e"); }
    else { moveTo(world, me, cursor); if (first) effects.click(cursor, "#35e2c4"); }
  }
  const nearest = (range: number) => world.units.filter((u) => u.team === 1 && !u.dead && canSee(world, me, u) && dist(u.pos, me.pos) < range)
    .sort((a, b) => dist(a.pos, me.pos) - (a.kind === "champion" ? 4 : 0) - dist(b.pos, me.pos) + (b.kind === "champion" ? 4 : 0))[0];
  function quickCast(key: Key) {
    const target = nearest(15), { shape } = abilityNow(world, me, key).aim;
    if (shape === "friend") { cast(world, me, key, friend.pos); return; }
    cast(world, me, key, target ? target.pos : { x: me.pos.x + Math.cos(me.facing) * 6, z: me.pos.z + Math.sin(me.facing) * 6 });
  }

  const off = new AbortController(), on = { signal: off.signal };
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), on);
  canvas.addEventListener("pointerdown", (e) => {
    if (match.paused || finished) return;
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (aiming && e.button === 0) { findCursor(); cast(world, me, aiming, cursor); aiming = null; return; }
    aiming = null;
    held = true;
    nextHold = world.time + 0.25;
    canvas.setPointerCapture(e.pointerId);
    command(true);
  }, on);
  addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, on);
  addEventListener("pointerup", () => { held = false; }, on);
  addEventListener("pointercancel", () => { held = false; }, on);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom = Math.min(1.35, Math.max(0.6, zoom * (1 + e.deltaY * 0.0009))); }, { ...on, passive: false });
  const keyOf = (e: KeyboardEvent) => ({ KeyQ: "q", KeyW: "w", KeyE: "e", KeyR: "r" })[e.code] as Key | undefined;
  addEventListener("keydown", (e) => {
    if (match.paused || finished || e.repeat || e.ctrlKey || e.metaKey) return;
    const key = keyOf(e);
    if (key && canCast(world, me, key)) aiming = key;
    if (e.code === "Escape") aiming = null;
    if (e.code === "KeyP") shop.toggle();
    if (e.code === "KeyS") stop(me);
    if (e.code === "KeyA") { const t = nearest(14); if (t) attack(world, me, t); }
  }, on);
  addEventListener("keyup", (e) => { const key = keyOf(e); if (key && aiming === key) { findCursor(); cast(world, me, key, cursor); aiming = null; } }, on);

  function drawAim() {
    stage.aim.visible = aiming !== null && !me.dead;
    if (!aiming || me.dead) return;
    const a = abilityNow(world, me, aiming), p = at(me);
    stage.aim.position.set(p.x, 0.16, p.z);
    stage.reach.visible = a.range > 0;
    stage.reach.scale.setScalar(Math.max(0.01, a.range));
    stage.line.visible = a.aim.shape === "line";
    stage.spot.visible = a.aim.shape !== "line";
    if (a.aim.shape === "line") { stage.line.scale.set(a.range, 1, a.aim.width); stage.line.rotation.y = -Math.atan2(cursor.z - p.z, cursor.x - p.x); }
    else {
      // a friend in reach is picked for you
      const pick = a.aim.shape === "friend" ? withFriend(world, me, cursor, a.range)[1] ?? me : null, spot = pick && at(pick);
      const to = spot ? { x: spot.x, z: spot.z } : a.aim.shape !== "circle" ? { x: p.x, z: p.z } : clampTo({ x: p.x, z: p.z }, cursor, a.range);
      stage.spot.position.set(to.x - p.x, 0, to.z - p.z);
      stage.spot.scale.setScalar("radius" in a.aim ? a.aim.radius : 1.5);
    }
  }

  // bars and numbers

  function drawStar(x: number, y: number, size: number, color: string) {
    pen.beginPath();
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, r = k % 2 ? size * 0.36 : size; pen.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); }
    pen.closePath();
    pen.lineWidth = 3; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.fillStyle = color; pen.fill();
  }

  // Scorch or Gloom, waiting for the other half
  function drawOrb(x: number, y: number, half: "solar" | "lunar") {
    pen.beginPath();
    if (half === "solar") for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, r = k % 2 ? 6 : 10; pen.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); }
    else { pen.arc(x, y, 9, -2.0, 2.0); pen.quadraticCurveTo(x + 5, y, x - 3.7, y - 8.2); }
    pen.closePath();
    pen.lineWidth = 3; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.fillStyle = half === "solar" ? "#ffae42" : "#c3cfff"; pen.fill();
  }

  // Life Fragments. pale while they still have to rest
  function drawLeaf(x: number, y: number, have: boolean, ready: boolean) {
    pen.beginPath(); pen.moveTo(x - 8, y); pen.quadraticCurveTo(x, y - 8, x + 8, y); pen.quadraticCurveTo(x, y + 8, x - 8, y); pen.closePath();
    pen.lineWidth = 3; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.fillStyle = !have ? "#2c4a44" : ready ? "#7ff0d8" : "#7d9a92"; pen.fill();
  }

  // Vulnerable: a cracked heart
  function drawHeart(x: number, y: number) {
    pen.beginPath(); pen.moveTo(x, y + 9); pen.bezierCurveTo(x - 17, y - 3, x - 9, y - 14, x, y - 5); pen.bezierCurveTo(x + 9, y - 14, x + 17, y - 3, x, y + 9); pen.closePath();
    pen.lineWidth = 3; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.fillStyle = "#ff5f8f"; pen.fill();
    pen.beginPath(); pen.moveTo(x + 1, y - 6); pen.lineTo(x - 3, y - 1); pen.lineTo(x + 3, y + 1); pen.lineTo(x, y + 7); pen.lineWidth = 2; pen.stroke();
  }

  // Haunted
  function drawBat(x: number, y: number) {
    const f = Math.sin(world.time * 14) * 3;
    pen.beginPath();
    pen.moveTo(x, y - 4);
    for (const [a, b] of [[4, -7 - f], [13, -6 - f], [11, 0], [7, -1], [4, 5], [0, 3], [-4, 5], [-7, -1], [-11, 0], [-13, -6 - f], [-4, -7 - f]]) pen.lineTo(x + a, y + b);
    pen.closePath();
    pen.lineWidth = 3; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.fillStyle = "#c79bff"; pen.fill();
  }

  const FONT = "'Archivo Variable', sans-serif", hot = themeOf(mine).hot;
  /** A small bar that leans, like everything else on the screen. */
  function slab(x: number, y: number, w: number, h: number) {
    if (w <= 0) return;
    const k = h * 0.16;
    pen.beginPath(); pen.moveTo(x + k, y); pen.lineTo(x + w + k, y); pen.lineTo(x + w - k, y + h); pen.lineTo(x - k, y + h); pen.closePath(); pen.fill();
  }

  function drawOverlay(dt: number) {
    const ratio = Math.min(devicePixelRatio, 2);
    if (overlay.width !== Math.round(innerWidth * ratio) || overlay.height !== Math.round(innerHeight * ratio)) { overlay.width = Math.round(innerWidth * ratio); overlay.height = Math.round(innerHeight * ratio); }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, innerWidth, innerHeight);
    pen.textAlign = "center";
    const v = new THREE.Vector3();
    for (const l of looks.values()) {
      const { unit, rig } = l;
      if (unit.dead || (unit.team === 1 && !canSee(world, me, unit))) continue;
      const p = rig.root.position;
      const dragon = unit.dragonUntil > world.time, [x, y] = project(v.set(p.x, dragon ? 5.4 : rig.height + (unit.cling ? p.y : 0) + (unit.kind === "watchfire" ? 0.7 : 0.45), p.z));
      if (x < -80 || x > innerWidth + 80 || y < -40 || y > innerHeight + 40) continue;
      const hero = unit.kind === "champion", w = hero ? 108 : unit.kind === "watchfire" ? 132 : 32, h = hero ? 11 : unit.kind === "watchfire" ? 11 : 4;
      const left = Math.round(x - w / 2), top = Math.round(y - h), whole = Math.max(unit.maxHp, unit.hp + unit.shield), part = (from: number, to: number, y0 = top, tall = h) => slab(left + from * w, y0, Math.max(0, to - from) * w, tall);
      // what was just lost stays white for a moment
      l.lag = l.lag === undefined || unit.hp / whole >= l.lag ? unit.hp / whole : ease(l.lag, unit.hp / whole, 5, dt);
      pen.fillStyle = "#0b0614e0"; slab(left - 2, top - 2, w + 4, h + 4 + (hero && unit.usesMana ? 5 : 0));
      if (dragon) {
        // wings on the health bar while she is one
        pen.fillStyle = "#b79aff"; pen.strokeStyle = "#0b0614"; pen.lineWidth = 3;
        for (const m of [-1, 1]) { const e = x + m * (w / 2 + 3), c = top + h / 2; pen.beginPath(); pen.moveTo(e, c + 6); pen.quadraticCurveTo(e + m * 6, c - 14, e + m * 27, c - 17); pen.lineTo(e + m * 21, c - 7); pen.lineTo(e + m * 22, c + 1); pen.lineTo(e + m * 13, c - 1); pen.lineTo(e + m * 11, c + 7); pen.closePath(); pen.stroke(); pen.fill(); }
      }
      pen.fillStyle = "#fff"; part(unit.hp / whole, l.lag);
      pen.fillStyle = dragon ? "#8f6bff" : unit === me ? hot : TEAM_COLOR[unit.team]; part(0, unit.hp / whole);
      if (unit.shield > 0) { pen.fillStyle = "#e9f0ff"; part(unit.hp / whole, (unit.hp + unit.shield) / whole); }
      if (unit.mark && unit.mark.until > world.time) drawStar(x + w / 2 + 13, top + h / 2, 10, "#ffe2a0");
      if (unit.scorch && unit.scorch.until > world.time) drawOrb(x - w / 2 - 13, top + h / 2, "solar");
      if (unit.gloom && unit.gloom.until > world.time) drawOrb(x - w / 2 - 13, top + h / 2, "lunar");
      if (unit.haunted && unit.haunted.until > world.time) drawBat(x - w / 2 - 16, top + h / 2);
      if (unit.vulnerable && unit.vulnerable.until > world.time) drawHeart(x - w / 2 - 14, top + h / 2);
      for (const m of looks.values()) if (m.unit.champion === "marten" && !m.unit.dead && m.unit.hunted.target === unit.id && m.unit.hunted.until > world.time && (m.unit.team === 0 || unit === me)) for (let k = 0; k < 3; k++) {
        // one claw mark for every Hunt
        const cx = x + (k - 1) * 14, cy = top - (hero ? 36 : 14); pen.beginPath(); pen.moveTo(cx + 5, cy - 9); pen.quadraticCurveTo(cx + 1, cy, cx - 5, cy + 8); pen.lineCap = "round"; pen.lineWidth = 7; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.lineWidth = 4; pen.strokeStyle = k < m.unit.hunted.count ? MOONLIT : "#ffffff40"; pen.stroke();
      }
      // how many of Mimi's hits are on this one
      for (const m of looks.values()) if (m.unit.paws.target === unit.id && m.unit.paws.count > 0 && !m.unit.dead) for (let k = 0; k < 3; k++) { pen.beginPath(); pen.arc(x + (k - 1) * 13, top - (hero ? 33 : 11), 4.4, 0, 7); pen.lineWidth = 3; pen.strokeStyle = "#0b0614"; pen.stroke(); pen.fillStyle = k < m.unit.paws.count ? "#ff8ac8" : "#4a3550"; pen.fill(); }
      if (!hero) continue;
      if (unit.usesMana) { pen.fillStyle = "#6b92ff"; part(0, unit.mana / unit.maxMana, top + h + 1.5, 3.5); }
      const wishes = unit.blessings.find((b) => b.name === "wish"), low = top + h + (unit.maxMana ? 15 : 11);
      if (unit.fragments.count > 0) for (let k = 0; k < 3; k++) drawLeaf(x + (k - 1) * 19, low + (wishes ? 17 : 0), k < unit.fragments.count, unit.fragments.ready <= world.time);
      if (wishes) for (let k = 0; k < wishes.left; k++) drawStar(x + (k - 1) * 17, low, 7, "#ffd98f");
      if (unit.bewitched.until > world.time) { pen.font = `800 15px ${FONT}`; pen.lineWidth = 3.5; pen.strokeStyle = "#0b0614"; pen.fillStyle = "#c79bff"; pen.strokeText("Bewitched", x, top - 28); pen.fillText("Bewitched", x, top - 28); }
      pen.fillStyle = "#0b061499";
      for (let k = 200; k < whole; k += 200) slab(left + (k / whole) * w - 0.75, top, 1.5, h * 0.6);
      // level in a chip, then the name
      const { name } = champion(unit.champion!), chip = 19;
      pen.font = `800 15px ${FONT}`;
      const wide = pen.measureText(name).width + chip + 5, start = x - wide / 2;
      pen.fillStyle = unit === me ? hot : TEAM_COLOR[unit.team]; slab(start, top - 23, chip, 17);
      pen.fillStyle = "#0b0614"; pen.font = `900 13px ${FONT}`; pen.fillText(String(unit.level), start + chip / 2, top - 10);
      pen.textAlign = "left"; pen.font = `800 15px ${FONT}`; pen.lineWidth = 3.5; pen.strokeStyle = "#0b0614"; pen.fillStyle = "#fff";
      pen.strokeText(name, start + chip + 5, top - 9); pen.fillText(name, start + chip + 5, top - 9);
      pen.textAlign = "center";
    }
    for (const n of numbers) {
      n.age += dt;
      const [x, y] = project(v.copy(n.at));
      const rise = 1 - (1 - Math.min(1, n.age / 0.8)) ** 2, pop = 1 + Math.max(0, 1 - n.age * 7) * (n.big ? 0.9 : 0.5);
      pen.globalAlpha = Math.max(0, 1 - Math.max(0, n.age - 0.45) / 0.35);
      pen.font = `900 expanded ${Math.round((n.big ? 27 : 18) * pop)}px ${FONT}`;
      pen.lineWidth = n.big ? 6 : 4.5; pen.lineJoin = "round"; pen.strokeStyle = "#0b0614"; pen.fillStyle = n.heal ? "#9dff8a" : n.mine ? "#ff7a70" : n.big ? "#ffe07a" : "#fff";
      pen.strokeText(n.text, x, y - rise * 46); pen.fillText(n.text, x, y - rise * 46);
    }
    pen.globalAlpha = 1;
    while (numbers.length && numbers[0].age > 0.8) numbers.shift();
  }

  const quality = () => stage.renderer.shadowMap.enabled;
  function dragonOf(l: Look) {
    if (l.dragon) return l.dragon;
    const fire = new THREE.Group(), glow = new THREE.Mesh(SHAPES.disc, light("#6a3dff", 0.17)), edge = new THREE.Mesh(SHAPES.thinRing, light("#b79aff", 0.6)), flames: THREE.Object3D[] = [], { radius } = champion("jessie").abilities.r.aim as { radius: number };
    glow.scale.setScalar(radius); edge.scale.setScalar(radius);
    fire.add(glow, edge);
    for (let i = 0; i < (quality() ? 20 : 11); i++) { const a = i * 2.4, r = radius * Math.sqrt((i + 0.5) / 20) * 0.94, f = flame(i % 3 ? "#7a45ff" : "#4a7dff", 1.5, 2.2, i * 3.1); f.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); fire.add(f); flames.push(f); }
    const lamp = new THREE.PointLight("#8f6bff", 60, 12, 1.7);
    lamp.position.y = 1.6;
    fire.add(lamp);
    l.dragon = Object.assign(buildBeast("dragon"), { fire, flames, from: -99, until: -99, last: { x: 0, z: 0 } });
    scene.add(l.dragon.root, fire);
    l.dragon.fade(0);
    fire.visible = false;
    return l.dragon;
  }

  function plant(pos: Vec, radius: number, seconds: number) {
    const root = new THREE.Group(), grass = new THREE.Mesh(SHAPES.disc, light("#6fbf4a", 0.2)), edge = new THREE.Mesh(SHAPES.thinRing, light("#c8f07a", 0.9)), dome = shell(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), "#7fd45a", "#d8ffb0", 0.1);
    grass.scale.setScalar(radius); edge.scale.setScalar(radius); dome.scale.set(radius, radius * 0.62, radius);
    root.add(grass, edge, dome);
    const lilies = Array.from({ length: quality() ? 17 : 10 }, (_, i) => { const f = lily(i % 3 === 1), a = i * 2.4, r = radius * Math.sqrt((i + 0.6) / 17) * 0.93; f.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r); f.rotation.y = i; root.add(f); return f; });
    const flies = [0, 1, 2, 3].map((i) => { const b = butterfly(i, 0.42); root.add(b.root); return b; }), drift = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(LEAF, LEAFY); root.add(m); return m; });
    root.position.set(pos.x, 0.1, pos.z);
    scene.add(root);
    gardens.push({ from: world.time, until: world.time + seconds, root, lilies, dome, flies, drift, radius });
  }
  function breathOf(l: Look) {
    if (l.breath) return l.breath;
    const g: Look["breath"] & {} = new THREE.Group();
    for (let k = 0; k < 2; k++) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = t * Math.PI * 3.2 + k * Math.PI; return new THREE.Vector3(Math.cos(a) * (1.15 - t * 0.35), t * 2.7, Math.sin(a) * (1.15 - t * 0.35)); })), 70, 0.045, 6), light(k ? "#c8f07a" : "#8fe6c0", 0.7)));
    scene.add(g);
    return (l.breath = g);
  }
  function soulFor() {
    const g = new THREE.Group(), a = halo("#8fe6d2", 2.6, 0.7), b = halo("#ffffff", 0.9, 0.9);
    a.position.y = b.position.y = 1.3;
    g.add(a, b, new THREE.Mesh(SHAPES.thinRing, light("#8fe6d2", 0.8)));
    g.children[2].position.y = 0.13;
    scene.add(g);
    return g;
  }

  // Tiffany: everything that has its own little act, and ends by itself
  type Running = Act & { from: number; until: number; follow?: Look; high?: number; faces?: boolean; at?: number; land?: () => void };
  const acts: Running[] = [];
  let venue: ReturnType<typeof buildVenue> | null = null;
  function open(act: Act, seconds: number, pos?: Vec) {
    const a: Running = Object.assign(act, { from: world.time, until: world.time + seconds });
    if (pos) a.root.position.set(pos.x, 0.12, pos.z);
    scene.add(a.root); acts.push(a);
    return a;
  }
  function clawAt(pos: Vec, facing: number, tilt: number, size: number, color?: string) { const a = open(buildClaws(size, facing, tilt, color), 0.46, pos); a.root.position.y = 1.35; }
  /** The mark over somebody Marten smells, for him and for them. */
  function drawHunt() {
    const now = world.time, m = world.units.find((u) => u.champion === "marten" && !u.dead);
    for (const l of looks.values()) {
      const { unit } = l, on = !!m && !unit.dead && unit.kind === "champion" && (m.team === 0 || unit === me) && (isQuarry(world, m, unit) || hunting(world, m)?.prey === unit.id);
      if (on && !l.prey) { l.prey = buildMark(); scene.add(l.prey.root); }
      if (!l.prey) continue;
      l.prey.root.visible = on;
      if (!on) continue;
      const p = l.rig.root.position; l.prey.root.position.set(p.x, p.y + l.rig.height * 0.55, p.z); l.prey.root.quaternion.copy(camera.quaternion); l.prey.spin.rotation.z = now * 0.8; l.prey.root.scale.setScalar(1 + Math.sin(now * 5) * 0.05);
    }
    const dim = document.getElementById("dim")!, hunt = m && hunting(world, m);
    dim.classList.toggle("prey", hunt?.prey === me.id); dim.classList.toggle("hunt", !!hunt && m === me);
  }
  // Tayra: the ground breaks where she ran, and her shell hangs around her
  let riding: { by: Unit; last: Vec } | null = null;
  function drawVoid() {
    const now = world.time;
    if (riding) {
      const { by, last } = riding, d = dist(by.pos, last);
      if (d > 1.5) { open(buildRift(d + 0.3, Math.atan2(by.pos.z - last.z, by.pos.x - last.x)), 1.5, last); effects.sparks(last, 0.3, "#b8a890", 10, 4, 0.6, 0.24); riding.last = { ...by.pos }; }
      if (!by.charge) riding = null;
    }
    for (const l of looks.values()) {
      const { unit, shell } = l;
      if (!shell) continue;
      const left = unit.carapace ? unit.carapace.until - now : 0, k = left > 0 && !unit.dead ? Math.min(1, (now - shell.from) * 5) : 0, p = l.rig.root.position;
      shell.root.visible = k > 0;
      if (k > 0) { shell.move(now, k, left); shell.root.position.set(p.x, 1.5, p.z); shell.root.scale.setScalar(2.55 * (unit.radius / 1.1)); }
    }
  }
  function drawCouture() {
    const now = world.time;
    for (let i = acts.length - 1; i >= 0; i--) {
      const a = acts[i];
      if (now > a.until) { scene.remove(a.root); acts.splice(i, 1); if (a === (venue as Act | null)) venue = null; continue; }
      if (a.follow) { const p = a.follow.rig.root.position; a.root.position.set(p.x, a.high ?? 0.12, p.z); }
      if (a.land && now - a.from >= a.at!) { a.land(); a.land = undefined; }
      if (a.faces) a.root.rotation.y = Math.atan2(camera.position.x - a.root.position.x, camera.position.z - a.root.position.z);
      a.move(now, now - a.from, a.until - now);
    }
    for (const l of looks.values()) {
      const { unit } = l, p = l.rig.root.position, k = unit.dead ? 0 : Math.min(1, (unit.gown.until - now) * 1.5);
      if (k > 0 && !l.guard) { l.guard = buildGuard(); scene.add(l.guard.root); }
      if (l.guard) { l.guard.root.visible = k > 0; l.guard.root.position.set(p.x, p.y, p.z); if (k > 0) l.guard.move(now, k); }
      // a coloured thread around whoever still wears one of her dresses
      const worn = [unit.sheer, unit.crimson, unit.drag];
      if (!l.threads && worn.some(Boolean)) { l.threads = [1, 2, 3].map((i) => new THREE.Mesh(SHAPES.thinRing, light(DRESS[i].glow, 0.9))); scene.add(...l.threads); }
      l.threads?.forEach((t, i) => { t.visible = !!worn[i] && !unit.dead; t.position.set(p.x, 0.5 + i * 0.45, p.z); t.rotation.set(Math.sin(now * 3 + i * 2) * 0.22, now * 3, Math.cos(now * 3 + i) * 0.22); t.scale.setScalar(unit.radius + 0.45); });
    }
  }

  // Laura: places where time stands still, and what surrounds the people in her fights
  const zeros: (ReturnType<typeof buildZero> & { from: number; until: number; after: number })[] = [];
  function drawMotion() {
    const now = world.time;
    motionTime.value = now;
    for (let i = zeros.length - 1; i >= 0; i--) {
      const z = zeros[i], k = Math.max(0, Math.min(1, (z.until + 0.3 - now) * 3));
      if (now > z.until + 0.3) { scene.remove(z.root); zeros.splice(i, 1); continue; }
      z.move(now, now - z.from, k, z.after);
    }
    for (const l of looks.values()) {
      const { unit } = l, p = l.rig.root.position;
      if (l.shackle) { l.shackle.visible = unit.rootUntil > now && !unit.dead; l.shackle.position.set(p.x, 0.05, p.z); l.shackle.scale.setScalar((unit.radius + 0.25) * (1 + Math.max(0, unit.rootUntil - now - 0.85) * 5)); }
      if (l.field) { const k = Math.max(0, Math.min(1, (now - l.field.from) * 5, (l.field.until - now) * 3)); l.field.root.visible = k > 0 && !unit.dead; l.field.root.position.set(p.x, 0.12, p.z); if (l.field.root.visible) l.field.move(now, k); }
      if (l.spring) { const t = (now - l.spring.from) / (l.spring.until - l.spring.from); l.spring.root.visible = t < 1 && !unit.dead; l.spring.root.position.set(p.x, 0.1, p.z); if (l.spring.root.visible) l.spring.move(now, t); }
      // thrown up, turning over, and down again
      if (unit.airUntil > now && !unit.dead) { const t = 1 - (unit.airUntil - now), h = Math.sin(Math.min(1, t) * Math.PI); p.y = h * 2.5; l.rig.root.rotation.z = Math.sin(t * Math.PI) * 0.7; } else if (l.rig.root.rotation.z) l.rig.root.rotation.z = 0;
      if (unit.motion.calmUntil > now || unit.motion.ap) {
        l.aura ??= (() => { const a = [new THREE.Mesh(SHAPES.thinRing, light("#8fe6ff", 0.8)), new THREE.Mesh(SHAPES.thinRing, light("#b07bff", 0.8))]; scene.add(...a); return a; })();
        l.aura.forEach((o, i) => { o.visible = !unit.dead && (i ? unit.motion.calmUntil > now : unit.motion.ap > 0); o.position.set(p.x, 0.35 + i * 0.35 + Math.sin(now * 3 + i) * 0.08, p.z); o.rotation.set(Math.sin(now * 2 + i * 2) * 0.18, now * (i ? -2 : 5), Math.cos(now * 2 + i) * 0.18); o.scale.setScalar(1.25 - i * 0.12); });
      } else if (l.aura) for (const o of l.aura) o.visible = false;
    }
  }

  // Mimi's dream: clouds, stars and a moon that follow her, and six animals
  function dreamFor(l: Look, radius: number, seconds: number) {
    if (l.dream) scene.remove(l.dream);
    const g: Look["dream"] & {} = new THREE.Group(), floor = new THREE.Mesh(SHAPES.disc, light("#8a6ae0", 0.2)), edge = new THREE.Mesh(SHAPES.thinRing, light("#ffd0f4", 0.8));
    floor.scale.setScalar(radius); edge.scale.setScalar(radius);
    const moon = new THREE.Mesh(SHAPES.crescent, mat("#ffeeb8", { glow: 1.5 })), shine = halo("#ffe8a8", 4.6, 0.5); moon.rotation.set(Math.PI / 2, 0, 0.6); moon.scale.set(0.95, 1, 0.95);
    const high = new THREE.Group().add(moon, shine); high.position.set(-2.4, 5.4, -2.6);
    g.add(floor, edge, high);
    for (let i = 0; i < 22; i++) { const c = halo(["#c8b0ff", "#ffc0ec", "#a8d8ff"][i % 3], 3.4 + (i % 4) * 0.7, 0.3), a = i * 2.4, r = radius * (0.72 + (i % 3) * 0.13); c.position.set(Math.cos(a) * r, 0.5 + (i % 4) * 0.22, Math.sin(a) * r); g.add(c); }
    for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(SHAPES.star, mat("#ffe9a0", { glow: 1.8 })), a = i * 2.1, r = radius * (0.3 + (i % 5) * 0.16); s.position.set(Math.cos(a) * r, 2 + (i % 4) * 0.8, Math.sin(a) * r); s.scale.setScalar(0.13 + (i % 3) * 0.05); g.add(s); }
    g.from = world.time; g.until = world.time + seconds; g.radius = radius;
    scene.add(g);
    l.dream = g;
  }
  const kennel: Beast[][] = Array.from({ length: 6 }, () => []), awake = new Map<number, { beast: Beast; look: number }>();
  function drawDream(dt: number) {
    const now = world.time;
    dreamTime.value = now;
    for (const p of world.pets) {
      let a = awake.get(p.id);
      if (!a) { a = { beast: kennel[p.look].pop() ?? buildBeast(p.kind, undefined, undefined, p.look), look: p.look }; a.beast.root.position.set(p.pos.x, 0, p.pos.z); head(a.beast.root, p.facing); scene.add(a.beast.root); awake.set(p.id, a); }
      const { root } = a.beast, left = p.until - now, k = Math.min(1, (5 - left) * 3 + 0.05, left * 3 + 0.05), bite = Math.max(0, 1 - (now - p.bitAt) * 3.2);
      root.position.x = ease(root.position.x, p.pos.x, 20, dt); root.position.z = ease(root.position.z, p.pos.z, 20, dt);
      root.position.y = Math.sin(Math.min(1, bite * 1.2) * Math.PI) * 0.55 + (p.running ? Math.abs(Math.sin(now * 9 + p.look)) * 0.18 : 0);
      const turn = Math.PI / 2 - p.facing - root.rotation.y; root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-14 * dt));
      root.scale.setScalar(1.02 * k);
      a.beast.fade(Math.min(1, k * 1.1));
      a.beast.move(now + p.look * 0.31, { run: p.running ? 1 : 0.15, bite });
    }
    for (const [id, a] of awake) if (!world.pets.some((p) => p.id === id)) { effects.sparks({ x: a.beast.root.position.x, z: a.beast.root.position.z }, 0.7, RAINBOW[a.look], 16, 3, 0.8, 0.26); scene.remove(a.beast.root); kennel[a.look].push(a.beast); awake.delete(id); }
    for (const l of looks.values()) {
      const p = l.rig.root.position, { unit } = l, ruffed = unit.ruffUntil > now && !unit.dead;
      if (ruffed && !l.ruff) {
        l.ruff = new THREE.Group();
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 26), rainbowSkin(0.22)); l.ruff.add(bubble);
        for (let k = 0; k < 3; k++) l.ruff.add(rainbow(Array.from({ length: 16 }, (_, i) => { const a = (i / 15) * 5 + k * 2.1, h = Math.sin(i * 0.42 + k * 2) * 0.55; return new THREE.Vector3(Math.cos(a) * 1.12, h, Math.sin(a) * 1.12); }), 0.13));
        for (const c of RAINBOW) l.ruff.add(printSprite(c, 0.34));
        scene.add(l.ruff);
      }
      if (l.ruff) {
        l.ruff.visible = ruffed;
        const k = Math.min(1, (unit.ruffUntil - now) * 5);
        l.ruff.position.set(p.x, l.rig.height * 0.5, p.z); l.ruff.scale.setScalar(l.rig.height * 0.64 * (0.8 + 0.2 * k)); l.ruff.rotation.y = now * 3.2;
        l.ruff.children.slice(4).forEach((o, i) => { const a = i * 1.05 - now * 1.4; o.position.set(Math.cos(a) * 1.2, Math.sin(now * 2 + i * 1.7) * 0.6, Math.sin(a) * 1.2); });
      }
      if (l.dream) {
        const d = l.dream, k = Math.max(0, Math.min(1, (now - d.from!) * 2.5, (d.until! - now) * 2)) * (unit.dead ? 0 : 1);
        d.visible = k > 0; d.position.set(p.x, 0.12, p.z);
        d.children.forEach((o, i) => {
          if (i < 2) ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i ? 0.8 : 0.2) * k;
          else if (o instanceof THREE.Sprite) { o.material.opacity = 0.3 * k; o.position.y = 0.6 + Math.sin(now * 0.9 + i) * 0.22; }
          else if (i > 2) { o.rotation.y = now * 1.5 + i; o.position.y += Math.sin(now * 2 + i) * 0.003; o.scale.setScalar((0.13 + (i % 3) * 0.05) * k * (0.8 + Math.sin(now * 5 + i * 2) * 0.3) + 0.001); }
          else o.scale.setScalar(k + 0.001);
        });
      }
    }
  }

  function drawLife() {
    const now = world.time;
    sync(blooms, world.flowers, () => { const g = new THREE.Group(), f = lily(), edge = new THREE.Mesh(SHAPES.thinRing, light("#ffe6a0", 0.8)); edge.scale.setScalar(1.1); g.add(f, edge, Object.assign(halo("#ffe6a0", 2.4, 0.4))); g.userData.born = now; return g; }, (f, g) => {
      g.position.set(f.pos.x, 0.14 + Math.sin(now * 2.4) * 0.05, f.pos.z);
      g.scale.setScalar(Math.min(1, (now - (g.userData.born as number)) * 3.5, (f.until - now) * 2.5) * 1.05 + 0.01);
      g.rotation.y = now * 0.6;
    });
    for (let i = gardens.length - 1; i >= 0; i--) {
      const g = gardens[i], age = now - g.from, k = Math.max(0, Math.min(1, age * 2.2, (g.until + 0.45 - now) * 2.4));
      if (now > g.until + 0.45) { scene.remove(g.root); gardens.splice(i, 1); continue; }
      g.dome.material.uniforms.uPower.value = k * 0.55;
      g.dome.scale.set(g.radius * (0.6 + 0.4 * k), g.radius * 0.62 * k + 0.01, g.radius * (0.6 + 0.4 * k));
      (g.root.children as THREE.Mesh[]).slice(0, 2).forEach((m, j) => { (m.material as THREE.MeshBasicMaterial).opacity = (j ? 0.9 : 0.2) * k; });
      const last = Math.max(0, 1 - Math.abs(now - g.until) * 3);
      g.lilies.forEach((f, j) => { const open = Math.min(1, Math.max(0, age * 2.6 - j * 0.09)); f.scale.setScalar((0.55 + (j % 4) * 0.13 + last * 0.6) * open * k + 0.01); });
      g.flies.forEach((b, j) => { const a = now * 0.7 + j * 1.6, r = g.radius * (0.35 + 0.12 * j); b.root.position.set(Math.cos(a) * r, 1.2 + Math.sin(now * 1.1 + j) * 0.5, Math.sin(a) * r); b.root.rotation.y = -a; b.flap(now); });
      g.drift.forEach((m, j) => { const t = (now * 0.22 + j * 0.37) % 1, a = j * 2.4 + now * 0.4, r = g.radius * Math.sqrt(((j * 0.618) % 1)) * 0.9; m.position.set(Math.cos(a) * r, t * 3.1, Math.sin(a) * r); m.rotation.set(now + j, a, now * 0.7); m.scale.setScalar(0.24 * Math.sin(t * Math.PI) * k + 0.001); });
    }
    for (let i = trees.length - 1; i >= 0; i--) {
      const t = trees[i], age = now - t.from, k = Math.max(0, Math.min(1, (t.until + 0.7 - now) * 1.5));
      if (now > t.until + 0.7) { scene.remove(t.tree.root, t.floor); trees.splice(i, 1); continue; }
      const grown = 1 - (1 - Math.min(1, age / 0.8)) ** 3;
      t.tree.root.scale.set(0.92 * (0.4 + 0.6 * grown), 0.92 * grown + 0.01, 0.92 * (0.4 + 0.6 * grown));
      t.tree.root.rotation.y = Math.sin(now * 0.5) * 0.03;
      t.tree.fade(k * 0.85);
      t.floor.children.forEach((m, j) => { ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = [0.2, 0.9, 0.6][j] * k; });
    }
    for (const l of looks.values()) {
      const { unit } = l, p = l.rig.root.position;
      if (l.breath) { const left = (l.breath.until ?? 0) - now; l.breath.visible = left > 0 && !unit.dead; l.breath.position.set(p.x, 0.1, p.z); l.breath.rotation.y = now * 3.4; l.breath.children.forEach((m) => { ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.min(0.7, left); }); }
      // three fragments: the next deadly hit will do nothing
      const full = unit.fragments.count >= 3 && unit.fragments.ready <= now && !unit.dead;
      if (full && !l.crystals) { l.crystals = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(SHAPES.star, CRYSTAL), a = (i / 3) * Math.PI * 2; m.scale.set(0.09, 0.26, 0.09); m.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05); l.crystals.add(m); } scene.add(l.crystals); }
      if (l.crystals) { l.crystals.visible = full; l.crystals.position.set(p.x, l.rig.height * 0.62, p.z); l.crystals.rotation.y = -now * 1.3; }
      const lit = unit.foxfire !== null && !unit.dead;
      if (lit && !l.foxfire) { l.foxfire = new THREE.Group(); for (let i = 0; i < 3; i++) { const f = flame(i === 1 ? "#8fffe0" : "#2fc7ae", 0.7, 1.15), a = (i / 3) * Math.PI * 2; f.position.set(Math.cos(a), 0, Math.sin(a)); f.scale.multiplyScalar(1 + unit.radius * 0.3); l.foxfire.add(f); } scene.add(l.foxfire); }
      if (l.foxfire) { l.foxfire.visible = lit && canSee(world, me, unit); l.foxfire.position.set(p.x, 0.25, p.z); for (const [i, f] of l.foxfire.children.entries()) { const a = (i / 3) * Math.PI * 2 + 0.5; f.position.set(Math.cos(a) * unit.radius * 0.95, 0, Math.sin(a) * unit.radius * 0.95); } }
      if (l.soul?.visible) { l.soul.children[0].scale.setScalar(2.4 + Math.sin(now * 5) * 0.4); l.soul.children[2].scale.setScalar(0.9 + ((now * 0.8) % 1) * 0.8); if (!unit.dead) l.soul.visible = false; }
      if (unit.champion !== "wanderer") continue;
      const casting = unit.casting?.key === "r" ? unit.casting : null, r = champion("wanderer").abilities.r;
      if (casting && !l.calling) { l.calling = new THREE.Group().add(new THREE.Mesh(SHAPES.thinRing, light("#d8f58a", 0.8)), new THREE.Mesh(SHAPES.disc, light("#8fd45a", 0.22)), new THREE.Mesh(SHAPES.rays, light("#d8f58a", 0.14))); scene.add(l.calling); }
      if (l.calling) l.calling.visible = casting !== null;
      if (casting && l.calling) { const to = clampTo(unit.pos, casting.aim, r.range), done = 1 - (casting.at - now) / r.castTime, big = (r.aim as { radius: number }).radius; l.calling.position.set(to.x, 0.13, to.z); l.calling.children[0].scale.setScalar(big); l.calling.children[1].scale.setScalar(big * done + 0.01); l.calling.children[2].scale.setScalar(big * done * 0.8 + 0.01); l.calling.children[2].rotation.y = now * 0.5; }
    }
  }

  function drawBeasts(dt: number) {
    const now = world.time;
    // the ones that run at somebody
    for (const s of world.projectiles) {
      if (s.look !== "beast" && s.look !== "werewolf") continue;
      let b = out.get(s.id);
      if (!b) { const kind = s.look === "werewolf" ? "werewolf" : (["wolf", "fox", "wolf", "bird"] as const)[s.id % 4]; b = { beast: call(kind), kind, born: now }; out.set(s.id, b); }
      const { beast, kind } = b, age = now - b.born, prey = s.target === null ? null : world.units.find((u) => u.id === s.target), near = prey ? dist(s.pos, prey.pos) : 9;
      beast.root.position.set(s.pos.x, kind === "bird" ? 1.6 : 0, s.pos.z);
      head(beast.root, Math.atan2(s.vel.z, s.vel.x));
      beast.root.scale.setScalar((kind === "werewolf" ? 1.55 : kind === "bird" ? 1.9 : 1.35) * Math.min(1, 0.5 + age * 4));
      beast.fade(Math.min(1, age * 6));
      beast.move(now, { run: 1, bite: near < 3 ? 1 : 0, flap: 1 });
    }
    for (const [id, b] of out) if (!world.projectiles.some((s) => s.id === id)) { effects.sparks({ x: b.beast.root.position.x, z: b.beast.root.position.z }, 0.9, EDGE, 12, 3.5, 0.5, 0.26); b.beast.fade(0); scene.remove(b.beast.root); resting[b.kind].push(b.beast); out.delete(id); }

    for (let i = swarms.length - 1; i >= 0; i--) {
      const w = swarms[i], age = now - w.from, left = w.until - now, solid = Math.max(0, Math.min(1, age * 3, left * 2.5));
      if (left <= 0) { scene.remove(w.bats, w.floor); w.bats.dispose(); swarms.splice(i, 1); continue; }
      for (let k = 0; k < w.bats.count; k++) {
        const speed = 1.5 + (k % 5) * 0.32, a = now * speed * (k % 2 ? 1 : -1) + k * 2.4, r = w.radius * (0.2 + 0.78 * Math.sqrt(((k * 0.618) % 1))) * (0.8 + 0.2 * Math.sin(now * 1.7 + k)), y = 0.5 + ((k * 0.37) % 1) * 2.6 + Math.sin(now * 2.3 + k * 1.7) * 0.35;
        p4.set(w.pos.x + Math.cos(a) * r, y + (1 - Math.min(1, age * 2)) * 4, w.pos.z + Math.sin(a) * r);
        e4.set(0, (k % 2 ? 0 : Math.PI) - a, 0.35 * (k % 2 ? 1 : -1));
        w.bats.setMatrixAt(k, m4.compose(p4, q4.setFromEuler(e4), s4.setScalar(1.15 + (k % 4) * 0.22)));
      }
      w.bats.instanceMatrix.needsUpdate = true;
      (w.bats.material as THREE.ShaderMaterial).uniforms.uSolid.value = solid;
      w.floor.scale.setScalar(w.radius * Math.min(1, age * 4));
      w.floor.children.forEach((m, k) => { ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = [0.42, 0.8, 0.5][k] * solid; });
    }

    for (const l of looks.values()) {
      const { unit } = l;
      if (unit.champion !== "jessie") continue;
      const p = l.rig.root.position, calling = unit.casting?.key === "r" ? 1 - (unit.casting.at - now) / champion("jessie").abilities.r.castTime : -1;
      // wolf, fox and bird: they circle her guard, and run into her when she turns
      if ((unit.guard || calling >= 0) && !l.pack) l.pack = [call("wolf"), call("fox"), call("bird")];
      l.pack?.forEach((b, i) => {
        const on = calling >= 0 || unit.guard !== null, a = now * 2.6 + (i / 3) * Math.PI * 2, r = calling >= 0 ? 4.6 * (1 - calling) ** 1.3 + 0.2 : 2.15;
        const solid = ease((b.root.userData.solid as number) ?? 0, on ? 1 : 0, 10, dt);
        b.root.userData.solid = solid;
        b.fade(solid < 0.02 ? 0 : solid);
        if (solid < 0.02) return;
        b.root.position.set(p.x + Math.cos(a) * r, (i === 2 ? 1.9 : 0) + (calling >= 0 ? calling * 1.4 : 0), p.z + Math.sin(a) * r);
        head(b.root, calling >= 0 ? Math.atan2(-Math.sin(a), -Math.cos(a)) + 0.5 : a + Math.PI / 2);
        b.root.scale.setScalar((i === 2 ? 1.6 : i ? 1.0 : 1.15) * (calling >= 0 ? 1.25 - calling * 0.75 : 1));
        b.move(now + i, { run: 1, flap: 1 });
      });
      if (calling >= 0) dragonOf(l);
      const d = l.dragon;
      if (!d) continue;
      const age = now - d.from, on = unit.dragonUntil > now && !unit.dead, gone = on ? 0 : Math.min(1, ((d.root.userData.gone as number) ?? 1) + dt * 2.4);
      d.root.userData.gone = gone;
      d.fire.visible = on;
      d.fade(on ? Math.min(1, age * 3) * 0.95 : Math.max(0, 1 - gone));
      if (!on && gone >= 1) continue;
      const grow = 1 - (1 - Math.min(1, age / 0.7)) ** 3, turnTo = Math.PI / 2 - l.facing;
      d.root.position.set(p.x, 0.8 + grow * 2.8 + Math.sin(now * 1.4) * 0.15 + gone * 1.2, p.z);
      d.root.rotation.set(-l.moving * -0.06, turnTo, 0);
      d.root.scale.setScalar((0.25 + grow * 1.0) * (1 - gone * 0.6));
      d.move(now, { flap: 1, glide: l.moving * 0.3, bite: age < 1.1 ? 1 : 0.5 + 0.5 * Math.sin(now * 3), rear: Math.max(0, 1 - Math.abs(age - 0.55) * 1.7) });
      if (!on) continue;
      const lit = Math.min(1, Math.max(0, age - 0.3) * 3, (unit.dragonUntil - now) * 2 + 0.2);
      d.fire.position.set(p.x, 0.12, p.z);
      d.flames.forEach((f, i) => f.scale.set(1.5, (1.7 + Math.sin(i * 5 + now * 3) * 0.5) * lit + 0.01, 1));
      if (dist(p, d.last) > 1.1) { effects.ember(d.last, "#6a3dff", 1.7); effects.ember({ x: d.last.x + Math.sin(now * 40) * 1.6, z: d.last.z + Math.cos(now * 40) * 1.6 }, "#4a7dff", 1.2); d.last = { x: p.x, z: p.z }; }
      if (Math.floor(now / 0.75) !== Math.floor((now - dt) / 0.75)) sound.wingbeat();
    }
  }

  function draw(dt: number, blend: number) {
    const now = world.time;
    for (const unit of world.units) if (!looks.has(unit.id)) lookFor(unit);
    for (const [id, l] of looks) {
      const { unit, rig } = l, dead = l.diedAt === Infinity ? 0 : Math.min(1, (now - l.diedAt + (finished ? finished : 0)) / (unit.kind === "lantern" ? 0.4 : 1.6));
      if (unit.kind === "lantern" && dead >= 1) { drop(id); continue; }
      const p = rig.root.position;
      p.set(l.from.x + (l.to.x - l.from.x) * blend, 0, l.from.z + (l.to.z - l.from.z) * blend);
      if (unit.dash && unit.champion === "maren") p.y = Math.sin(Math.max(0, Math.min(1, (unit.dash.until - now) / 0.4)) * Math.PI) * 1.9;
      if (unit.champion === "marten") {
        // in the air, or up on a stone
        if (!unit.cling && !unit.dash) l.perch = 0;
        const h = l.hop, k = h ? (now - h.from) / Math.max(0.05, h.seconds) : 1;
        p.y = h && k < 1 ? h.up + (h.down - h.up) * k + Math.sin(k * Math.PI) * 1.5 : ease(l.high ?? 0, unit.cling ? 1.75 : 0, unit.cling ? 30 : 10, dt);
        l.high = p.y;
      }
      const turn = Math.atan2(Math.sin(unit.facing - l.facing), Math.cos(unit.facing - l.facing));
      l.facing += turn * (1 - Math.exp(-14 * dt));
      rig.root.rotation.y = unit.kind === "watchfire" ? 0 : -l.facing;
      l.moving = ease(l.moving, unit.moving ? 1 : 0, 12, dt);
      const swing = (now - l.swingAt) / (attackTime(world, unit) * 0.55), t = (now - l.castAt) / l.castFor;
      rig.update(dt, { time: now + id, moving: l.moving, swing: swing < 1 ? swing : -1, cast: l.castKey && t < 1 ? { key: l.castKey, t, mode: l.mode } : null, phase: unit.phase ? (unit.dualUntil > now ? "both" : unit.phase) : undefined, shield: unit.shield > 0, stunned: unit.stunUntil > now, dashing: unit.dash !== null && unit.champion === "maren", dead, hp: unit.hp / unit.maxHp, wild: unit.overdrive.until > now, dream: unit.dreamUntil > now, stalk: unit.champion === "marten" && (unit.hiddenUntil > now || unit.stalk > now), cling: unit.cling !== null, flurry: unit.awayUntil > now, charge: unit.charge !== null, horns: unit.horns > now, titan: unit.titan !== null && unit.titan.until > now });
      const dragon = unit.dragonUntil > now;
      const seen = canSee(world, me, unit), hidden = unit.hiddenUntil > now, lost = unit.team === 1 && !seen && !hidden && !unit.dead;
      rig.root.visible = (dead < 1 || unit.kind === "watchfire") && !dragon && !(lost && unit.kind === "champion");
      if (rig.fade) { l.solid = ease(l.solid ?? 1, !hidden ? 1 : unit.team === 0 ? 0.38 : seen ? 0.3 : 0.05, 12, dt); rig.fade(l.solid); }
      if (l.shadow) {
        l.shadow.root.visible = unit.shadow !== null;
        if (unit.shadow) {
          l.shadow.root.position.set(unit.shadow.pos.x, 0, unit.shadow.pos.z);
          l.shadow.root.rotation.y = -unit.shadow.facing;
          l.shadow.update(dt, { time: 4, moving: 0, swing: -1, cast: null, shield: false, stunned: false, dashing: false, dead: 0, hp: 1 });
        }
      }
      if (l.ring) { l.ring.position.set(p.x, 0.1, p.z); l.ring.visible = !unit.dead && (unit.team === 0 || seen); }
      if (l.stars) {
        const left = unit.blessings.find((b) => b.name === "star")?.left ?? 0;
        l.stars.visible = left > 0 && !unit.dead;
        l.stars.position.set(p.x, rig.height * 0.42, p.z);
        l.stars.rotation.set(0.16, now * 2.6, 0.12);
        const scale = unit.radius > 1 ? 1.5 : 1;
        l.stars.scale.setScalar(scale);
        l.stars.children.forEach((c, i) => { c.visible = i < left; c.children[0].rotation.y = now * 4; });
      }
      if (l.ring) {
        const happy = unit.blessings.some((b) => b.name === "happy"), cursed = unit.frenzy.until > now;
        (l.ring.material as THREE.MeshBasicMaterial).color.set(happy ? "#ffe08a" : cursed ? "#9a4dff" : TEAM_COLOR[unit.team]);
        l.ring.scale.setScalar((unit.radius + 0.5) * (happy || cursed ? 1.15 + Math.sin(now * 7) * 0.07 : 1));
      }
      if (l.bubble) { l.bubble.visible = unit.shield > 0; l.bubble.position.set(p.x, rig.height * 0.5, p.z); l.bubble.scale.setScalar(rig.height * 0.68); (l.bubble.material as THREE.ShaderMaterial).uniforms.t.value = now; }
    }
    sync(shots, world.projectiles, (s) => shotOf(s), (s, o) => {
      const owner = looks.get(s.owner), high = s.look === "bolt" ? 4 : s.look === "toll" ? 0.2 : owner?.unit.kind === "champion" ? 1.6 : 0.8;
      const target = s.target === null ? null : looks.get(s.target);
      const far = target && owner ? Math.min(1, dist(s.pos, target.unit.pos) / Math.max(1, dist(owner.unit.pos, target.unit.pos))) : 1;
      o.position.set(s.pos.x, target ? target.rig.height * 0.5 * (1 - far) + high * far : high, s.pos.z);
      o.rotation.y = -Math.atan2(s.vel.z, s.vel.x);
      const spins = o.getObjectByName("spins"); if (spins) spins.rotation.set(1.2, now * 13, 0, "YXZ"); // on its side, so everyone sees what it is
    });
    sync(rings, world.rings, () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(SHAPES.wall, light("#ffd890", 0.42)), new THREE.Mesh(SHAPES.ring, light("#ffe9bd", 0.7)), new THREE.Mesh(SHAPES.thinRing, light("#ffd890", 0.8)));
      return g;
    }, (r, g) => {
      g.position.set(r.center.x, 0.12, r.center.z);
      const [wall, band, thin] = g.children;
      wall.scale.set(r.radius, 1.5 + Math.sin(now * 30) * 0.15, r.radius);
      band.scale.setScalar(r.radius);
      thin.scale.setScalar(Math.max(0.05, r.radius + (r.back ? 0.9 : -0.9)));
    });
    sync(fires, world.patches, (f) => {
      const g = new THREE.Group();
      const pool = new THREE.Mesh(SHAPES.disc, light("#ff7a26", 0.3)); pool.scale.setScalar(f.radius); g.add(pool);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, r = f.radius * Math.sqrt((i + 0.5) / 12) * 0.92; const c = flame("#ff8a30", 0.9, 1.3); c.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.add(c); }
      return g;
    }, (f, g) => {
      g.position.set(f.pos.x, 0.1, f.pos.z);
      const fade = Math.min(1, (f.until - now) * 2);
      g.children.forEach((c, i) => { if (i) c.scale.set(0.95, (1.1 + Math.sin(i * 5) * 0.35) * fade + 0.01, 1); });
    });
  }
  /** The moor goes dark and the moon crosses the sun, in the corner of the sky the player can see. */
  function drawTotality(dt: number) {
    const now = world.time, on = totality !== null && now < totality.until;
    darkness = ease(darkness, on ? 1 : 0, on ? 2.6 : 2, dt);
    if (darkness < 0.004) darkness = 0;
    stage.darken(darkness);
    if (totality && !on && darkness === 0) totality = null;
    sun.visible = dial.visible = totality !== null && darkness > 0;
    if (!totality || !sun.visible) return;
    const t = Math.min(1, (now - totality.from) / (totality.until - totality.from)), slide = 1 - 2 * t, p = at(totality.by);
    sun.position.set(0, 0.6, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(17).add(camera.position);
    sun.scale.setScalar(4.9);
    sun.material.uniforms.uMoon.value.set(2.3 * Math.sign(slide) * Math.abs(slide) ** 2.4, 0.12 * slide);
    sun.material.uniforms.uPower.value = darkness * 0.8;
    dial.position.set(p.x, 0.13, p.z);
    half[0].scale.setScalar(3.4); half[1].scale.setScalar(3.4); half[2].scale.setScalar(2.5);
    dial.rotation.y = now * 0.35;
    half.forEach((m, i) => { m.material.opacity = (i ? 0.6 : 0.08) * darkness * (totality!.by.dead ? 0 : 1); });
  }

  function sync<T extends { id: number }, O extends THREE.Object3D>(have: Map<number, O>, want: T[], make: (t: T) => O, place: (t: T, o: O) => void) {
    for (const t of want) { let o = have.get(t.id); if (!o) { o = make(t); have.set(t.id, o); scene.add(o); } place(t, o); }
    for (const [id, o] of have) if (!want.some((t) => t.id === id)) { scene.remove(o); have.delete(id); }
  }

  const match = {
    paused: false,
    world, me, foe, friend,
    get aiming() { return aiming; },
    shop,
    frame(dt: number) {
      if (!match.paused) {
        spare += dt;
        let guard = 0;
        while (spare >= TICK && guard++ < 7) {
          spare -= TICK;
          for (const l of looks.values()) l.from = l.to;
          for (const think of brains) think(world);
          step(world, TICK);
          for (const l of looks.values()) l.to = { ...l.unit.pos };
          for (const e of world.events.splice(0)) show(e);
        }
        if (guard >= 7) spare = 0;
        if (held && world.time > nextHold && !aiming) { nextHold = world.time + 0.12; command(false); }
        if (finished) {
          finished += dt;
          if (finished > 2.6 && !match.over) {
            match.over = true;
            onOver(world.winner === 0, world, me);
          }
        }
      }
      const live = match.paused ? 0 : dt;
      draw(live, Math.min(1, spare / TICK));
      drawBeasts(live);
      drawLife();
      drawDream(live);
      drawMotion();
      drawCouture();
      drawHunt();
      drawVoid();
      if ((taught && world.time > 9) || world.time > 32) hud.hint("");

      const watch = finished ? fireOf(world, world.winner === 0 ? 1 : 0).pos : me.pos;
      focus.x = ease(focus.x, watch.x, finished ? 3 : 9, dt);
      focus.z = ease(focus.z, watch.z, finished ? 3 : 9, dt);
      const tall = Math.max(1, 1.15 / Math.max(0.5, innerWidth / innerHeight)), far = zoom * Math.min(1.5, tall);
      shake = Math.max(0, shake - dt * 1.8);
      const quake = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : shake * shake * 0.6;
      camera.position.set(focus.x + (Math.random() - 0.5) * quake, 19.5 * far + (Math.random() - 0.5) * quake, focus.z + 14.5 * far);
      camera.lookAt(focus.x, 0.6, focus.z - 0.4);
      camera.updateMatrixWorld();
      findCursor();
      drawAim();
      drawTotality(live);
      stage.moor.update(world.time, focus);
      effects.update(live);
      drawOverlay(live);
      document.getElementById("dim")!.classList.toggle("on", (me.dimUntil > world.time || hunting(world, me) !== null) && !me.dead);
      hud.update(aiming);
      if (!finished) shop.update();
    },
    over: false,
    end() {
      off.abort();
      shop.end();
      for (const id of [...looks.keys()]) drop(id);
      for (const b of out.values()) scene.remove(b.beast.root);
      for (const w of swarms) scene.remove(w.bats, w.floor);
      for (const g of gardens) scene.remove(g.root);
      for (const t of trees) scene.remove(t.tree.root, t.floor);
      for (const g of blooms.values()) scene.remove(g);
      for (const a of awake.values()) scene.remove(a.beast.root);
      for (const z of zeros) scene.remove(z.root);
      for (const a of acts) scene.remove(a.root);
      for (const group of [shots, rings, fires]) for (const o of group.values()) scene.remove(o);
      stage.aim.visible = false;
      stage.darken(0);
      scene.remove(sun, dial);
      document.getElementById("dim")!.classList.remove("on");
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, overlay.width, overlay.height);
      effects.clear();
    },
  };
  return match;
}
