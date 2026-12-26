import { champion } from "../sim/champions";
import { BUILDS, CROWN, has, type Item, ITEMS, item, type Kind, MIRROR, SLOTS, STONE } from "../sim/items";
import { buy, buyNext, canShop, costFor, nextFor, sell, whyNot, worth } from "../sim/shop";
import type { Growth, Unit, World } from "../sim/types";
import { heroesOf } from "../sim/world";
import { G } from "./glyphs";
import { portrait } from "./result";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SHELVES: [Kind, string][] = [["spells", "Spells"], ["attacks", "Attacks"], ["toughness", "Toughness"], ["friends", "Friends"], ["boots", "Boots"], ["parts", "Parts"]];
export const picture = (id: string) => `<img src="art/items/${id}.webp" alt="" draggable="false">`;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const LABELS: Record<keyof Growth, (v: number) => string> = {
  ap: (v) => `+${v} ability power`, damage: (v) => `+${v} attack damage`, attackSpeed: (v) => `+${pct(v)} attack speed`, maxHp: (v) => `+${v} health`, armor: (v) => `+${v} armor`,
  magicResist: (v) => `+${v} magic resist`, quick: (v) => `Spells come back ${pct(v)} faster`, maxMana: (v) => `+${v} mana`, manaRegen: (v) => `+${v} mana every 2 seconds`,
  hpRegen: (v) => `+${v} health every 2 seconds`, speed: (v) => `+${pct(v / 6.1)} walking speed`,
};
export const statsOf = (i: Item) => (Object.entries(i.stats) as [keyof Growth, number][]).map(([k, v]) => LABELS[k](v));

// stays on for the next match too
let buysForMe = false;

