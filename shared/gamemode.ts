// ============================================================================
// Gamemode validation + normalization. Used by the build script (to compile
// gamemodes/*.yaml), by the server (to validate user-submitted custom modes),
// and by the client (to validate pasted YAML before sending).
// ============================================================================

import type { Difficulty, Gamemode, GuessRule, GamemodeSummary, TeamDef } from "./types";
import { distributionSum, totalCells } from "./types";

const DIFFICULTIES: Difficulty[] = ["chill", "casual", "standard", "spicy", "expert"];
const GUESS_RULES: GuessRule[] = ["clue_plus_one", "exact", "unlimited", "single"];
const KNOWN_PACKS = [
  "classic", "simple", "tricky", "tech", "pop", "food",
  "nature", "world", "sports", "myth", "party",
];

const PALETTE = ["#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#f59e0b", "#ec4899"];

export const DEFAULT_MODE: Gamemode = {
  id: "classic",
  name: "Classic",
  emoji: "🕵️",
  tagline: "Two teams race to contact all their agents. Don't wake the assassin.",
  description:
    "The definitive 5×5 experience. Each team's spymaster gives one-word clues to connect multiple agents at once. First team to contact all of theirs wins — but guess the assassin and you lose instantly.",
  tags: ["classic", "2-team", "balanced"],
  difficulty: "standard",
  players: { min: 4, recommended: "4–10" },
  board: { rows: 5, cols: 5 },
  teams: [
    { id: "red", name: "Red", color: "#ef4444" },
    { id: "blue", name: "Blue", color: "#3b82f6" },
  ],
  distribution: { perTeam: 8, firstTeamBonus: 1, neutral: 7, assassins: 1 },
  clue: { allowZero: true, allowUnlimited: true, requireNumber: true, minNumber: 0, maxNumber: 9, forbidBoardWords: true },
  turn: { guessRule: "clue_plus_one", endTurnAllowed: true },
  timers: { enabled: false, spymasterSeconds: 0, operativeSeconds: 0 },
  win: { assassinEndsGame: true, cooperative: false, coopClueBudget: 0 },
  mechanics: { suddenDeath: false, revealOnNeutralEndsTurn: true, spymasterSeesTimer: true },
  defaults: { packs: ["classic"] },
  builtin: true,
};

// ---- helpers ---------------------------------------------------------------

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : parseInt(String(v ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}
function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}
function bool(v: unknown, fallback: boolean): boolean {
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  return fallback;
}
function isHex(s: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(s);
}

export interface ValidationResult {
  ok: boolean;
  mode?: Gamemode;
  errors: string[];
  warnings: string[];
}

/**
 * Coerce + validate a raw object (parsed YAML / JSON) into a Gamemode.
 * Strict on safety-relevant bounds; lenient on cosmetics (fills defaults).
 */
