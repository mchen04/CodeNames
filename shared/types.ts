// ============================================================================
// Cipher — shared types (imported by both the React client and the PartyKit
// server). Pure types + a few pure helpers. No runtime/Node/DOM dependencies.
// ============================================================================

// ---- Gamemode configuration (the YAML schema, normalized) ------------------

export type Difficulty = "chill" | "casual" | "standard" | "spicy" | "expert";
export type GuessRule = "clue_plus_one" | "exact" | "unlimited" | "single";

export interface TeamDef {
  id: string;
  name: string;
  color: string; // hex
}

export interface Gamemode {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  description: string;
  tags: string[];
  difficulty: Difficulty;
  players: { min: number; recommended: string };
  board: { rows: number; cols: number };
  teams: TeamDef[];
  distribution: {
    perTeam: number; // base agents each team must contact
    firstTeamBonus: number; // extra agents for the team that goes first
    neutral: number; // bystanders
    assassins: number;
  };
  clue: {
    allowZero: boolean;
    allowUnlimited: boolean;
    requireNumber: boolean;
    minNumber: number;
    maxNumber: number;
    forbidBoardWords: boolean;
  };
  turn: {
    guessRule: GuessRule;
    endTurnAllowed: boolean;
  };
  timers: {
    enabled: boolean;
    spymasterSeconds: number;
    operativeSeconds: number;
  };
  win: {
    assassinEndsGame: boolean;
    cooperative: boolean;
    coopClueBudget: number;
  };
  mechanics: {
    suddenDeath: boolean;
    revealOnNeutralEndsTurn: boolean;
    spymasterSeesTimer: boolean;
  };
  defaults: { packs: string[] };
  builtin?: boolean;
  custom?: boolean;
}

// ---- Wordbank --------------------------------------------------------------

export interface WordPack {
  id: string;
  name: string;
  description: string;
  familyFriendly: boolean;
  count: number;
  words: string[];
}

// ---- Players & roles -------------------------------------------------------

export type Role = "spymaster" | "operative";

export interface Player {
  id: string; // durable client id (localStorage)
  name: string;
  team: string | null; // team id, or null = spectator
  role: Role | null; // null = operative-by-default once on a team
  connected: boolean;
  isHost: boolean;
  avatar: string; // emoji avatar
  lastSeen: number;
}

// ---- Board & tiles ---------------------------------------------------------

// On the wire, an operative/spectator never receives `owner` for unrevealed
// tiles — the server replaces it with "hidden". Spymasters get the real owner.
export type TileOwner = string | "neutral" | "assassin" | "hidden";

export interface Tile {
  word: string;
  owner: TileOwner;
  revealed: boolean;
  revealedByTeam?: string | null; // which team's turn revealed it
}

// ---- Clues & log -----------------------------------------------------------

export type GuessResult = "correct" | "wrong" | "neutral" | "assassin";

export interface GuessRecord {
  tileIndex: number;
  word: string;
  result: GuessResult;
  by: string; // player id
  byName: string;
}

export interface Clue {
  id: string;
  team: string;
  word: string;
  count: number; // -1 = unlimited / "∞"
  byId: string;
  byName: string;
  createdAt: number;
  guesses: GuessRecord[];
}

// ---- Chat ------------------------------------------------------------------

export type ChatScope = "all" | "team" | "system";

export interface ChatMessage {
  id: string;
  scope: ChatScope;
  team: string | null;
  authorId: string;
  authorName: string;
  text: string;
  ts: number;
}

// ---- Room settings (host-tunable, separate from the gamemode preset) -------

export interface RoomSettings {
  confirmReveal: boolean; // misclick protection (select -> confirm)
  oneSpymasterPerTeam: boolean;
  bestOf: number; // session series length (1 = single game)
  allowSpectatorChat: boolean;
  lockTeamsOnStart: boolean;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  confirmReveal: true,
  oneSpymasterPerTeam: true,
  bestOf: 1,
  allowSpectatorChat: true,
  lockTeamsOnStart: false,
};

