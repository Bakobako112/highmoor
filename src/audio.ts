// every sound is made here, no audio files
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function startAudio() {
  if (ctx) { void ctx.resume(); return; }
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.32;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}
export function setMuted(value: boolean) {
  muted = value;
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.32, ctx.currentTime, 0.05);
}

function envelope(volume: number, seconds: number, attack = 0.004) {
  const g = ctx!.createGain(), t = ctx!.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  g.connect(master!);
  return g;
}

export function bell(pitch: number, volume = 0.5, seconds = 2.6) {
  if (!ctx) return;
  // a real bell is a stack of slightly wrong notes
  for (const [ratio, level, length] of [[0.5, 0.5, 1], [1, 0.7, 0.8], [1.19, 0.4, 0.6], [1.5, 0.25, 0.5], [2, 0.35, 0.45], [2.74, 0.18, 0.3], [4.07, 0.08, 0.18]]) {
    const o = ctx.createOscillator();
    o.frequency.value = pitch * ratio * (1 + (Math.random() - 0.5) * 0.004);
    o.connect(envelope(volume * level, seconds * length));
    o.start();
    o.stop(ctx.currentTime + seconds * length + 0.05);
  }
}

export function noiseHit(frequency: number, volume: number, seconds: number, type: BiquadFilterType = "lowpass", slide = 0.3) {
  if (!ctx) return;
  const size = Math.ceil(ctx.sampleRate * seconds), buffer = ctx.createBuffer(1, size, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  source.buffer = buffer;
  filter.type = type;
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(frequency, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * slide), ctx.currentTime + seconds);
  source.connect(filter).connect(envelope(volume, seconds));
  source.start();
}

export const sound = {
  hit: () => noiseHit(700, 0.35, 0.12),
  shot: () => noiseHit(2400, 0.12, 0.14, "bandpass", 0.4),
  stone: () => { noiseHit(260, 1, 0.5); noiseHit(1400, 0.25, 0.25); },
  fire: () => { noiseHit(900, 0.55, 0.45, "lowpass", 0.2); noiseHit(3200, 0.15, 0.3, "bandpass", 0.5); },
  whoosh: () => noiseHit(700, 0.3, 0.3, "bandpass", 3),
  coin: () => { bell(1760, 0.1, 0.5); setTimeout(() => bell(2349, 0.09, 0.6), 55); setTimeout(() => bell(2093, 0.06, 0.5), 120); },
  mirror: () => { bell(1319, 0.16, 1.2); bell(1976, 0.08, 0.9); noiseHit(5200, 0.12, 0.25, "bandpass", 0.6); },
  toll: () => bell(196, 0.5, 2),
  chime: () => bell(392, 0.28, 1.4),
  great: () => { bell(98, 0.9, 5); bell(147, 0.4, 4); },
  muffled: () => bell(130, 0.18, 0.5),
  level: () => { bell(523, 0.22, 1); setTimeout(() => bell(784, 0.22, 1.4), 120); },
  twinkle: () => { bell(1568, 0.07, 0.7); setTimeout(() => bell(2093, 0.05, 0.6), 60); },
  starfall: () => { noiseHit(3400, 0.2, 0.5, "bandpass", 0.25); noiseHit(420, 0.5, 0.35); bell(1175, 0.12, 0.9); },
  blessing: () => [784, 988, 1175].forEach((f, i) => setTimeout(() => bell(f, 0.12, 1.2), i * 70)),
  wish: () => { [392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => bell(f, 0.22, 2.6), i * 90)); noiseHit(500, 0.3, 1.2, "bandpass", 5); },
  sunbeam: () => { noiseHit(2600, 0.45, 0.35, "bandpass", 0.3); noiseHit(500, 0.5, 0.3); bell(880, 0.1, 0.6); },
  moonlight: () => { bell(330, 0.2, 1.3); bell(494, 0.12, 1.1); noiseHit(900, 0.18, 0.5, "bandpass", 2.2); },
  eclipse: () => { bell(110, 0.4, 1.6); bell(740, 0.16, 1.2); noiseHit(1800, 0.3, 0.3, "bandpass", 0.3); },
  shadow: () => { noiseHit(300, 0.5, 0.6, "lowpass", 0.4); bell(147, 0.2, 0.9); },
  totality: () => { [55, 82, 110, 165].forEach((f, i) => setTimeout(() => bell(f, 0.5, 6), i * 160)); noiseHit(160, 0.7, 2.4, "lowpass", 3); },
  howl: () => { [220, 294].forEach((f, i) => setTimeout(() => bell(f, 0.14, 1), i * 90)); noiseHit(620, 0.4, 0.5, "bandpass", 1.8); },
  bite: () => { noiseHit(1500, 0.5, 0.1); noiseHit(420, 0.5, 0.2); },
  slash: () => { noiseHit(2600, 0.35, 0.18, "bandpass", 0.35); noiseHit(500, 0.45, 0.35, "bandpass", 2.2); },
  bats: () => { for (let i = 0; i < 7; i++) setTimeout(() => noiseHit(2800 + Math.random() * 2200, 0.09, 0.09, "bandpass", 1.4), i * 55); noiseHit(420, 0.3, 0.8, "bandpass", 1.6); },
  roar: () => { noiseHit(190, 1, 1.5, "lowpass", 0.5); noiseHit(520, 0.6, 1.2, "bandpass", 0.45); bell(65, 0.5, 2.4); },
  wingbeat: () => noiseHit(170, 0.5, 0.35, "lowpass", 0.6),
  miracle: () => { [880, 1175, 1480].forEach((f, i) => setTimeout(() => bell(f, 0.1, 1.1), i * 55)); },
  mend: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => bell(f, 0.11, 1.4), i * 80)); },
  garden: () => { [392, 494, 587, 740].forEach((f, i) => setTimeout(() => bell(f, 0.12, 1.8), i * 90)); noiseHit(900, 0.2, 0.9, "bandpass", 2.4); },
  growing: () => { [131, 165, 196, 262, 330, 392].forEach((f, i) => setTimeout(() => bell(f, 0.16, 2.4), i * 300)); },
  tree: () => { [196, 262, 330, 392, 523].forEach((f, i) => setTimeout(() => bell(f, 0.24, 4), i * 100)); noiseHit(300, 0.5, 1.6, "lowpass", 3); },
  saved: () => { [784, 988, 1319, 1568].forEach((f, i) => setTimeout(() => bell(f, 0.2, 2), i * 60)); },
  risen: () => { [262, 392, 523, 784, 1047].forEach((f, i) => setTimeout(() => bell(f, 0.24, 3), i * 130)); },
  death: () => { bell(82, 0.6, 3); noiseHit(300, 0.6, 0.7); },
  win: () => [262, 330, 392, 523].forEach((f, i) => setTimeout(() => bell(f, 0.4, 3), i * 220)),
  lose: () => [196, 165, 131].forEach((f, i) => setTimeout(() => bell(f, 0.45, 3.5), i * 380)),
};
