import { champion } from "../sim/champions";
import type { Unit, World } from "../sim/types";
import { heroesOf } from "../sim/world";
import { face } from "./theme";

export const portrait = (u: Unit, extra = "") => `<div class="hero-face${u.team ? " them" : ""}"><img src="${face(u.champion!)}" alt="">${extra}</div>`;

/** Everyone who was there, your side first. */
export const board = (world: World, me: Unit) => [...heroesOf(world, 0), ...heroesOf(world, 1)].map((u, i) => `<div class="line-up${u === me ? " you" : ""}" style="--i:${i}">${portrait(u)}
  <div>${champion(u.champion!).name}<small>${u === me ? "You" : u.team ? "Against you" : "With you"}, level ${u.level}</small></div>
  <div>${u.kills} / ${u.deaths} / ${u.assists}<small>kills, falls, helps</small></div><div class="wide-only">${u.lanterns}<small>lanterns</small></div><div>${Math.floor(u.earned)}<small>gold</small></div>
  <p>${u.items.map((s) => `<img src="art/items/${s.id}.webp" alt="">`).join("")}</p></div>`).join("");
