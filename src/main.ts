import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { setMuted, sound, startAudio } from "./audio";
import { createMatch, type Match } from "./match";
import type { Skill } from "./sim/ai";
import { champion, CHAMPIONS } from "./sim/champions";
import { KEYS, type Key } from "./sim/types";
import { G } from "./ui/glyphs";
import { icon } from "./ui/hud";
import { board } from "./ui/result";
import { card, themeOf, wear } from "./ui/theme";
import { loadBeasts, loadPets, loadSparrow } from "./view/models/beasts";
import { loadPerson } from "./view/models/people";
import { createStage, PEOPLE, RIGS, type Stage } from "./view/stage";
import type { Rig } from "./view/kit";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const start = $<HTMLButtonElement>("start"), splash = $<HTMLImageElement>("splash"), hero = document.querySelector<HTMLElement>(".hero")!;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), upright = matchMedia("(max-width: 900px) and (max-aspect-ratio: 5/4)"), narrow = () => upright.matches;
let stage: Stage | null = null, picked = CHAMPIONS[0].id, match: Match | null = null, last = performance.now(), clock = 0, drawn = 0, muted = false, shownAt = -9, asModel = false, spell: Key | "passive" = "passive";

// signs on the round buttons
for (const b of document.querySelectorAll("[data-mute]")) b.innerHTML = G.sound;
$("pause").innerHTML = G.pause;
$("shop-close").innerHTML = G.close;

// champion screen: your art, or the real model standing on the moor
const models = new Map<string, Rig>(), ready = new Set(CHAMPIONS.map((c) => c.id).filter((id) => !PEOPLE.includes(id)));
// a match needs four: you and any three others
const parts = new Map<string, number>(), asked = new Set<string>();
function refreshStart() {
  const loaded = PEOPLE.map((id) => (ready.has(id) ? 1 : parts.get(id) ?? 0)).sort((a, b) => b - a), others = loaded.slice(0, 3).reduce((sum, x) => sum + x, 0) / 3;
  const done = stage ? Math.min(others, ready.has(picked) ? 1 : 0.5 + (parts.get(picked) ?? 0) / 2) : 0;
  start.disabled = !stage || !ready.has(picked) || ready.size < 4;
  start.style.setProperty("--part", String(start.disabled ? done : 0));
  start.lastElementChild!.textContent = start.disabled ? `Loading ${Math.round(done * 100)}%` : "Play";
}

/** Puts the face two thirds to the right on a wide screen, and in the top half of a phone. */
function placeArt() {
  if (!splash.naturalWidth) return;
  const [fx, fy] = themeOf(picked).face, ratio = splash.naturalWidth / splash.naturalHeight, w = innerWidth, h = innerHeight, small = narrow();
  const at = small ? w / 2 : w * 0.67, wide = small ? Math.max(0.74 * h * ratio, (w - at) / (1 - fx), at / fx) : Math.max((w - at) / (1 - fx), h * ratio * (ratio < 1 ? 1.3 : 1.04)), high = wide / ratio;
  const left = at - fx * wide, top = Math.min(0, Math.max((small ? 0.2 : 0.27) * h - fy * high, small ? -high : h - high));
  Object.assign(splash.style, { width: `${wide}px`, height: `${high}px`, left: `${left}px`, top: `${top}px` });
  splash.style.setProperty("--fade", left > 0 ? "26%" : "0%");
}
addEventListener("resize", placeArt);
splash.addEventListener("load", () => {
  placeArt();
  if (!calm.matches) splash.animate([{ opacity: 0, transform: "scale(1.06)" }, { opacity: 1, transform: "none" }], { duration: 650, easing: "cubic-bezier(.16,1,.3,1)" });
});

