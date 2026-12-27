// every champion paints the whole screen in their own colours
type Theme = { hot: string; two: string; deep: string; face: [number, number] };
export const THEMES: Record<string, Theme> = {
  tayra: { hot: "#c86bff", two: "#ff8af0", deep: "#170b2b", face: [0.63, 0.53] },
  marten: { hot: "#ffb938", two: "#7fdcff", deep: "#0b1a30", face: [0.424, 0.215] },
  tiffany: { hot: "#f0a8ff", two: "#f5cf78", deep: "#2a1150", face: [0.515, 0.13] },
  laura: { hot: "#7fdcff", two: "#c08bff", deep: "#1b2145", face: [0.492, 0.188] },
  mimi: { hot: "#ff86c8", two: "#8fd8ff", deep: "#2b1650", face: [0.685, 0.23] },
  wanderer: { hot: "#b4ec5e", two: "#ffe08a", deep: "#0f2f22", face: [0.605, 0.19] },
  jessie: { hot: "#b39bff", two: "#7ad0ff", deep: "#19123f", face: [0.51, 0.3] },
  zella: { hot: "#ffa552", two: "#a98cff", deep: "#241338", face: [0.5, 0.18] },
  alina: { hot: "#a3b4ff", two: "#ffdc8f", deep: "#131a4d", face: [0.54, 0.155] },
  maren: { hot: "#ff8a4c", two: "#ffd27a", deep: "#3a1712", face: [0.5, 0.3] },
  oru: { hot: "#f5c268", two: "#cfd6e6", deep: "#2d2433", face: [0.5, 0.2] },
};
export const themeOf = (id: string) => THEMES[id] ?? THEMES.oru;
export function wear(id: string) {
  const { hot, two, deep } = themeOf(id), { style } = document.documentElement;
  style.setProperty("--hot", hot); style.setProperty("--two", two); style.setProperty("--deep", deep);
}
export const face = (id: string) => `art/${id}/face.webp`;
export const card = (id: string) => `art/${id}/card.webp`;
