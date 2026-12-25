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
import { createStage, RIGS } from "./view/stage";
import type { Rig } from "./view/kit";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const start = $<HTMLButtonElement>("start");
const stage = await createStage($<HTMLCanvasElement>("view"), (part) => { start.textContent = `Loading ${Math.round(part * 100)}%`; });
let picked = "oru", match: Match | null = null, last = performance.now(), clock = 0, muted = false;

// champion screen: the real model, standing on the moor
const models = new Map<string, Rig>();
let shownAt = -9;
function show(id: string) {
  picked = id;
  shownAt = clock;
  const c = champion(id);
  $("role").textContent = `${c.kind === "human" ? "Human" : "Monster"}, ${c.role.toLowerCase()}`;
  $("name").textContent = c.name;
  $("title").textContent = c.title;
  $("lore").replaceChildren(...c.lore.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
  $("kit").innerHTML = [`<li><span class="arch">${icon(`${id}-passive`)}</span><div><h3><kbd>Passive</kbd>${c.passive.name}</h3><p>${c.passive.text}</p></div></li>`,
    ...KEYS.map((k) => `<li><span class="arch">${icon(`${id}-${k}`)}</span><div><h3><kbd>${k.toUpperCase()}</kbd>${c.abilities[k].name}</h3><p>${c.abilities[k].text(1)}</p></div></li>`)].join("");
  for (const b of $("picks").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.id === id));
  const splash = $<HTMLImageElement>("splash");
  splash.hidden = !c.splash;
  if (c.splash) { splash.src = c.splash; splash.alt = `${c.name}, ${c.title}`; }
  if (!models.has(id)) { const rig = RIGS[id](); rig.root.position.set(0, 0, -1.5); rig.root.rotation.y = -Math.PI / 2 - 0.12; models.set(id, rig); }
  for (const [key, rig] of models) if (key === id) stage.scene.add(rig.root); else stage.scene.remove(rig.root);
}
$("picks").innerHTML = CHAMPIONS.map((c) => `<button data-id="${c.id}"><span class="arch">${icon(c.id === "oru" ? "oru-r" : "maren-passive")}</span>${c.name}</button>`).join("");
$("picks").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b) { startAudio(); show(b.dataset.id!); if (b.dataset.id === "oru") sound.toll(); else sound.fire(); } });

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
  $("select").hidden = $("end").hidden = $("splash").hidden = true;
  $("hud").hidden = false;
  stage.studio.visible = false;
  const skill = (document.querySelector("#skill :checked") as HTMLInputElement).value as Skill;
  const other = CHAMPIONS.filter((c) => c.id !== picked);
  match = createMatch(stage, picked, other[Math.floor(Math.random() * other.length)].id, skill, (won, stats) => {
    $("end").hidden = false;
    $("hud").hidden = true;
    $("end").classList.toggle("lost", !won);
    $("end-title").textContent = won ? "Their fire is out" : "Your fire is out";
    $("end-text").textContent = won ? "You won. The moor is yours tonight." : "You lost. Relight it and try again.";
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
  if (e.code === "Escape" && match && !menu.open && !match.aiming) { e.preventDefault(); pause(); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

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
    const tall = Math.max(0.98, (rig?.height ?? 3) / 3.7), turn = Math.sin(clock * 0.14) * 0.22;
    const far = (narrow ? (picked === "maren" ? 5.4 : 10.5) : picked === "maren" ? 4.3 : 8.6) * (0.35 + tall * 0.65);
    stage.camera.position.set(Math.sin(turn) * far, picked === "maren" ? 2.05 : 1.15 + tall * 0.5, -1.5 + Math.cos(turn) * far);
    stage.camera.lookAt(0, (narrow ? (picked === "maren" ? 1.35 : 0.5) : picked === "maren" ? 2.06 : 1.75) * tall, -1.5);
    stage.moor.update(clock, stage.scene.position, true);
    stage.effects.update(dt);
  }
  stage.render(dt);
}

show("oru");
start.disabled = false;
start.textContent = "Enter the moor";
requestAnimationFrame(frame);
