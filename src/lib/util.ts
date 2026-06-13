export { default as cx } from "clsx";

const SLUG_A = ["amber", "azure", "coral", "ivory", "jade", "onyx", "ruby", "slate", "teal", "violet", "umber", "cobalt"];
const SLUG_B = ["otter", "raven", "lynx", "heron", "wolf", "moth", "falcon", "koala", "gecko", "panther", "marlin", "ibis"];

/** Friendly, shareable room code like "amber-otter-37". */
export function makeRoomCode(): string {
  const a = SLUG_A[Math.floor(Math.random() * SLUG_A.length)];
  const b = SLUG_B[Math.floor(Math.random() * SLUG_B.length)];
  const n = Math.floor(10 + Math.random() * 89);
  return `${a}-${b}-${n}`;
}

export function normalizeRoomCode(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function roomPath(code: string): string {
  return `/r/${code}`;
}

/** Parse the room code out of the current path, or null for the home screen. */
export function roomFromPath(): string | null {
  const m = location.pathname.match(/^\/r\/([a-z0-9-]+)/i);
  return m ? normalizeRoomCode(m[1]) : null;
}

export function relTime(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 5) return "now";
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.round(m / 60)}h`;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function readableTextColor(hex: string): string {
  const c = hex.replace("#", "");
  if (c.length !== 6) return "#fff";
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#0b1020" : "#ffffff";
}