// ---- The room state --------------------------------------------------------

export type Phase = "lobby" | "playing" | "ended";

export interface TurnState {
  team: string;
  role: Role; // spymaster gives clue, then operative guesses
}

export interface TimerState {
  endsAt: number | null; // server epoch ms
  kind: Role | null;
}

// Full authoritative state (server-only). The client receives a filtered view.
export interface RoomState {
  roomId: string;
  phase: Phase;
  hostId: string;
  createdAt: number;

  modeId: string;
  mode: Gamemode;
  activePacks: string[];
  settings: RoomSettings;

  players: Record<string, Player>;
  board: Tile[];

  startingTeam: string;
  turn: TurnState;
  currentClue: Clue | null;
  guessesRemaining: number;

  clues: Clue[];
  chat: ChatMessage[];

  coopCluesLeft: number; // cooperative modes: remaining clue budget
  scores: Record<string, number>; // remaining agents per team (to contact)
  winner: string | null; // team id, or "coop" on co-op win
  loseReason: string | null;
  endReason: string | null;

  timer: TimerState;
  sessionWins: Record<string, number>; // best-of-N tally across rematches
  gameNumber: number;
}

// What a specific connection receives: the same shape but board owners may be
// "hidden", plus per-recipient context.
export interface ClientView {
  state: RoomState;
  you: { id: string; team: string | null; role: Role | null; isHost: boolean; canSeeKey: boolean };
  serverNow: number;
  modes: GamemodeSummary[]; // available built-in modes for the picker
  packs: PackSummary[];
}

export interface GamemodeSummary {
  id: string;
  name: string;
  emoji: string;
  tagline: string;
  difficulty: Difficulty;
  tags: string[];
  teams: number;
  board: { rows: number; cols: number };
  cooperative: boolean;
}

export interface PackSummary {
  id: string;
  name: string;
  description: string;
  familyFriendly: boolean;
  count: number;
}

// ---- Messages: client -> server -------------------------------------------

export type ClientMessage =
  | { t: "hello"; name: string; avatar?: string }
  | { t: "setName"; name: string }
  | { t: "joinTeam"; team: string | null; role?: Role }
  | { t: "setRole"; role: Role }
  | { t: "autoBalance" }
  | { t: "randomizeTeams" }
  | { t: "kick"; targetId: string }
  | { t: "makeHost"; targetId: string }
  | { t: "setMode"; modeId: string }
  | { t: "setCustomMode"; mode: Gamemode }
  | { t: "togglePack"; packId: string }
  | { t: "updateSettings"; settings: Partial<RoomSettings> }
  | { t: "startGame" }
  | { t: "giveClue"; word: string; count: number }
  | { t: "guess"; index: number }
  | { t: "endTurn" }
  | { t: "rematch" }
  | { t: "newGame" }
  | { t: "backToLobby" }
  | { t: "chat"; scope: ChatScope; text: string };

// ---- Messages: server -> client -------------------------------------------

export type ServerMessage =
  | { t: "view"; view: ClientView }
  | { t: "toast"; kind: "info" | "error" | "success"; text: string }
  | { t: "event"; kind: GameEventKind; payload?: Record<string, unknown> };

export type GameEventKind =
  | "clue"
  | "correct"
  | "wrong"
  | "neutral"
  | "assassin"
  | "turn"
  | "win"
  | "lose"
  | "start"
  | "join"
  | "reset";

// ---- Small pure helpers ----------------------------------------------------

export const UNLIMITED = -1;

export function totalCells(mode: Gamemode): number {
  return mode.board.rows * mode.board.cols;
}

export function distributionSum(mode: Gamemode): number {
  const teams = mode.win.cooperative ? 1 : mode.teams.length;
  return (
    mode.distribution.perTeam * teams +
    mode.distribution.firstTeamBonus +
    mode.distribution.neutral +
    mode.distribution.assassins
  );
}

export function distributionFits(mode: Gamemode): boolean {
  return distributionSum(mode) === totalCells(mode);
}