export function validateGamemode(raw: unknown, opts: { custom?: boolean } = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["Gamemode must be a YAML/JSON object."], warnings };
  }
  const r = raw as Record<string, any>;

  const id = str(r.id).trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!id) errors.push("Missing 'id'.");

  const board = {
    rows: clampInt(r.board?.rows, 3, 7, 5),
    cols: clampInt(r.board?.cols, 3, 7, 5),
  };
  const cells = board.rows * board.cols;
  if (cells > 49) errors.push("Board too large (max 49 cells).");

  const cooperative = bool(r.win?.cooperative, false);

  // teams
  const rawTeams = Array.isArray(r.teams) ? r.teams : [];
  let teams: TeamDef[] = rawTeams.slice(0, 6).map((t: any, i: number): TeamDef => {
    const tid = str(t?.id).trim().toLowerCase().replace(/[^a-z0-9-]/g, "-") || ["red", "blue", "green", "purple", "amber", "pink"][i] || `team${i}`;
    const color = isHex(str(t?.color)) ? str(t.color) : PALETTE[i % PALETTE.length];
    const name = str(t?.name) || tid.charAt(0).toUpperCase() + tid.slice(1);
    return { id: tid, name, color };
  });
  if (teams.length === 0) {
    teams = cooperative
      ? [{ id: "agents", name: "Agents", color: PALETTE[2] }]
      : DEFAULT_MODE.teams;
  }
  // de-dupe team ids
  const seenTeam = new Set<string>();
  for (const t of teams) {
    if (seenTeam.has(t.id)) errors.push(`Duplicate team id '${t.id}'.`);
    seenTeam.add(t.id);
  }
  if (cooperative && teams.length !== 1) {
    teams = [teams[0]];
    warnings.push("Cooperative mode uses a single team; extra teams ignored.");
  }
  if (!cooperative && teams.length < 2) errors.push("Versus modes need at least 2 teams.");

  const distribution = {
    perTeam: clampInt(r.distribution?.perTeam, 1, cells, 8),
    firstTeamBonus: clampInt(r.distribution?.firstTeamBonus, 0, 3, cooperative ? 0 : 1),
    neutral: clampInt(r.distribution?.neutral, 0, cells, 7),
    assassins: clampInt(r.distribution?.assassins, 0, Math.max(1, Math.floor(cells / 4)), 1),
  };

  const difficulty: Difficulty = DIFFICULTIES.includes(r.difficulty) ? r.difficulty : "standard";
  const guessRule: GuessRule = GUESS_RULES.includes(r.turn?.guessRule) ? r.turn.guessRule : "clue_plus_one";

  let packs: string[] = Array.isArray(r.defaults?.packs)
    ? r.defaults.packs.map((p: any) => str(p).trim().toLowerCase()).filter((p: string) => KNOWN_PACKS.includes(p))
    : [];
  if (packs.length === 0) packs = ["classic"];
  packs = Array.from(new Set(packs)).slice(0, KNOWN_PACKS.length);

  const mode: Gamemode = {
    id: id || "custom",
    name: str(r.name, id || "Custom Mode").slice(0, 40),
    emoji: str(r.emoji, cooperative ? "🤝" : "🎯").slice(0, 4),
    tagline: str(r.tagline, "").slice(0, 120),
    description: str(r.description, "").slice(0, 400),
    tags: Array.isArray(r.tags) ? r.tags.map((t: any) => str(t).slice(0, 20)).filter(Boolean).slice(0, 8) : [],
    difficulty,
    players: {
      min: clampInt(r.players?.min, 1, 64, cooperative ? 2 : 4),
      recommended: str(r.players?.recommended, cooperative ? "2–6" : "4–10").slice(0, 16),
    },
    board,
    teams,
    distribution,
    clue: {
      allowZero: bool(r.clue?.allowZero, true),
      allowUnlimited: bool(r.clue?.allowUnlimited, true),
      requireNumber: bool(r.clue?.requireNumber, true),
      minNumber: clampInt(r.clue?.minNumber, 0, 25, 0),
      maxNumber: clampInt(r.clue?.maxNumber, 1, 25, 9),
      forbidBoardWords: bool(r.clue?.forbidBoardWords, true),
    },
    turn: { guessRule, endTurnAllowed: bool(r.turn?.endTurnAllowed, true) },
    timers: {
      enabled: bool(r.timers?.enabled, false),
      spymasterSeconds: clampInt(r.timers?.spymasterSeconds, 0, 3600, 0),
      operativeSeconds: clampInt(r.timers?.operativeSeconds, 0, 3600, 0),
    },
    win: {
      assassinEndsGame: bool(r.win?.assassinEndsGame, true),
      cooperative,
      coopClueBudget: clampInt(r.win?.coopClueBudget, 0, 99, cooperative ? 9 : 0),
    },
    mechanics: {
      suddenDeath: bool(r.mechanics?.suddenDeath, false),
      revealOnNeutralEndsTurn: bool(r.mechanics?.revealOnNeutralEndsTurn, true),
      spymasterSeesTimer: bool(r.mechanics?.spymasterSeesTimer, true),
    },
    defaults: { packs },
    builtin: !opts.custom,
    custom: !!opts.custom,
  };

  // Distribution must EXACTLY fill the board.
  const sum = distributionSum(mode);
  if (sum !== totalCells(mode)) {
    errors.push(
      `Distribution (${sum}) must exactly fill the board (${totalCells(mode)} cells). ` +
      `agents=${distribution.perTeam}×${cooperative ? 1 : teams.length} + bonus=${distribution.firstTeamBonus} + neutral=${distribution.neutral} + assassins=${distribution.assassins}.`,
    );
  }
  if (cooperative && mode.win.coopClueBudget < 1) errors.push("Cooperative modes need coopClueBudget >= 1.");
  if (mode.clue.maxNumber < mode.clue.minNumber) errors.push("clue.maxNumber must be >= clue.minNumber.");

  return { ok: errors.length === 0, mode: errors.length === 0 ? mode : undefined, errors, warnings };
}

export function summarizeMode(m: Gamemode): GamemodeSummary {
  return {
    id: m.id,
    name: m.name,
    emoji: m.emoji,
    tagline: m.tagline,
    difficulty: m.difficulty,
    tags: m.tags,
    teams: m.teams.length,
    board: m.board,
    cooperative: m.win.cooperative,
  };
}
