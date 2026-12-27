import { abilityNow, bonusDamage, champion } from "../sim/champions";
import { canSee, R_LEVEL, xpFor } from "../sim/combat";
import { HALF_LENGTH, HALF_WIDTH, HEATHER, laneZ, STONES } from "../sim/map";
import { KEYS, type Key, type Unit, type World } from "../sim/types";
import { cooldownOf, costOf, fireOf, heroesOf, unlocked } from "../sim/world";
import { G } from "./glyphs";
import { ICONS } from "./icons";
import { portrait } from "./result";
import { face } from "./theme";

const $ = (id: string) => document.getElementById(id)!;
export const icon = (id: string) => `<img src="${ICONS[id]}" alt="">`;
const text = (el: Element, value: string) => { if (el.textContent !== value) el.textContent = value; };
const TEAM = ["#35e2c4", "#ff5a4e"];

export function createHud(world: World, me: Unit, onCast: (key: Key) => void) {
  const c = champion(me.champion!);
  $("slots").innerHTML = `<div class="slot passive" data-slot="passive"><button data-k="passive" aria-label="Passive: ${c.passive.name}">${icon(`${c.id}-passive`)}</button>${c.id === "oru" || c.id === "tayra" ? `<div class="pips"><i></i><i></i><i></i></div>` : ""}</div>`
    + KEYS.map((k) => `<div class="slot" data-slot="${k}"><button data-k="${k}" aria-label="${k.toUpperCase()}: ${c.abilities[k].name}">${icon(`${c.id}-${k}`)}<span class="wait" hidden></span>${k === "r" ? `<span class="shut">${G.lock}</span>` : ""}</button>${k === "e" && c.id === "tiffany" ? `<div class="pips"><i></i><i></i><i></i></div>` : ""}<kbd>${k.toUpperCase()}</kbd></div>`).join("");
  const all = [...$("slots").querySelectorAll<HTMLElement>(".slot")], twoHalves = all.filter((el) => el.dataset.slot !== "r"), pips = [...$("slots").querySelectorAll(".pips i")];
  const slots = Object.fromEntries(KEYS.map((k) => [k, all.find((el) => el.dataset.slot === k)!])) as Record<Key, HTMLElement>, waiting: Partial<Record<Key, boolean>> = {};
  ($("face") as HTMLImageElement).src = face(c.id);
  $("feed").replaceChildren();
  $("hud").classList.remove("fallen");

  const tip = $("tip");
  const showTip = (k: string) => {
    const a = k === "passive" ? null : { ...c.abilities[k as Key], name: abilityNow(world, me, k as Key).name }, key = k as Key;
    tip.innerHTML = `<h3>${a?.name ?? c.passive.name}</h3><p>${a?.text(me.level, me.ap, bonusDamage(me)) ?? c.passive.text}</p><div class="cost">${a ? `<span>${G.clock}${cooldownOf(me, key).toFixed(1)} seconds</span>${a.mana ? `<span>${G.mana}${costOf(me, key)} mana</span>` : ""}${unlocked(me, key) ? "" : `<span>${G.lock}Opens at level ${R_LEVEL}</span>`}` : "<span>Always on</span>"}</div>`;
    tip.hidden = false;
  };
  $("slots").onpointerover = (e) => { const b = (e.target as HTMLElement).closest("button"); if (b && e.pointerType === "mouse") showTip(b.dataset.k!); };
  $("slots").onpointerout = () => { tip.hidden = true; };
  $("slots").onclick = (e) => { const b = (e.target as HTMLElement).closest("button"); if (b && b.dataset.k !== "passive") onCast(b.dataset.k as Key); b?.blur(); };

  // four faces beside the score
  const heroes = [...heroesOf(world, 0), ...heroesOf(world, 1)], faces = new Map<Unit, HTMLElement>();
  for (const team of [0, 1]) {
    const box = $(`team${team}`), side = heroes.filter((u) => u.team === team);
    box.innerHTML = side.map((u) => portrait(u, "<i></i><b></b>")).join("");
    side.forEach((u, i) => faces.set(u, box.children[i] as HTMLElement));
  }
  $("numbers").innerHTML = ([["attack", "Attack damage"], ["power", "Ability power"], ["armor", "Armor"], ["resist", "Magic resist"]] as const).map(([k, label]) => `<span title="${label}">${G[k]}<b></b></span>`).join("");
  const numbers = [...$("numbers").querySelectorAll("b")];

  // the map has their faces on it too
  const heads = new Map(heroes.map((u) => { const i = new Image(); i.src = face(u.champion!); return [u, i]; }));
  const map = $("map") as HTMLCanvasElement, m = map.getContext("2d")!, at = (x: number, z: number): [number, number] => [130 + (x / HALF_LENGTH) * 112, 59 + (z / HALF_WIDTH) * 45];
  const ground = new Path2D(), road = new Path2D();
  ground.moveTo(20, 2); ground.lineTo(250, 2); ground.quadraticCurveTo(259, 2, 257, 11); ground.lineTo(242, 107); ground.quadraticCurveTo(240, 116, 231, 116); ground.lineTo(10, 116); ground.quadraticCurveTo(1, 116, 3, 107); ground.lineTo(17, 11); ground.quadraticCurveTo(18, 2, 27, 2);
  for (let x = -42; x <= 42; x += 2) { const [a, b] = at(x, laneZ(x)); if (x === -42) road.moveTo(a, b); else road.lineTo(a, b); }
  const [ourFire, theirFire] = [fireOf(world, 0), fireOf(world, 1)], kills = (team: number) => String(heroes.reduce((sum, u) => sum + (u.team === team ? u.kills : 0), 0));
  $("mana").hidden = !me.usesMana;
  let quiet = 0;

  function drawMap() {
    m.setTransform(2, 0, 0, 2, 0, 0);
    m.clearRect(0, 0, 260, 118);
    m.fillStyle = "#0c0716d9"; m.fill(ground);
    m.lineCap = "round"; m.strokeStyle = "#ffffff26"; m.lineWidth = 9; m.stroke(road);
    m.fillStyle = "#ffffff38";
    m.fillStyle = "#b98ae066"; for (const h of HEATHER) { m.beginPath(); m.ellipse(...at(h.x, h.z), 6, 4.5, 0, 0, 7); m.fill(); }
    m.fillStyle = "#ffffff38";
    for (const s of STONES) { m.beginPath(); m.arc(...at(s.x, s.z), 2, 0, 7); m.fill(); }
    const seen = world.units.filter((u) => !u.dead && (u.team === 0 || canSee(world, me, u)));
    for (const u of seen) if (u.kind !== "champion") {
      const [x, y] = at(u.pos.x, u.pos.z);
      m.fillStyle = TEAM[u.team];
      m.beginPath();
      if (u.kind === "watchfire") { m.moveTo(x, y - 9); m.lineTo(x + 7, y); m.lineTo(x, y + 9); m.lineTo(x - 7, y); } else m.arc(x, y, 2.2, 0, 7);
      m.fill();
    }
    for (const u of [...seen.filter((x) => x.kind === "champion" && x !== me), ...(me.dead ? [] : [me])]) {
      const [x, y] = at(u.pos.x, u.pos.z), r = u === me ? 11 : 9.5, head = heads.get(u)!;
      m.fillStyle = u === me ? "#fff" : TEAM[u.team];
      m.beginPath(); m.arc(x, y, r + 2, 0, 7); m.fill();
      m.save(); m.beginPath(); m.arc(x, y, r, 0, 7); m.clip();
      if (head.complete && head.naturalWidth) m.drawImage(head, x - r, y - r * 1.05, r * 2, r * 2.25);
      m.restore();
    }
  }

  return {
    say(words: string, seconds = 2.4) { $("say").textContent = words; $("say").classList.add("on"); quiet = world.time + seconds; },
    hint(html: string) { if ($("hint").innerHTML !== html) $("hint").innerHTML = html; },
    /** One line in the corner: who put whom down. */
    fell(victim: Unit, by: Unit | null) {
      const li = document.createElement("li");
      li.className = victim === me || by === me ? "mine" : "";
      li.innerHTML = `${by ? portrait(by) : `<span class="fire" style="--c:${TEAM[1 - victim.team]}">${G.power}</span>`}${G.put}${portrait(victim)}`;
      $("feed").append(li);
      while ($("feed").childElementCount > 4) $("feed").firstElementChild!.remove();
      li.dataset.until = String(world.time + 6);
    },
    update(aiming: Key | null) {
      if (world.time > quiet) $("say").classList.remove("on");
      for (const li of [...$("feed").children] as HTMLElement[]) if (world.time > Number(li.dataset.until)) li.remove();
      text($("clock"), `${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, "0")}`);
      text($("k0"), kills(0));
      text($("k1"), kills(1));
      $("ours").style.width = `${(ourFire.hp / ourFire.maxHp) * 100}%`;
      $("theirs").style.width = `${(theirFire.hp / theirFire.maxHp) * 100}%`;
      for (const [u, el] of faces) {
        el.classList.toggle("gone", u.dead);
        (el.children[1] as HTMLElement).style.transform = `scaleX(${u.dead ? 0 : u.hp / u.maxHp})`;
        text(el.children[2], u.dead ? String(Math.max(0, Math.ceil(u.respawnAt - world.time))) : "");
      }
      $("hud").classList.toggle("fallen", me.dead);
      $("down").hidden = !me.dead;
      if (me.dead) text($("down").lastElementChild!, String(Math.max(0, Math.ceil(me.respawnAt - world.time))));

      text($("level"), String(me.level));
      const hp = $("hp"), [ghost, fill, shield, words] = [...hp.children] as HTMLElement[], whole = Math.max(me.maxHp, me.hp + me.shield), life = (me.hp / whole) * 100;
      fill.style.width = ghost.style.width = `${life}%`;
      shield.style.left = `${life}%`;
      shield.style.width = `${(me.shield / whole) * 100}%`;
      hp.style.setProperty("--tick", `${(200 / whole) * 100}%`);
      hp.classList.toggle("low", me.hp < me.maxHp * 0.25);
      text(words, `${Math.ceil(me.hp)} / ${Math.round(me.maxHp)}`);
      if (me.usesMana) { const [blue, left] = [...$("mana").children] as HTMLElement[]; blue.style.width = `${(me.mana / me.maxMana) * 100}%`; text(left, `${Math.floor(me.mana)} / ${Math.round(me.maxMana)}`); }
      [me.damage, me.ap, me.armor, me.magicResist].forEach((v, i) => text(numbers[i], String(Math.round(v))));
      ($("xp").firstElementChild as HTMLElement).style.width = `${me.level >= 8 ? 100 : (me.xp / xpFor(me.level)) * 100}%`;
      if (me.phase) for (const el of twoHalves) el.dataset.half = me.dualUntil > world.time ? "both" : me.phase;
      const dragon = me.dragonUntil > world.time;
      hp.classList.toggle("dragon", dragon);
      for (const k of KEYS) {
        const again = !me.dead && (c.abilities[k].again?.ready(world, me) ?? false), slot = slots[k];
        slot.classList.toggle("again", again || (k === "r" && dragon));
        const left = me.cooldowns[k] - world.time, wait = slot.querySelector<HTMLElement>(".wait")!;
        wait.hidden = left <= 0 || again;
        if (dragon && k === "r") { wait.style.setProperty("--done", `${((me.dragonUntil - world.time) / 12) * 100}%`); text(wait, String(Math.ceil(me.dragonUntil - world.time))); }
        else if (left > 0) { wait.style.setProperty("--done", `${100 - (left / cooldownOf(me, k)) * 100}%`); text(wait, left < 1 ? left.toFixed(1) : String(Math.ceil(left))); }
        // a white flash the moment it is back
        slot.classList.toggle("back", (waiting[k] && left <= 0) || (slot.classList.contains("back") && left <= 0));
        waiting[k] = left > 0;
        slot.classList.toggle("locked", !unlocked(me, k) || me.dead || (dragon && k !== "r"));
        if (k === "r") (slot.querySelector(".shut") as HTMLElement).hidden = unlocked(me, k);
        slot.classList.toggle("dry", me.mana < costOf(me, k));
        slot.classList.toggle("aim", aiming === k);
      }
      pips.forEach((p, i) => p.classList.toggle("on", (me.champion === "tiffany" ? me.rhythm : me.champion === "tayra" ? me.chew.count : me.hits) > i));
      drawMap();
    },
  };
}
