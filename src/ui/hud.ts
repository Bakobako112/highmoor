import { abilityNow, bonusDamage, champion } from "../sim/champions";
import { canSee, R_LEVEL, xpFor } from "../sim/combat";
import { HALF_LENGTH, HALF_WIDTH, laneZ, STONES } from "../sim/map";
import { KEYS, type Key, type Unit, type World } from "../sim/types";
import { cooldownOf, costOf, fireOf, heroesOf, unlocked } from "../sim/world";
import { ICONS } from "./icons";

const $ = (id: string) => document.getElementById(id)!;
// svg from icons.ts, or an image if the value is a url
export function icon(id: string) {
  const value = ICONS[id] ?? "";
  return value.startsWith("<svg") ? value : `<img src="${value}" alt="">`;
}

export function createHud(world: World, me: Unit, onCast: (key: Key) => void) {
  const c = champion(me.champion!);
  $("slots").innerHTML = `<div class="slot passive" data-slot="passive"><button class="arch" data-k="passive" aria-label="Passive: ${c.passive.name}">${icon(`${c.id}-passive`)}</button>${c.id === "oru" ? `<div class="pips"><i></i><i></i><i></i></div>` : ""}</div>`
    + KEYS.map((k) => `<div class="slot" data-slot="${k}"><button class="arch" data-k="${k}" aria-label="${k.toUpperCase()}: ${c.abilities[k].name}">${icon(`${c.id}-${k}`)}<span class="wait" hidden></span></button><kbd>${k.toUpperCase()}</kbd></div>`).join("");
  const twoHalves = [...$("slots").querySelectorAll<HTMLElement>(".slot")].filter((el) => el.dataset.slot !== "r");
  const slots = Object.fromEntries(KEYS.map((k) => [k, $("slots").querySelector<HTMLElement>(`[data-slot=${k}]`)!])) as Record<Key, HTMLElement>;
  const pips = [...$("slots").querySelectorAll(".pips i")];

  const tip = $("tip");
  const showTip = (k: string) => {
    const a = k === "passive" ? null : { ...c.abilities[k as Key], name: abilityNow(world, me, k as Key).name };
    tip.innerHTML = `<h3>${a?.name ?? c.passive.name}</h3><p>${a?.text(me.level, me.ap, bonusDamage(me)) ?? c.passive.text}</p><small>${a ? `Ready every ${cooldownOf(me, k as Key).toFixed(1)} seconds${a.mana ? `, costs ${costOf(me, k as Key)} mana` : ""}${k === "r" && !unlocked(me, "r") ? `. Opens at level ${R_LEVEL}` : ""}` : "Always on"}</small>`;
    tip.hidden = false;
  };
  $("slots").onpointerover = (e) => { const b = (e.target as HTMLElement).closest("button"); if (b && e.pointerType === "mouse") showTip(b.dataset.k!); };
  $("slots").onpointerout = () => { tip.hidden = true; };
  $("slots").onclick = (e) => { const b = (e.target as HTMLElement).closest("button"); if (b && b.dataset.k !== "passive") onCast(b.dataset.k as Key); b?.blur(); };

  let quiet = 0, numbers = "";
  const map = $("map") as HTMLCanvasElement, m = map.getContext("2d")!;
  const at = (x: number, z: number): [number, number] => [110 + (x / HALF_LENGTH) * 100, 50 + (z / HALF_WIDTH) * 41];
  const [ourFire, theirFire] = [fireOf(world, 0), fireOf(world, 1)];
  const ours = heroesOf(world, 0), theirs = heroesOf(world, 1), kills = (side: Unit[]) => String(side.reduce((sum, u) => sum + u.kills, 0));
  $("mana").hidden = me.maxMana === 0;

  return {
    say(text: string, seconds = 2.4) { $("say").textContent = text; $("say").classList.add("on"); quiet = world.time + seconds; },
    hint(text: string) { $("hint").textContent = text; },
    update(aiming: Key | null) {
      if (world.time > quiet) $("say").classList.remove("on");
      $("clock").textContent = `${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, "0")}`;
      $("k0").textContent = kills(ours);
      $("k1").textContent = kills(theirs);
      ($("ours").firstElementChild as HTMLElement).style.width = `${(ourFire.hp / ourFire.maxHp) * 100}%`;
      ($("theirs").firstElementChild as HTMLElement).style.width = `${(theirFire.hp / theirFire.maxHp) * 100}%`;
      $("level").textContent = String(me.level);
      const [fill, shield, text] = [...$("hp").children] as HTMLElement[];
      fill.style.width = `${(me.hp / me.maxHp) * 100}%`;
      shield.style.left = `${Math.min(80, (me.hp / me.maxHp) * 100)}%`;
      shield.style.width = `${Math.min(20, (me.shield / me.maxHp) * 100)}%`;
      text.textContent = me.dead ? `Back in ${Math.ceil(me.respawnAt - world.time)}` : `${Math.ceil(me.hp)} of ${Math.round(me.maxHp)}`;
      if (me.maxMana) { const [blue, left] = [...$("mana").children] as HTMLElement[]; blue.style.width = `${(me.mana / me.maxMana) * 100}%`; left.textContent = `${Math.floor(me.mana)} of ${Math.round(me.maxMana)}`; }
      const now = [[me.damage, "attack"], [me.ap, "power"], [me.armor, "armor"], [me.magicResist, "resist"]].map(([v, label]) => `<span><b>${Math.round(v as number)}</b> ${label}</span>`).join("");
      if (now !== numbers) $("numbers").innerHTML = numbers = now;
      ($("xp").firstElementChild as HTMLElement).style.width = `${me.level >= 8 ? 100 : (me.xp / xpFor(me.level)) * 100}%`;
      if (me.phase) for (const el of twoHalves) el.dataset.half = me.dualUntil > world.time ? "both" : me.phase;
      const dragon = me.dragonUntil > world.time;
      $("hp").classList.toggle("dragon", dragon);
      slots.r.classList.toggle("again", dragon);
      for (const k of KEYS) {
        const again = !me.dead && (c.abilities[k].again?.ready(world, me) ?? false);
        if (k !== "r") slots[k].classList.toggle("again", again);
        const left = me.cooldowns[k] - world.time, wait = slots[k].querySelector<HTMLElement>(".wait")!;
        wait.hidden = left <= 0 || again;
        if (dragon && k === "r") { wait.style.setProperty("--done", `${((me.dragonUntil - world.time) / 12) * 100}%`); wait.textContent = String(Math.ceil(me.dragonUntil - world.time)); }
        else if (left > 0) { wait.style.setProperty("--done", `${100 - (left / cooldownOf(me, k)) * 100}%`); wait.textContent = left < 1 ? left.toFixed(1) : String(Math.ceil(left)); }
        slots[k].classList.toggle("locked", !unlocked(me, k) || me.dead || (dragon && k !== "r"));
        slots[k].classList.toggle("dry", me.mana < costOf(me, k));
        slots[k].classList.toggle("aim", aiming === k);
      }
      pips.forEach((p, i) => p.classList.toggle("on", me.hits > i));

      m.clearRect(0, 0, 220, 100);
      m.strokeStyle = "#b59f7d"; m.lineWidth = 5; m.globalAlpha = 0.5; m.beginPath();
      for (let x = -42; x <= 42; x += 3) { const [a, b] = at(x, laneZ(x)); if (x === -42) m.moveTo(a, b); else m.lineTo(a, b); }
      m.stroke();
      m.globalAlpha = 1;
      m.fillStyle = "#8a8296";
      for (const s of STONES) { m.beginPath(); m.arc(...at(s.x, s.z), 2.2, 0, 7); m.fill(); }
      for (const u of world.units) {
        if (u.dead || (u.team === 1 && !canSee(world, me, u))) continue;
        m.fillStyle = u.team === 0 ? "#62e6c8" : "#ff9447";
        m.beginPath();
        if (u.kind === "watchfire") { const [a, b] = at(u.pos.x, u.pos.z); m.moveTo(a, b - 7); m.lineTo(a + 6, b + 5); m.lineTo(a - 6, b + 5); }
        else m.arc(...at(u.pos.x, u.pos.z), u.kind === "champion" ? 5 : 2, 0, 7);
        m.fill();
        if (u.kind === "champion") { m.strokeStyle = "#f3eadb"; m.lineWidth = 1.6; m.stroke(); }
      }
    },
  };
}
