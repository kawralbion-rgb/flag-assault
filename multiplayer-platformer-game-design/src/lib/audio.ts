let ctx: AudioContext | null = null;
let vol = 0.7;
let musicTimer: ReturnType<typeof setInterval> | null = null;

function getCtx() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function unlockAudio() {
  getCtx();
}

export function setVolume(v: number) {
  vol = Math.max(0, Math.min(1, v));
}

function tone(freq: number, dur: number, type: OscillatorType, gainMul: number, slideTo?: number) {
  const c = getCtx();
  if (!c || vol <= 0) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  const peak = vol * gainMul;
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), c.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur + 0.02);
}

export type Sfx = "jump" | "hit" | "heal" | "shoot" | "slash" | "buff" | "flag" | "capture" | "die" | "click" | "win" | "lose" | "freeze";

export function sfx(kind: Sfx) {
  switch (kind) {
    case "jump":
      tone(300, 0.14, "square", 0.08, 600);
      break;
    case "hit":
      tone(160, 0.12, "sawtooth", 0.12, 60);
      break;
    case "heal":
      tone(520, 0.2, "sine", 0.18, 880);
      break;
    case "shoot":
      tone(700, 0.12, "triangle", 0.12, 300);
      break;
    case "slash":
      tone(240, 0.16, "sawtooth", 0.1, 120);
      break;
    case "buff":
      tone(400, 0.25, "triangle", 0.15, 800);
      break;
    case "freeze":
      tone(900, 0.4, "sine", 0.15, 200);
      break;
    case "flag":
      tone(500, 0.1, "square", 0.1);
      setTimeout(() => tone(750, 0.15, "square", 0.1), 90);
      break;
    case "capture":
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, "triangle", 0.2), i * 90));
      break;
    case "die":
      tone(300, 0.4, "sawtooth", 0.15, 50);
      break;
    case "click":
      tone(660, 0.06, "square", 0.08);
      break;
    case "win":
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.25, "triangle", 0.22), i * 120));
      break;
    case "lose":
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, "sawtooth", 0.14), i * 160));
      break;
  }
}

const NOTES = [262, 330, 392, 330, 294, 349, 440, 349, 262, 330, 392, 523, 392, 330, 294, 220];

export function startMusic() {
  if (musicTimer) return;
  let i = 0;
  musicTimer = setInterval(() => {
    const n = NOTES[i % NOTES.length];
    tone(n, 0.22, "triangle", 0.07);
    if (i % 4 === 0) tone(n / 2, 0.5, "sine", 0.1);
    i++;
  }, 260);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
