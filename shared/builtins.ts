// Runtime registry of built-in gamemodes + wordpacks. Validates the raw YAML
// (compiled into gamedata.ts) through the single validateGamemode() path so an
// invalid mode can never reach the picker.

import { validateGamemode, summarizeMode, DEFAULT_MODE } from "./gamemode";
import { RAW_MODES, WORDPACKS } from "./gamedata";
import type { Gamemode, WordPack, GamemodeSummary, PackSummary } from "./types";

export { WORDPACKS };

export const BUILTIN_MODES: Gamemode[] = (() => {
  const modes: Gamemode[] = [];
  const seen = new Set<string>();
  for (const raw of RAW_MODES) {
    const res = validateGamemode(raw, { custom: false });
    if (res.ok && res.mode && !seen.has(res.mode.id)) {
      modes.push(res.mode);
      seen.add(res.mode.id);
    } else if (!res.ok) {
      // eslint-disable-next-line no-console
      console.warn("[builtins] invalid gamemode", (raw as { id?: string })?.id, res.errors);
    }
  }
  if (!modes.some((m) => m.id === "classic")) modes.unshift(DEFAULT_MODE);
  return modes;
})();

export const MODE_SUMMARIES: GamemodeSummary[] = BUILTIN_MODES.map(summarizeMode);

export const PACK_SUMMARIES: PackSummary[] = WORDPACKS.map((p) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  familyFriendly: p.familyFriendly,
  count: p.count,
}));

export function getMode(id: string): Gamemode | undefined {
  return BUILTIN_MODES.find((m) => m.id === id);
}

export function getModeOrDefault(id: string): Gamemode {
  return getMode(id) ?? BUILTIN_MODES[0] ?? DEFAULT_MODE;
}

export function getPack(id: string): WordPack | undefined {
  return WORDPACKS.find((p) => p.id === id);
}

/** Unique word universe for the given packs (falls back to Classic). */
export function buildWordPool(packIds: string[]): string[] {
  const set = new Set<string>();
  const ids = packIds.length ? packIds : ["classic"];
  for (const id of ids) {
    const p = getPack(id);
    if (p) for (const w of p.words) set.add(w);
  }
  if (set.size === 0) for (const w of getPack("classic")?.words ?? []) set.add(w);
  return [...set];
}
