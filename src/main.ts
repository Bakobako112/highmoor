import "@fontsource/grenze/latin-600.css";
import "@fontsource/grenze/latin-700.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./style.css";
import { setMuted, sound, startAudio } from "./audio";
import { createMatch, type Match } from "./match";
import type { Skill } from "./sim/ai";
import { champion, CHAMPIONS } from "./sim/champions";
import { KEYS } from "./sim/types";
import { icon } from "./ui/hud";
import { loadBeasts, loadPets, loadSparrow } from "./view/models/beasts";
import { loadPerson } from "./view/models/people";
import { createStage, PEOPLE, RIGS } from "./view/stage";
import type { Rig } from "./view/kit";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const start = $<HTMLButtonElement>("start");
const stage = await createStage($<HTMLCanvasElement>("view"));
let picked = CHAMPIONS[0].id, match: Match | null = null, last = performance.now(), clock = 0, muted = false;

// champion screen: the real model, standing on the moor
const models = new Map<string, Rig>(), ready = new Set(CHAMPIONS.map((c) => c.id).filter((id) => !PEOPLE.includes(id)));
let shownAt = -9;
// a match needs four: you and any three others
const parts = new Map<string, number>();
function refreshStart() {
  const loaded = PEOPLE.map((id) => (ready.has(id) ? 1 : parts.get(id) ?? 0)).sort((a, b) => b - a), others = loaded.slice(0, 3).reduce((sum, x) => sum + x, 0) / 3;
  start.disabled = !ready.has(picked) || ready.size < 4;
  start.textContent = start.disabled ? `Loading ${Math.round(Math.min(others, ready.has(picked) ? 1 : 0.5 + (parts.get(picked) ?? 0) / 2) * 100)}%` : "Enter the moor";
}
// splash art if there is some, or the real model
function showArt(art: boolean) {
  const splash = $<HTMLImageElement>("splash");
  splash.hidden = !art;
  $("splash-back").hidden = !art || !splash.classList.contains("tall");
  $("look").hidden = !champion(picked).splash;
  $<HTMLButtonElement>("look").disabled = !ready.has(picked);
  $("look").textContent = !ready.has(picked) ? "Loading the 3D model" : art ? "See the 3D model" : "See the splash art";
}
$("splash").addEventListener("load", () => {
  const splash = $<HTMLImageElement>("splash");
  splash.classList.toggle("tall", splash.naturalHeight > splash.naturalWidth);
  $("splash-back").style.backgroundImage = `url("${splash.src}")`;
  $("splash-back").hidden = splash.hidden || !splash.classList.contains("tall");
});
$("look").addEventListener("click", () => showArt($("splash").hidden));
function show(id: string) {
  picked = id;
  shownAt = clock;
  refreshStart();
  const c = champion(id);
  $("role").textContent = `${c.kind === "human" ? "Human" : "Monster"}, ${c.role.toLowerCase()}`;
  $("name").textContent = c.name;
  $("name").classList.toggle("long", c.name.length > 9);
  $("title").textContent = c.title;
  $("lore").replaceChildren(...c.lore.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
  $("kit").innerHTML = [`<li><span class="arch">${icon(`${id}-passive`)}</span><div><h3><kbd>Passive</kbd>${c.passive.name}</h3><p>${c.passive.text}</p></div></li>`,
    ...KEYS.map((k) => `<li><span class="arch">${icon(`${id}-${k}`)}</span><div><h3><kbd>${k.toUpperCase()}</kbd>${c.abilities[k].name}</h3><p>${c.abilities[k].text(1)}</p></div></li>`)].join("");
  for (const b of $("picks").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.id === id));
  const splash = $<HTMLImageElement>("splash");
  splash.classList.toggle("shift", c.splashShift ?? false);
  splash.style.setProperty("--at", `${c.splashAt ?? 50}%`);
  if (c.splash) { splash.src = c.splash; splash.alt = `${c.name}, ${c.title}`; }
  showArt(!!c.splash);
  if (!ready.has(id)) { for (const rig of models.values()) stage.scene.remove(rig.root); return; }
  if (!models.has(id)) { const rig = RIGS[id](); rig.root.position.set(0, 0, -1.5); rig.root.rotation.y = -Math.PI / 2 - 0.12; models.set(id, rig); }
  for (const [key, rig] of models) if (key === id) stage.scene.add(rig.root); else stage.scene.remove(rig.root);
}
const FACES: Record<string, string> = { oru: "oru-r", maren: "maren-passive" };
$("picks").innerHTML = CHAMPIONS.map((c) => `<button data-id="${c.id}"><span class="arch">${icon(FACES[c.id] ?? c.id)}</span>${c.name}</button>`).join("");
$("picks").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b) { startAudio(); show(b.dataset.id!); if (b.dataset.id === "oru") sound.toll(); else if (b.dataset.id === "maren") sound.fire(); else if (b.dataset.id === "zella") sound.eclipse(); else if (b.dataset.id === "jessie") sound.howl(); else if (b.dataset.id === "wanderer") sound.miracle(); else if (b.dataset.id === "mimi") sound.ruff(); else sound.blessing(); } });

