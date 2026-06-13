// Local presentation preferences (theme, contrast, motion, sound). Persisted to
// localStorage and reflected onto <html> data-attributes that index.css keys off.
import { useSyncExternalStore } from "react";
import { setMuted } from "./sound";

export interface Prefs {
  theme: "dark" | "light";
  contrast: "normal" | "high";
  motion: "on" | "off";
  sound: boolean;
}

const KEY = "cipher.prefs";

const DEFAULTS: Prefs = { theme: "dark", contrast: "normal", motion: "on", sound: true };

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  // respect OS reduced-motion on first load
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return { ...DEFAULTS, motion: "off" };
  }
  return { ...DEFAULTS };
}

let prefs: Prefs = load();
const subs = new Set<() => void>();

export function applyPrefs(p: Prefs) {
  const el = document.documentElement;
  el.setAttribute("data-theme", p.theme);
  el.setAttribute("data-contrast", p.contrast);
  el.setAttribute("data-motion", p.motion);
  setMuted(!p.sound);
}

export function getPrefs(): Prefs {
  return prefs;
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  prefs = { ...prefs, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
  applyPrefs(prefs);
  subs.forEach((fn) => fn());
}

export function initPrefs() {
  applyPrefs(prefs);
}

function subscribe(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, getPrefs);
}
