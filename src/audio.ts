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

/** One note that slides, for animals and silly things. */
export function slide(from: number, to: number, volume: number, seconds: number, type: OscillatorType = "triangle", middle?: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), t = ctx.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (middle) o.frequency.exponentialRampToValueAtTime(middle, t + seconds * 0.4);
  o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  o.connect(envelope(volume, seconds, 0.015));
  o.start();
  o.stop(t + seconds + 0.05);
}

export const sound = {
  bellow: () => { slide(120, 62, 0.6, 1.5, "sawtooth", 210); slide(182, 88, 0.3, 1.3, "sawtooth", 330); noiseHit(170, 0.7, 1.2, "lowpass", 0.6); },
  gore: () => { noiseHit(200, 0.95, 0.3, "lowpass", 0.4); slide(900, 160, 0.2, 0.22, "sawtooth", 1400); bell(131, 0.3, 0.9); },
  chomp: () => { noiseHit(1500, 0.5, 0.05); setTimeout(() => { noiseHit(240, 0.9, 0.16, "lowpass", 0.6); noiseHit(2100, 0.35, 0.06); }, 70); slide(300, 70, 0.25, 0.3, "sine"); },
  shell: () => { [0, 60, 110].forEach((d) => setTimeout(() => noiseHit(420 + d * 3, 0.55, 0.12), d)); bell(98, 0.35, 1.6); },
  erupt: () => { noiseHit(150, 1, 0.8, "lowpass", 0.35); noiseHit(1300, 0.45, 0.4, "bandpass", 0.3); slide(260, 38, 0.45, 0.6, "sawtooth", 500); },
  hooves: () => { for (let i = 0; i < 7; i++) setTimeout(() => noiseHit(130 + (i % 2) * 40, 0.75, 0.09, "lowpass", 0.7), i * 78); noiseHit(420, 0.3, 0.6, "bandpass", 2.2); },
  crash: () => { noiseHit(120, 1, 0.55, "lowpass", 0.3); noiseHit(1900, 0.4, 0.3, "bandpass", 0.4); bell(82, 0.5, 1.4); },
  extinction: () => { [41, 55, 82].forEach((f, i) => setTimeout(() => bell(f, 0.7, 3), i * 120)); slide(46, 150, 0.45, 1.5, "sawtooth", 400); noiseHit(240, 0.8, 1.6, "bandpass", 3); setTimeout(() => { slide(130, 52, 0.7, 1.7, "sawtooth", 260); noiseHit(150, 0.9, 1.3, "lowpass", 0.5); }, 330); },
  growl: () => { slide(95, 58, 0.5, 0.9, "sawtooth", 260); noiseHit(260, 0.5, 0.8, "bandpass", 0.7); slide(130, 72, 0.25, 0.7, "sawtooth", 400); },
  rake: (second: boolean) => { noiseHit(second ? 2300 : 3000, 0.4, 0.14, "bandpass", 0.35); noiseHit(700, 0.35, 0.16, "bandpass", 0.5); if (second) slide(420, 160, 0.14, 0.14, "sawtooth"); },
  leap: () => { noiseHit(520, 0.35, 0.32, "bandpass", 2.6); },
  pounce: () => { noiseHit(240, 0.8, 0.25, "lowpass", 0.4); noiseHit(2600, 0.4, 0.16, "bandpass", 0.35); slide(210, 90, 0.35, 0.25, "sawtooth", 500); },
  nightstep: () => { noiseHit(340, 0.4, 0.9, "bandpass", 0.35); slide(190, 60, 0.18, 0.8, "sine"); },
  grab: () => { noiseHit(1700, 0.35, 0.07); noiseHit(420, 0.5, 0.14); setTimeout(() => noiseHit(2300, 0.12, 0.2, "bandpass", 0.6), 60); },
  hunt: () => { [73, 73, 98].forEach((f, i) => setTimeout(() => { bell(f, 0.5, 1.5); noiseHit(150, 0.8, 0.25, "lowpass", 0.5); }, i * 190)); setTimeout(() => { slide(300, 460, 0.16, 0.5, "triangle"); setTimeout(() => slide(460, 330, 0.16, 0.9, "triangle"), 460); }, 420); },
  heartbeat: () => { noiseHit(90, 0.7, 0.12, "lowpass", 0.6); setTimeout(() => noiseHit(80, 0.5, 0.14, "lowpass", 0.6), 150); },
  entrance: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => bell(f, 0.12, 1.6), i * 75)); noiseHit(5200, 0.1, 0.5, "bandpass", 2); },
  heel: () => { bell(2093, 0.12, 0.9); bell(3136, 0.06, 0.7); noiseHit(1700, 0.3, 0.4, "bandpass", 2.4); },
  powder: () => { noiseHit(2600, 0.22, 0.3, "bandpass", 0.5); [1175, 1568, 1976].forEach((f, i) => setTimeout(() => bell(f, 0.09, 1), 60 + i * 70)); },
  storm: () => { noiseHit(620, 0.7, 1.1, "bandpass", 3); noiseHit(1900, 0.3, 0.7, "bandpass", 0.4); slide(180, 520, 0.12, 0.5, "triangle"); },
  rhythm: () => { bell(1319, 0.08, 0.5); setTimeout(() => bell(1760, 0.1, 0.8), 90); },
  gown: () => { [392, 587, 784, 1175, 1568].forEach((f, i) => setTimeout(() => bell(f, 0.17, 2), i * 45)); noiseHit(900, 0.4, 0.8, "bandpass", 3); },
  curtain: () => { [262, 392, 523, 659, 784].forEach((f, i) => setTimeout(() => bell(f, 0.17, 2.4), i * 95)); noiseHit(500, 0.45, 1.1, "bandpass", 2.5); },
  dress: (i: number) => { const f = [523, 587, 659, 784, 988][i]; bell(f, 0.2, 1.5); bell(f * 2, 0.09, 1.1); noiseHit(1300, 0.32, 0.3, "bandpass", 0.4); },
  applause: () => { noiseHit(200, 0.95, 0.9, "lowpass", 0.4); [131, 262, 392, 523, 784, 1047].forEach((f) => bell(f, 0.2, 3.2)); for (let i = 0; i < 14; i++) setTimeout(() => noiseHit(1500 + Math.random() * 1500, 0.09, 0.06, "bandpass"), 160 + i * 55 + Math.random() * 40); },
  momentum: () => { slide(110, 440, 0.2, 0.7, "sine"); [523, 784, 1175].forEach((f, i) => setTimeout(() => bell(f, 0.09, 1.4), 120 + i * 110)); noiseHit(700, 0.2, 0.7, "bandpass", 3); },
  lance: () => { slide(1500, 320, 0.16, 0.22, "sawtooth"); noiseHit(3000, 0.35, 0.25, "bandpass", 0.25); bell(1319, 0.08, 0.6); },
  shatter: () => { noiseHit(4200, 0.4, 0.4, "bandpass", 0.35); [1760, 2217, 1480].forEach((f, i) => setTimeout(() => bell(f, 0.09, 0.7), i * 35)); },
  hasten: () => { slide(220, 880, 0.14, 0.45, "triangle"); noiseHit(900, 0.3, 0.6, "bandpass", 4); [659, 988, 1319].forEach((f, i) => setTimeout(() => bell(f, 0.08, 0.9), i * 60)); },
  zero: () => { slide(620, 48, 0.3, 1.1, "sine"); noiseHit(2600, 0.3, 0.9, "bandpass", 0.08); bell(392, 0.12, 2); },
  rooted: () => { noiseHit(300, 0.5, 0.18); bell(247, 0.14, 0.8); },
  wound: () => { slide(60, 240, 0.35, 1.5, "sawtooth"); noiseHit(240, 0.4, 1.5, "bandpass", 5); },
  release: () => { noiseHit(180, 1, 0.9, "lowpass", 0.4); slide(420, 40, 0.45, 0.7, "sine"); [98, 147, 294, 587].forEach((f) => bell(f, 0.24, 3)); },
  pop: () => { slide(520, 1250, 0.16, 0.09, "sine"); noiseHit(1800, 0.12, 0.06, "bandpass", 0.6); },
  cannon: () => { noiseHit(420, 0.8, 0.35, "lowpass", 0.3); slide(190, 60, 0.4, 0.3, "sine"); setTimeout(() => slide(640, 520, 0.12, 0.35, "sawtooth", 920), 60); },
  boop: () => { slide(300, 720, 0.25, 0.14, "sine"); noiseHit(600, 0.4, 0.15); },
  oops: () => { bell(988, 0.14, 0.5); setTimeout(() => bell(740, 0.14, 0.7), 80); },
  ruff: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => bell(f, 0.1, 0.9), i * 45)); setTimeout(sound.yap, 90); },
  yap: () => { slide(620, 300, 0.22, 0.09, "sawtooth", 760); noiseHit(1100, 0.2, 0.08, "bandpass", 0.5); },
  bark: () => { slide(340, 150, 0.4, 0.13, "sawtooth", 430); noiseHit(800, 0.4, 0.12, "bandpass", 0.5); setTimeout(() => { slide(380, 170, 0.36, 0.14, "sawtooth", 480); noiseHit(900, 0.35, 0.12, "bandpass", 0.5); }, 170); },
  overdrive: () => { for (let i = 0; i < 6; i++) setTimeout(() => slide(260 + i * 90, 420 + i * 120, 0.1, 0.08, "square"), i * 45); noiseHit(2400, 0.2, 0.4, "bandpass", 1.8); },
  lullaby: () => { [659, 523, 587, 392, 523, 659].forEach((f, i) => setTimeout(() => bell(f * 2, 0.1, 1.6), i * 170)); [131, 196, 262].forEach((f, i) => setTimeout(() => bell(f, 0.2, 3.5), i * 120)); setTimeout(() => slide(700, 560, 0.12, 0.4, "sawtooth", 1000), 420); },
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
