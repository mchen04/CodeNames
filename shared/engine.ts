// ============================================================================
// Pure game engine. No I/O, no timers, no networking — just rules over state.
// The server owns the RoomState and calls these; keeping the rules pure makes
// them deterministic and testable.
// ============================================================================

import type { Gamemode, RoomState, Tile, GuessResult, TurnState } from "./types";
import { UNLIMITED } from "./types";
import { buildWordPool } from "./builtins";

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Which team takes the first turn (and gets the firstTeamBonus agents). */
export function pickStartingTeam(mode: Gamemode): string {
  if (mode.win.cooperative) return mode.teams[0].id;
  return mode.teams[Math.floor(Math.random() * mode.teams.length)].id;
}

export interface BoardBuild {
  board: Tile[];
  startingTeam: string;
  scores: Record<string, number>;
}

/** Lay out a fresh board: pick words, assign owners, shuffle positions. */
export function createBoard(mode: Gamemode, activePacks: string[]): BoardBuild {
  const cells = mode.board.rows * mode.board.cols;
  const pool = shuffle(buildWordPool(activePacks));
  const words = pool.slice(0, cells);
  // Pad defensively if the pool is somehow smaller than the board.
  while (words.length < cells) words.push(`WORD${words.length + 1}`);

  const startingTeam = pickStartingTeam(mode);
  const owners: string[] = [];
  const scores: Record<string, number> = {};

  if (mode.win.cooperative) {
    const team = mode.teams[0].id;
    const agents = mode.distribution.perTeam;
    scores[team] = agents;
    for (let i = 0; i < agents; i++) owners.push(team);
  } else {
    for (const team of mode.teams) {
      const bonus = team.id === startingTeam ? mode.distribution.firstTeamBonus : 0;
      const count = mode.distribution.perTeam + bonus;
      scores[team.id] = count;
      for (let i = 0; i < count; i++) owners.push(team.id);
    }
  }
  for (let i = 0; i < mode.distribution.neutral; i++) owners.push("neutral");
  for (let i = 0; i < mode.distribution.assassins; i++) owners.push("assassin");

  // Trim/pad owners to exactly fill the board (validation guarantees a match,
  // but custom modes are defensively coerced here too).
  while (owners.length < cells) owners.push("neutral");
  owners.length = cells;

  const shuffledOwners = shuffle(owners);
  const board: Tile[] = words.map((word, i) => ({
    word,
    owner: shuffledOwners[i] as Tile["owner"],
    revealed: false,
    revealedByTeam: null,
  }));

  return { board, startingTeam, scores };
}

export interface ClueCheck {
  ok: boolean;
  word?: string;
  count?: number; // integer >= 0, or UNLIMITED
  error?: string;
}

/** Validate + normalize a spymaster clue. */
export function legalClue(mode: Gamemode, board: Tile[], rawWord: string, rawCount: number): ClueCheck {
  const word = String(rawWord ?? "").trim();
  if (!word) return { ok: false, error: "Enter a clue word." };
  if (/\s/.test(word)) return { ok: false, error: "Clue must be a single word." };
  if (word.length > 30) return { ok: false, error: "Clue is too long." };
  if (!/[a-zA-Z0-9]/.test(word)) return { ok: false, error: "Clue must contain a letter or number." };

  if (mode.clue.forbidBoardWords) {
    const lc = word.toLowerCase();
    for (const t of board) {
      if (!t.revealed && t.word.toLowerCase() === lc) {
        return { ok: false, error: "That word is on the board — pick another." };
      }
    }
  }

  let count: number;
  if (!mode.clue.requireNumber) {
    count = mode.turn.guessRule === "unlimited" ? UNLIMITED : 0;
  } else if (rawCount === UNLIMITED) {
    if (!mode.clue.allowUnlimited) return { ok: false, error: "Unlimited (∞) clues aren't allowed in this mode." };
    count = UNLIMITED;
  } else {
    count = Math.round(Number(rawCount));
    if (!Number.isFinite(count)) return { ok: false, error: "Enter a number for your clue." };
    if (count === 0 && !mode.clue.allowZero) return { ok: false, error: "0 (unlimited-meaning) clues aren't allowed here." };
    if (count < mode.clue.minNumber || count > mode.clue.maxNumber) {
      return { ok: false, error: `Number must be between ${mode.clue.minNumber} and ${mode.clue.maxNumber}.` };
    }
  }
  return { ok: true, word, count };
}