function showArt(art: boolean) {
  const c = champion(picked);
  asModel = !art;
  if (!c.splash) art = false;
  splash.hidden = !art;
  $("select").classList.toggle("model", !art);
  $("look").hidden = !c.splash;
  for (const b of $("look").querySelectorAll<HTMLButtonElement>("button")) { b.setAttribute("aria-pressed", String((b.dataset.as === "art") === art)); if (b.dataset.as === "model") b.disabled = !ready.has(picked); }
}
$("look").addEventListener("click", (e) => { const as = (e.target as HTMLElement).closest("button")?.dataset.as; if (as) showArt(as === "art"); });

function describe(key: Key | "passive") {
  spell = key;
  const c = champion(picked), a = key === "passive" ? null : c.abilities[key], box = $("spell");
  for (const b of $("keys").children) b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.k === key));
  box.innerHTML = `<h3>${a?.name ?? c.passive.name}</h3><p>${a?.text(1) ?? c.passive.text}</p><div class="cost">${a ? `<span>${G.clock}${Math.round(a.cooldown(1) * 10) / 10} seconds</span>${a.mana ? `<span>${G.mana}${a.mana(1)} mana</span>` : ""}` : "<span>Always on</span>"}</div>`;
  box.classList.remove("enter"); void box.offsetWidth; box.classList.add("enter");
}
$("keys").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b) describe(b.dataset.k as Key); });
$("keys").addEventListener("pointerover", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b && e.pointerType === "mouse" && b.dataset.k !== spell) describe(b.dataset.k as Key); });
function tab(name: string) {
  for (const b of $("tabs").children) b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.tab === name));
  $("kit").hidden = name !== "kit";
  $("lore").hidden = name !== "lore";
}
$("tabs").addEventListener("click", (e) => { const name = (e.target as HTMLElement).closest("button")?.dataset.tab; if (name) tab(name); });

