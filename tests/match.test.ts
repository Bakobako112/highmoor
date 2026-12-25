import { describe, expect, it } from "vitest";
import { playMatch } from "./play";

describe("computer against computer", () => {
  it("every match ends, and nothing piles up", () => {
    for (const seed of [1, 2, 3]) {
      const m = playMatch(["oru", "maren"], ["fierce", "fierce"], seed);
      expect(m.winner, `seed ${seed}`).not.toBeNull();
      expect(m.minutes).toBeLessThan(22);
      expect(m.units).toBeLessThan(60);
    }
  });

  it("fierce beats calm", () => {
    const wins = [1, 2, 3, 4].filter((seed) => playMatch(["maren", "oru"], ["calm", "fierce"], seed).winner === 1);
    expect(wins.length).toBeGreaterThanOrEqual(3);
  });

  it("the same seed plays the same match", () => {
    expect(playMatch(["oru", "oru"], ["calm", "fierce"], 7)).toEqual(playMatch(["oru", "oru"], ["calm", "fierce"], 7));
  });
});
