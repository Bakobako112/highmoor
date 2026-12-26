import { createAi, type Skill } from "../src/sim/ai";
import { createWorld, heroesOf, type Side, step } from "../src/sim/world";

export function playMatch(champions: [Side, Side], skills: [Skill, Skill], seed: number, limit = 1500) {
  const world = createWorld(champions, seed);
  const brains = ([0, 1] as const).flatMap((team) => heroesOf(world, team).map((_, slot) => createAi(team, skills[team], slot)));
  while (world.winner === null && world.time < limit) {
    for (const think of brains) think(world);
    step(world, 1 / 30);
    world.events.length = 0;
  }
  const heroes = world.units.filter((u) => u.kind === "champion");
  return {
    winner: world.winner, minutes: world.time / 60, units: world.units.length,
    heroes: heroes.map((u) => ({ id: u.champion!, team: u.team, kills: u.kills, deaths: u.deaths, assists: u.assists, lanterns: u.lanterns, level: u.level, gold: Math.round(u.earned), ap: u.ap, items: u.items.map((s) => s.id) })),
  };
}