export function createShop(world: World, me: Unit, say: (text: string, seconds?: number) => void) {
  const panel = $("shop"), detail = $("detail"), bag = $("items"), opener = $("shop-open"), tip = $("tip"), auto = $<HTMLInputElement>("auto"), { name } = champion(me.champion!);
  const plan = BUILDS[me.champion!];
  let open = false, picked = plan[0], slot = -1, seen = "", told = "";
  auto.checked = buysForMe;

  const tile = (i: Item) => `<button class="tile" data-id="${i.id}" aria-label="${i.name}">${picture(i.id)}<span></span></button>`;
  $("track").innerHTML = plan.map((id) => tile(item(id))).join(G.arrow);
  opener.innerHTML = `${G.coin}<span id="purse" aria-label="Gold">0</span><kbd>P</kbd>`;
  $("shop-gold").parentElement!.innerHTML = `${G.coin}<b id="shop-gold">0</b>`;
  $("shelves").innerHTML = SHELVES.map(([kind, title]) => `<section><h3>${title}</h3><div>${ITEMS.filter((i) => i.kind === kind).map(tile).join("")}</div></section>`).join("");
  $("fits").textContent = `Made for ${name}`;
  bag.innerHTML = Array.from({ length: SLOTS }, (_, i) => `<button data-slot="${i}" aria-label="Empty slot"></button>`).join("");
  const tiles = [...panel.querySelectorAll<HTMLElement>(".tile")], slots = [...bag.children] as HTMLElement[], others = [...heroesOf(world, 0), ...heroesOf(world, 1)].filter((u) => u !== me);
  $("others").innerHTML = others.map((u) => `<div>${portrait(u)}<p></p></div>`).join("");
  const bags = [...$("others").querySelectorAll("p")];

  function show(id: string, from = -1) { picked = id; slot = from; describe(); }
  function toggle(on = !open) {
    open = on;
    panel.hidden = !open;
    opener.setAttribute("aria-expanded", String(open));
    tip.hidden = true;
    if (!open) return;
    const next = nextFor(me);
    if (slot < 0 && next) picked = next;
    describe();
    refresh();
    panel.focus({ preventScroll: true });
  }

  function describe() {
    const i = item(picked), { missing } = costFor(me, picked), left = [...missing];
    const part = (id: string) => { const at = left.indexOf(id), have = at < 0; if (!have) left.splice(at, 1); return `<button class="small${have ? " have" : ""}" data-id="${id}" aria-label="${item(id).name}${have ? ", you have it" : ""}">${picture(id)}<span>${have ? "yours" : item(id).price}</span></button>`; };
    const into = ITEMS.filter((x) => x.from?.includes(picked)), idle = !me.usesMana && (i.stats.maxMana || i.stats.manaRegen);
    detail.innerHTML = `<div class="head">${picture(i.id)}<div><h3>${i.name}</h3><p class="price">${i.price} gold</p></div></div>
      <ul>${statsOf(i).map((s) => `<li>${s}</li>`).join("")}</ul>${i.effect ? `<p>${i.effect}</p>` : ""}${idle ? `<p class="soft">${name} needs no mana, so that part does nothing.</p>` : ""}
      ${i.from ? `<h4>Made from</h4><div class="line">${i.from.map(part).join("")}</div>` : ""}${into.length ? `<h4>Turns into</h4><div class="line">${into.map((x) => `<button class="small" data-id="${x.id}" aria-label="${x.name}">${picture(x.id)}</button>`).join("")}</div>` : ""}
      <div class="deal"><button id="buy" class="main"><i></i><span></span></button><button id="sell"></button><p id="why" role="status"></p></div>`;
    deal();
  }
  // only the texts that follow your gold
  function deal() {
    const why = whyNot(world, me, picked), { cost } = costFor(me, picked), own = slot >= 0 && me.items[slot]?.id === picked ? slot : me.items.findIndex((s) => s.id === picked), buyIt = $<HTMLButtonElement>("buy"), sellIt = $<HTMLButtonElement>("sell");
    const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
    set(buyIt.lastElementChild as HTMLElement, `Buy for ${cost}`);
    buyIt.disabled = why !== null;
    buyIt.hidden = why === "You already have it";
    set($("why"), why ?? "");
    sellIt.hidden = own < 0;
    if (own >= 0) { set(sellIt, `Sell for ${worth(me.items[own])}`); sellIt.disabled = !canShop(world, me); }
  }

  function purchase(id: string) {
    if (!buy(world, me, id)) return;
    slot = -1;
    const next = nextFor(me);
    if (id === picked && next) picked = next;
    describe();
  }

  panel.onclick = (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b?.id === "shop-close") return toggle(false);
    if (b?.id === "buy") return purchase(picked);
    if (b?.id === "sell") { const own = slot >= 0 && me.items[slot]?.id === picked ? slot : me.items.findIndex((s) => s.id === picked); sell(world, me, own); slot = -1; return describe(); }
    if (b?.dataset.id) show(b.dataset.id);
  };
  panel.ondblclick = (e) => { const id = (e.target as HTMLElement).closest<HTMLElement>(".tile")?.dataset.id; if (id) purchase(id); };
  // right-click buys at once
  panel.oncontextmenu = (e) => { e.preventDefault(); const id = (e.target as HTMLElement).closest<HTMLElement>("[data-id]")?.dataset.id; if (id) { show(id); purchase(id); } };
  opener.onclick = () => { toggle(); opener.blur(); };
  auto.onchange = () => { buysForMe = auto.checked; };
  bag.onclick = (e) => { const b = (e.target as HTMLElement).closest("button"), i = Number(b?.dataset.slot), s = me.items[i]; b?.blur(); if (!b) return; if (!open) toggle(true); if (s) show(s.id, i); };
  bag.onpointerover = (e) => {
    const s = me.items[Number((e.target as HTMLElement).closest("button")?.dataset.slot)];
    if (!s || open || e.pointerType !== "mouse") return;
    const i = item(s.id);
    tip.innerHTML = `<h3>${i.name}</h3><p>${statsOf(i).join(", ")}.${i.effect ? ` ${i.effect}` : ""}</p>`;
    tip.hidden = false;
  };
  bag.onpointerout = () => { tip.hidden = true; };

  function refresh() {
    for (const t of tiles) {
      const id = t.dataset.id!, { cost } = costFor(me, id), own = item(id).kind !== "parts" && has(me, id), price = t.lastElementChild!, text = own ? "yours" : String(cost);
      if (price.textContent !== text) price.textContent = text;
      t.classList.toggle("own", own);
      t.classList.toggle("dear", !own && me.gold < cost);
      t.classList.toggle("on", id === picked);
    }
    others.forEach((u, i) => { const key = u.items.map((s) => s.id).join(); if (bags[i].dataset.key !== key) { bags[i].dataset.key = key; bags[i].innerHTML = u.items.map((s) => picture(s.id)).join("") || "Nothing yet"; } });
    deal();
  }

  return {
    get open() { return open; },
    toggle,
    update() {
      const here = canShop(world, me), next = nextFor(me);
      if (buysForMe && here) while (buyNext(world, me));
      const gold = String(Math.floor(me.gold)), wealth = $("purse");
      if (wealth.textContent !== gold || $("shop-gold").textContent !== gold) wealth.textContent = $("shop-gold").textContent = gold;
      const enough = next !== null && me.gold >= costFor(me, next).cost, some = next !== null && costFor(me, next).missing.some((p) => whyNot(world, me, p) === null);
      opener.classList.toggle("enough", enough);
      opener.classList.toggle("now", here && !open && (enough || some));
      if (enough && told !== next && !here && !buysForMe) { told = next!; say(`You can afford the ${item(next!).name}`, 2.4); }

      const key = me.items.map((s) => s.id).join();
      if (key !== seen) {
        seen = key;
        slots.forEach((b, i) => { const s = me.items[i]; b.innerHTML = s ? `${picture(s.id)}<span class="wait" hidden></span><i hidden></i>` : ""; b.setAttribute("aria-label", s ? item(s.id).name : "Empty slot"); });
        if (open) describe();
      }
      me.items.forEach((s, i) => {
        const wait = slots[i].querySelector<HTMLElement>(".wait")!, left = (me.itemReady[s.id] ?? 0) - world.time, count = slots[i].querySelector<HTMLElement>("i")!;
        wait.hidden = left <= 0;
        if (left > 0) { wait.style.setProperty("--done", `${100 - (left / (s.id === "mirror" ? MIRROR : STONE.wait)) * 100}%`); wait.textContent = String(Math.ceil(left)); }
        const n = s.id === "crown" ? me.crown * CROWN.ap : 0;
        count.hidden = n === 0;
        if (n) count.textContent = `+${n}`;
      });
      if (open) refresh();
    },
    end() { toggle(false); },
  };
}