/** How many guesses an operative gets for a clue. */
export function guessLimit(mode: Gamemode, count: number): number {
  switch (mode.turn.guessRule) {
    case "single":
      return 1;
    case "unlimited":
      return Infinity;
    case "exact":
      return count === UNLIMITED ? Infinity : Math.max(1, count);
    case "clue_plus_one":
    default:
      if (count === UNLIMITED) return Infinity;
      return count <= 0 ? Infinity : count + 1; // 0 = "unlimited meaning"
  }
}

/**
 * When a team loses outright (hit the assassin, or sudden-death), the win is
 * handed to the opponent closest to finishing — the one with the FEWEST agents
 * left to contact. Ties break to `mode.teams` order (sort is stable and the
 * opponents are already in that order).
 */
export function pickLosingHandoff(state: RoomState, losingTeam: string): string | null {
  const opponents = state.mode.teams.map((t) => t.id).filter((id) => id !== losingTeam);
  return opponents.slice().sort((a, b) => (state.scores[a] ?? 99) - (state.scores[b] ?? 99))[0] ?? null;
}

/** Advance to the next team's spymaster phase. */
export function nextTurn(state: RoomState): TurnState {
  if (state.mode.win.cooperative) {
    return { team: state.mode.teams[0].id, role: "spymaster" };
  }
  const order = state.mode.teams.map((t) => t.id);
  const i = order.indexOf(state.turn.team);
  for (let step = 1; step <= order.length; step++) {
    const cand = order[(i + step) % order.length];
    if ((state.scores[cand] ?? 0) > 0) return { team: cand, role: "spymaster" };
  }
  return { team: order[(i + 1) % order.length], role: "spymaster" };
}

export interface GuessOutcome {
  result: GuessResult;
  word: string;
  turnEnded: boolean;
  gameEnded: boolean;
  winner: string | null; // team id, or "coop"
  loseReason: string | null;
}

/**
 * Apply a single tile reveal during the operative phase. Mutates `state`
 * (board, scores, guessesRemaining, currentClue.guesses) and returns the
 * outcome. The caller handles turn rotation + timers based on the result.
 */
export function processGuess(state: RoomState, index: number, playerId: string, playerName: string): GuessOutcome | { error: string } {
  const tile = state.board[index];
  if (!tile) return { error: "Invalid tile." };
  if (tile.revealed) return { error: "That tile is already revealed." };

  const team = state.turn.team;
  const mode = state.mode;
  tile.revealed = true;
  tile.revealedByTeam = team;

  let result: GuessResult;
  let turnEnded = false;
  let gameEnded = false;
  let winner: string | null = null;
  let loseReason: string | null = null;

  if (tile.owner === "assassin") {
    result = "assassin";
    if (mode.win.assassinEndsGame) {
      gameEnded = true;
      if (mode.win.cooperative) {
        loseReason = `${playerName} woke the assassin — the mission is blown.`;
      } else {
        // The guessing team loses; the opponent closest to finishing wins.
        winner = pickLosingHandoff(state, team);
        loseReason = `${teamName(state, team)} hit the assassin.`;
      }
    } else {
      // Survivable assassin (e.g. Duet): just ends the turn.
      turnEnded = true;
    }
  } else if (tile.owner === team) {
    result = "correct";
    state.scores[team] = Math.max(0, (state.scores[team] ?? 0) - 1);
    state.guessesRemaining -= 1;
    if (state.scores[team] === 0) {
      gameEnded = true;
      winner = mode.win.cooperative ? "coop" : team;
    } else if (state.guessesRemaining <= 0) {
      turnEnded = true;
    }
  } else if (tile.owner === "neutral") {
    result = "neutral";
    if (mode.mechanics.revealOnNeutralEndsTurn) turnEnded = true;
  } else {
    // Belongs to another team — you advanced THEM.
    result = "wrong";
    const other = tile.owner as string;
    state.scores[other] = Math.max(0, (state.scores[other] ?? 0) - 1);
    turnEnded = true;
    if (state.scores[other] === 0) {
      gameEnded = true;
      winner = other;
    } else if (mode.mechanics.suddenDeath) {
      gameEnded = true;
      winner = pickLosingHandoff(state, team);
      loseReason = `Sudden death — ${teamName(state, team)} guessed wrong.`;
    }
  }

  if (state.currentClue) {
    state.currentClue.guesses.push({ tileIndex: index, word: tile.word, result, by: playerId, byName: playerName });
  }

  return { result, word: tile.word, turnEnded, gameEnded, winner, loseReason };
}

export function teamName(state: RoomState, id: string): string {
  return state.mode.teams.find((t) => t.id === id)?.name ?? id;
}
