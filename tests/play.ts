import { createAi, type Skill } from "../src/sim/ai";
import { createWorld, heroOf, step } from "../src/sim/world";

export function playMatch(champions: [string, string], skills: [Skill, Skill], seed: number, limit = 1500) {
  const world = createWorld(champions, seed);
  const brains = [createAi(0, skills[0]), createAi(1, skills[1])];
  while (world.winner === null && world.time < limit) {
    for (const think of brains) think(world);
    step(world, 1 / 30);
    world.events.length = 0;
  }
  const [a, b] = [heroOf(world, 0), heroOf(world, 1)];
  return { winner: world.winner, minutes: world.time / 60, kills: [a.kills, b.kills], levels: [a.level, b.level], lanterns: [a.lanterns, b.lanterns], units: world.units.length };
}