function toSelect() {
  match?.end();
  match = null;
  $("end").hidden = $("hud").hidden = true;
  $("select").hidden = false;
  stage.studio.visible = true;
  stage.effects.clear();
  show(picked);
}

function play() {
  startAudio();
  match?.end();
  for (const rig of models.values()) stage.scene.remove(rig.root);
  $("select").hidden = $("end").hidden = $("splash").hidden = $("splash-back").hidden = true;
  $("hud").hidden = false;
  stage.studio.visible = false;
  const skill = (document.querySelector("#skill :checked") as HTMLInputElement).value as Skill;
  // everyone on the moor is somebody else
  const [friend, ...foes] = CHAMPIONS.map((c) => c.id).filter((id) => id !== picked && ready.has(id)).map((id) => ({ id, at: Math.random() })).sort((x, y) => x.at - y.at).map((x) => x.id);
  match = createMatch(stage, [picked, friend], foes.slice(0, 2), skill, (won, stats) => {
    $("end").hidden = false;
    $("hud").hidden = true;
    $("end").classList.toggle("lost", !won);
    $("end-title").textContent = won ? "Their fire is out" : "Your fire is out";
    $("end-text").textContent = won ? "Your side won. The moor is yours tonight." : "Your side lost. Relight it and try again.";
    $("end-stats").innerHTML = stats.map(([label, value]) => `<div><b>${value}</b>${label}</div>`).join("");
    $("again").focus();
  });
  if (location.hash === "#debug" || location.hash === "#high") Object.assign(window, { match });
}
$("start").addEventListener("click", play);
$("again").addEventListener("click", play);
$("change").addEventListener("click", toSelect);

const menu = $<HTMLDialogElement>("menu");
const pause = () => { if (match && !menu.open && $("end").hidden) { match.paused = true; menu.showModal(); } };
menu.addEventListener("close", () => { if (match) match.paused = false; });
$("pause").addEventListener("click", pause);
$("resume").addEventListener("click", () => menu.close());
$("leave").addEventListener("click", () => { menu.close(); toSelect(); });
const toggleSound = () => { muted = !muted; setMuted(muted); $("mute").textContent = muted ? "Sound off" : "Sound on"; $("mute").setAttribute("aria-pressed", String(muted)); };
$("mute").addEventListener("click", toggleSound);
addEventListener("keydown", (e) => {
  if (e.code === "KeyM") toggleSound();
  if (e.code === "Escape" && match?.shop.open) { e.preventDefault(); match.shop.toggle(false); }
  else if (e.code === "Escape" && match && !menu.open && !match.aiming) { e.preventDefault(); pause(); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

// where the camera stands on the champion screen: wide screens, then phones
const VIEWS: Record<string, { far: number; high: number; look: number }[]> = {
  mimi: [{ far: 5.4, high: 1.5, look: 1.26 }, { far: 7.8, high: 1.4, look: 0.42 }],
  wanderer: [{ far: 4.3, high: 1.25, look: 1.0 }, { far: 6.2, high: 1.2, look: 0.32 }],
  jessie: [{ far: 6.3, high: 1.7, look: 1.52 }, { far: 9.2, high: 1.6, look: 0.55 }],
  zella: [{ far: 6.1, high: 1.75, look: 1.62 }, { far: 9.4, high: 1.6, look: 0.5 }],
  alina: [{ far: 6.1, high: 1.8, look: 1.74 }, { far: 8.4, high: 1.6, look: 0.7 }],
  maren: [{ far: 4.25, high: 2.05, look: 2.02 }, { far: 5.3, high: 2.05, look: 1.32 }],
  oru: [{ far: 8.65, high: 1.65, look: 1.77 }, { far: 10.5, high: 1.65, look: 0.5 }],
};

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  if (match) match.frame(dt);
  else {
    const narrow = innerWidth < 1080, rig = models.get(picked), t = clock - shownAt;
    const cast = picked === "oru" && t > 0.5 && t < 2 ? { key: "q", t: (t - 0.5) / 1.5 } : null;
    rig?.update(dt, { time: clock, moving: 0, swing: -1, cast, shield: false, stunned: false, dashing: false, dead: 0, hp: 1, portrait: true });
    const { far, high, look } = VIEWS[picked][narrow ? 1 : 0], turn = Math.sin(clock * 0.14) * 0.22;
    stage.camera.position.set(Math.sin(turn) * far, high, -1.5 + Math.cos(turn) * far);
    stage.camera.lookAt(0, look, -1.5);
    stage.moor.update(clock, stage.scene.position, true);
    stage.effects.update(dt);
  }
  stage.render(dt);
}

show(picked);
requestAnimationFrame(frame);

// the splash is up already, the people walk in while you read: whoever you look at first, then the rest
async function bring(id: string) {
  await Promise.all([loadPerson(id, (part) => { parts.set(id, part); refreshStart(); }), id === "jessie" ? loadBeasts(() => {}) : id === "wanderer" ? loadSparrow() : id === "mimi" ? loadPets() : null]);
  ready.add(id);
  refreshStart();
  if (picked === id && !match) { const art = !$("splash").hidden; show(id); showArt(art && !!champion(id).splash); }
}
await bring(picked);
await Promise.all(PEOPLE.filter((id) => !ready.has(id)).map(bring));