function show(id: string) {
  const fresh = id !== picked || !$("keys").childElementCount;
  picked = id;
  shownAt = clock;
  wear(id);
  refreshStart();
  const c = champion(id);
  if (fresh) {
    $("role").textContent = `${c.role}, ${c.kind}`;
    $("name").textContent = c.name;
    $("name").style.setProperty("--len", String(Math.max(4, c.name.length)));
    $("title").textContent = c.title;
    $("lore").replaceChildren(...c.lore.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
    $("keys").innerHTML = (["passive", ...KEYS] as const).map((k, i) => `<button data-k="${k}" style="--i:${i}" aria-label="${k === "passive" ? "Passive" : k.toUpperCase()}: ${k === "passive" ? c.passive.name : c.abilities[k].name}">${icon(`${id}-${k}`)}${k === "passive" ? "" : `<kbd>${k.toUpperCase()}</kbd>`}</button>`).join("");
    describe("passive");
    hero.classList.remove("enter"); void hero.offsetWidth; hero.classList.add("enter");
    for (const b of $("picks").querySelectorAll("button")) { const on = b.dataset.id === id; b.setAttribute("aria-pressed", String(on)); if (on && narrow()) b.scrollIntoView({ inline: "center", block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); }
    if (c.splash) { splash.src = c.splash; splash.alt = `${c.name}, ${c.title}`; }
  }
  showArt(!asModel);
  if (!stage) return;
  if (!ready.has(id)) { for (const rig of models.values()) stage.scene.remove(rig.root); return; }
  if (!models.has(id)) { const rig = RIGS[id](); rig.root.position.set(0, 0, -1.5); rig.root.rotation.y = -Math.PI / 2 - 0.12; models.set(id, rig); }
  for (const [key, rig] of models) if (key === id) stage.scene.add(rig.root); else stage.scene.remove(rig.root);
}
const VOICES: Record<string, () => void> = { oru: sound.toll, maren: sound.fire, zella: sound.eclipse, jessie: sound.howl, wanderer: sound.miracle, mimi: sound.ruff, laura: sound.momentum, tiffany: sound.entrance, marten: sound.growl, tayra: sound.bellow, alina: sound.wish };
$("picks").innerHTML = CHAMPIONS.map((c) => `<button data-id="${c.id}"><img src="${card(c.id)}" alt=""><span>${c.name}</span></button>`).join("");
$("picks").addEventListener("click", (e) => { const id = (e.target as HTMLElement).closest("button")?.dataset.id; if (id) { startAudio(); show(id); void bring(id); VOICES[id]?.(); } });
show(picked);

function toSelect() {
  match?.end();
  match = null;
  $("end").hidden = $("hud").hidden = true;
  $("select").hidden = false;
  stage!.studio.visible = true;
  stage!.effects.clear();
  show(picked);
}

function play() {
  if (!stage) return;
  startAudio();
  match?.end();
  stage.camera.clearViewOffset();
  for (const rig of models.values()) stage.scene.remove(rig.root);
  $("select").hidden = $("end").hidden = true;
  $("hud").hidden = false;
  stage.studio.visible = false;
  const skill = (document.querySelector("#skill :checked") as HTMLInputElement).value as Skill;
  // everyone on the moor is somebody else
  const [friend, ...foes] = CHAMPIONS.map((c) => c.id).filter((id) => id !== picked && ready.has(id)).map((id) => ({ id, at: Math.random() })).sort((x, y) => x.at - y.at).map((x) => x.id);
  match = createMatch(stage, [picked, friend], foes.slice(0, 2), skill, (won, world, me) => {
    const end = $("end"), art = champion(picked).splash ?? card(picked);
    end.style.setProperty("--pic", `url("${new URL(art, document.baseURI)}")`);
    end.style.setProperty("--px", `${themeOf(picked).face[0] * 100}%`);
    end.hidden = false;
    $("hud").hidden = true;
    end.classList.toggle("lost", !won);
    $("end-title").textContent = won ? "Victory" : "Defeat";
    $("end-text").textContent = won ? "Their fire is out. The moor is yours tonight." : "Your fire is out. Relight it and try again.";
    $("board").innerHTML = board(world, me);
    $("again").focus();
  });
  if (location.hash === "#debug" || location.hash === "#high") Object.assign(window, { match });
}
start.addEventListener("click", play);
$("again").addEventListener("click", play);
$("change").addEventListener("click", toSelect);

const menu = $<HTMLDialogElement>("menu");
const pause = () => { if (match && !menu.open && $("end").hidden) { match.paused = true; menu.showModal(); } };
menu.addEventListener("close", () => { if (match) match.paused = false; });
menu.addEventListener("click", (e) => { if (e.target === menu && e.clientX > menu.getBoundingClientRect().right) menu.close(); });
$("pause").addEventListener("click", pause);
$("resume").addEventListener("click", () => menu.close());
$("leave").addEventListener("click", () => { menu.close(); toSelect(); });
function toggleSound() { muted = !muted; setMuted(muted); for (const b of document.querySelectorAll("[data-mute]")) { b.innerHTML = muted ? G.mute : G.sound; b.setAttribute("aria-label", muted ? "Sound is off" : "Sound is on"); } }
for (const b of document.querySelectorAll<HTMLElement>("[data-mute]")) b.addEventListener("click", () => { toggleSound(); b.blur(); });
addEventListener("keydown", (e) => {
  if (e.code === "KeyM") toggleSound();
  if (e.code === "Escape" && match?.shop.open) { e.preventDefault(); match.shop.toggle(false); }
  else if (e.code === "Escape" && match && !menu.open && !match.aiming) { e.preventDefault(); pause(); }
  // arrows walk through the champions
  if (!match && (e.code === "ArrowRight" || e.code === "ArrowLeft") && !(e.target instanceof HTMLInputElement)) { const all = CHAMPIONS.map((c) => c.id); show(all[(all.indexOf(picked) + (e.code === "ArrowRight" ? 1 : all.length - 1)) % all.length]); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

// where the camera stands on the champion screen: wide screens, then phones
const VIEWS: Record<string, { far: number; high: number; look: number }[]> = {
  tayra: [{ far: 8.2, high: 1.7, look: 1.42 }, { far: 13, high: 1.6, look: 0.2 }],
  marten: [{ far: 6.4, high: 1.5, look: 1.32 }, { far: 9.8, high: 1.4, look: 0.42 }],
  tiffany: [{ far: 6.0, high: 1.75, look: 1.5 }, { far: 9.2, high: 1.6, look: 0.55 }],
  laura: [{ far: 5.7, high: 1.75, look: 1.62 }, { far: 8.8, high: 1.6, look: 0.6 }],
  mimi: [{ far: 5.0, high: 1.5, look: 1.2 }, { far: 7.8, high: 1.4, look: 0.42 }],
  wanderer: [{ far: 4.0, high: 1.25, look: 0.94 }, { far: 6.2, high: 1.2, look: 0.32 }],
  jessie: [{ far: 6.0, high: 1.7, look: 1.45 }, { far: 9.2, high: 1.6, look: 0.55 }],
  zella: [{ far: 5.8, high: 1.75, look: 1.55 }, { far: 9.4, high: 1.6, look: 0.5 }],
  alina: [{ far: 5.8, high: 1.8, look: 1.66 }, { far: 8.4, high: 1.6, look: 0.7 }],
  maren: [{ far: 4.6, high: 2.0, look: 1.86 }, { far: 5.3, high: 2.05, look: 1.32 }],
  oru: [{ far: 8.4, high: 1.65, look: 1.7 }, { far: 10.5, high: 1.65, look: 0.5 }],
};

function frame(now: number) {
  requestAnimationFrame(frame);
  if (!stage) return;
  const dt = Math.min(0.1, (now - last) / 1000), { camera } = stage;
  last = now;
  clock += dt;
  if (match) match.frame(dt);
  else {
    const small = narrow(), rig = models.get(picked), t = clock - shownAt;
    const cast = picked === "oru" && t > 0.5 && t < 2 ? { key: "q", t: (t - 0.5) / 1.5 } : null;
    rig?.update(dt, { time: clock, moving: 0, swing: -1, cast, shield: false, stunned: false, dashing: false, dead: 0, hp: 1, portrait: true });
    const { far, high, look } = VIEWS[picked][small ? 1 : 0], turn = Math.sin(clock * 0.14) * 0.22;
    camera.position.set(Math.sin(turn) * far, high, -1.5 + Math.cos(turn) * far);
    camera.lookAt(0, look, -1.5);
    // the words are on the left, so they stand on the right
    if (small) camera.clearViewOffset(); else camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight);
    stage.moor.update(clock, stage.scene.position, true);
    stage.effects.update(dt);
    // nobody sees the moor behind the art, now and then is enough to keep it warm
    if (!asModel && champion(picked).splash && now - drawn < 500) return;
    drawn = now;
  }
  stage.render(dt);
}

stage = await createStage($<HTMLCanvasElement>("view"));
show(picked);
requestAnimationFrame(frame);

// your art is up already, the people walk in while you read. whoever you look at comes first, the others one by one, the
// lightest first, so Play opens after the fourth and not after everybody
const QUEUE = ["tayra", "maren", "marten", "zella", "alina", "laura", "wanderer", "mimi", "tiffany", "jessie"];
async function bring(id: string) {
  if (ready.has(id) || asked.has(id)) return;
  asked.add(id);
  try {
    await Promise.all([loadPerson(id, (part) => { parts.set(id, part); refreshStart(); }), id === "jessie" ? loadBeasts(() => {}) : id === "wanderer" ? loadSparrow() : id === "mimi" ? loadPets() : null]);
    ready.add(id);
  } catch { parts.delete(id); } // the connection dropped, it gets another try below
  asked.delete(id);
  refreshStart();
  if (ready.has(id) && picked === id && !match) show(id);
}
await bring(picked);
for (let round = 0; round < 5 && PEOPLE.some((id) => !ready.has(id)); round++) {
  if (round) await new Promise((done) => setTimeout(done, 3000));
  for (const id of [...new Set([...QUEUE, ...PEOPLE])]) if (PEOPLE.includes(id)) await bring(id);
}
