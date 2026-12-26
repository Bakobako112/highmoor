// champion sheets are written in the usual arena numbers, these fit them to the moor
export const far = (units: number) => (units * 8) / 550;
// 8 levels here: Q, W and E have five ranks, R has three
export const rank = (level: number) => Math.round(((level - 1) * 4) / 7);
export const lastRank = (level: number) => (level >= 8 ? 2 : level >= 5 ? 1 : 0);
export const byLevel = (low: number, high: number, level: number) => low + ((high - low) * (level - 1)) / 7;
export const n = Math.round;
