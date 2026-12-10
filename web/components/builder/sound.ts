/* Tiny synthesized sounds (no audio files): a pop, a squish and a crunch. */

let ctx: AudioContext | null = null;
let muted = false;

export const setMuted = (m: boolean) => {
  muted = m;
};

function ac() {
  if (muted || typeof window === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noise(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

function burst(c: AudioContext, at: number, seconds: number, freq: number, q: number, vol: number) {
  const src = noise(c, seconds);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
}

/** A Bamba lands. */
export function pop() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(560, t);
  o.frequency.exponentialRampToValueAtTime(170, t + 0.1);
  g.gain.setValueAtTime(0.22, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.14);
}

/** A Bissli goes into a Bamba. */
export function squish() {
  const c = ac();
  if (!c) return;
  burst(c, c.currentTime, 0.14, 700, 0.8, 0.35);
}

/** A Bissli snaps. */
export function crunch() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  burst(c, t, 0.05, 3200, 1.2, 0.6);
  burst(c, t + 0.025, 0.07, 1800, 1, 0.5);
  burst(c, t + 0.07, 0.09, 2400, 0.9, 0.35);
  burst(c, t + 0.12, 0.06, 1200, 1, 0.2);
}

/** Something didn't work. */
export function nope() {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(220, t);
  o.frequency.linearRampToValueAtTime(160, t + 0.16);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.21);
}
