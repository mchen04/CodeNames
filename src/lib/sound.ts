// Tiny synthesized sound design via the Web Audio API — no asset files, fully
// mutable, and silent until the first user gesture (autoplay-safe).

type SfxKind =
  | "clue" | "correct" | "wrong" | "neutral" | "assassin"
  | "turn" | "win" | "lose" | "start" | "join" | "tick" | "click";

let ctx: AudioContext | null = null;
let muted = false;

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function setMuted(m: boolean) {
  muted = m;
}

export function primeAudio() {
  ensureCtx();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const c = ctx;
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(g).connect(c.destination);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.02);
}

function slide(f0: number, f1: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const c = ctx;
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, c.currentTime + start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), c.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(g).connect(c.destination);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.02);
}

export function play(kind: SfxKind) {
  if (muted) return;
  if (!ensureCtx()) return;
  switch (kind) {
    case "click":
      tone(420, 0, 0.05, "sine", 0.05);
      break;
    case "clue":
      tone(660, 0, 0.09, "triangle", 0.12);
      tone(880, 0.06, 0.1, "triangle", 0.1);
      break;
    case "correct":
      tone(523, 0, 0.1, "sine", 0.16);
      tone(784, 0.08, 0.14, "sine", 0.16);
      break;
    case "wrong":
      slide(300, 150, 0, 0.22, "sawtooth", 0.12);
      break;
    case "neutral":
      tone(330, 0, 0.13, "sine", 0.1);
      break;
    case "assassin":
      slide(220, 60, 0, 0.5, "sawtooth", 0.18);
      tone(70, 0.04, 0.5, "sine", 0.16);
      break;
    case "turn":
      tone(500, 0, 0.08, "triangle", 0.09);
      break;
    case "start":
      tone(440, 0, 0.1, "triangle", 0.13);
      tone(660, 0.1, 0.12, "triangle", 0.13);
      break;
    case "join":
      tone(620, 0, 0.07, "sine", 0.08);
      break;
    case "tick":
      tone(900, 0, 0.03, "square", 0.05);
      break;
    case "win": {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(f, i * 0.12, 0.22, "sine", 0.16));
      break;
    }
    case "lose":
      slide(400, 120, 0, 0.6, "sawtooth", 0.14);
      break;
  }
}
