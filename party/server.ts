// ============================================================================
// Cipher realtime server (PartyKit). One instance per room. Authoritative over
// all game state; the key card never leaves the server for operatives/spectators.
// State is persisted to room storage so refreshes, redeploys, and reconnects
// rejoin exactly where they left off.
// ============================================================================

import type * as Party from "partykit/server";
import type {
  RoomState, Player, ClientMessage, ServerMessage, ClientView, Role,
  ChatMessage, Clue, RoomSettings, Gamemode, GameEventKind,
} from "../shared/types";
import { DEFAULT_SETTINGS, UNLIMITED } from "../shared/types";
import { validateGamemode } from "../shared/gamemode";
import {
  BUILTIN_MODES, MODE_SUMMARIES, PACK_SUMMARIES, getModeOrDefault,
} from "../shared/builtins";
import {
  createBoard, legalClue, guessLimit, processGuess, nextTurn, teamName,
} from "../shared/engine";

const AVATARS = ["🦊", "🐼", "🦁", "🐯", "🐸", "🦉", "🐙", "🦄", "🐝", "🦋", "🐺", "🦝", "🐳", "🦓", "🦔", "🐲", "🦅", "🐧", "🦚", "🐬", "🦩", "🐢", "🦜", "🐨"];

function rid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export default class CipherServer implements Party.Server {
  state: RoomState | null = null;
  // connection id -> client id (durable player identity)
  private conns = new Map<string, string>();

  constructor(readonly room: Party.Room) {}

  // ---- lifecycle ----------------------------------------------------------

  async onStart() {
    const saved = await this.room.storage.get<RoomState>("state");
    if (saved) {
      this.state = saved;
      // Re-arm any pending turn timer after hibernation/redeploy. If the
      // deadline already passed while we were down, fire almost immediately so
      // onAlarm resolves the stranded turn instead of leaving the game stuck.
      if (saved.phase === "playing" && saved.timer?.endsAt) {
        await this.room.storage.setAlarm(Math.max(Date.now() + 100, saved.timer.endsAt));
      }
    }
  }

  private freshState(): RoomState {
    const mode = getModeOrDefault("classic");
    return {
      roomId: this.room.id,
      phase: "lobby",
      hostId: "",
      createdAt: Date.now(),
      modeId: mode.id,
      mode,
      activePacks: mode.defaults.packs.slice(),
      settings: { ...DEFAULT_SETTINGS },
      players: {},
      board: [],
      startingTeam: mode.teams[0].id,
      turn: { team: mode.teams[0].id, role: "spymaster" },
      currentClue: null,
      guessesRemaining: 0,
      clues: [],
      chat: [],
      coopCluesLeft: 0,
      scores: {},
      winner: null,
      loseReason: null,
      endReason: null,
      timer: { endsAt: null, kind: null },
      sessionWins: {},
      gameNumber: 1,
    };
  }

  private ensureState(): RoomState {
    if (!this.state) this.state = this.freshState();
    return this.state;
  }

  async onConnect(conn: Party.Connection, ctx: Party.ConnectionContext) {
    const url = new URL(ctx.request.url);
    const clientId = url.searchParams.get("cid") || rid();
    const name = (url.searchParams.get("name") || "Player").slice(0, 18);
    this.conns.set(conn.id, clientId);

    const state = this.ensureState();
    let p = state.players[clientId];
    if (!p) {
      const count = Object.keys(state.players).length;
      p = {
        id: clientId,
        name,
        team: null,
        role: null,
        connected: true,
        isHost: false,
        avatar: AVATARS[count % AVATARS.length],
        lastSeen: Date.now(),
      };
      state.players[clientId] = p;
    } else {
      p.connected = true;
      p.lastSeen = Date.now();
    }
    if (!state.hostId || !this.isConnected(state.hostId)) {
      this.ensureHost();
    } else {
      this.syncHostFlags();
    }

    await this.persist();
    this.sendViewTo(conn, clientId);
    this.broadcastViews();
  }

  async onMessage(raw: string, sender: Party.Connection) {
    const clientId = this.conns.get(sender.id);
    if (!clientId) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const state = this.ensureState();
    const player = state.players[clientId];
    if (!player) return;
    player.lastSeen = Date.now();

    try {
      await this.handle(msg, player, sender);
    } catch (err) {
      this.toast(sender, "error", err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  async onClose(conn: Party.Connection) {
    const clientId = this.conns.get(conn.id);
    this.conns.delete(conn.id);
    if (!clientId || !this.state) return;
    const stillHere = [...this.conns.values()].includes(clientId);
    const p = this.state.players[clientId];
    if (p && !stillHere) {
      p.connected = false;
      p.lastSeen = Date.now();
      // In the lobby, drop a disconnected player entirely to keep teams tidy.
      if (this.state.phase === "lobby") delete this.state.players[clientId];
    }
    if (!this.isConnected(this.state.hostId)) this.ensureHost();
    await this.persist();
    this.broadcastViews();
  }

  async onAlarm() {
    const state = this.state;
    if (!state || state.phase !== "playing" || !state.timer.endsAt) return;
    if (Date.now() < state.timer.endsAt - 250) {
      // Spurious early wake — re-arm.
      await this.room.storage.setAlarm(state.timer.endsAt);
      return;
    }
    const kind = state.timer.kind;
    if (kind === "operative") {
      this.broadcastEvent("turn");
      this.endOperativePhase("⏱️ Time's up.");
    } else if (kind === "spymaster") {
      // Spymaster ran out of time — skip this team's turn.
      this.toastAll("info", `⏱️ ${teamName(state, state.turn.team)}'s spymaster ran out of time.`);
      state.currentClue = null;
      state.turn = nextTurn(state);
      this.armTimer("spymaster");
      this.broadcastEvent("turn");
    }
    await this.persist();
    this.broadcastViews();
  }

  // ---- message handling ---------------------------------------------------

  private async handle(msg: ClientMessage, player: Player, sender: Party.Connection) {
    const state = this.ensureState();
    switch (msg.t) {
      case "hello": {
        if (msg.name) player.name = msg.name.slice(0, 18);
        if (msg.avatar) player.avatar = msg.avatar.slice(0, 4);
        break;
      }
      case "setName": {
        player.name = (msg.name || "Player").slice(0, 18) || "Player";
        break;
      }
      case "joinTeam": {
        // Seats lock once the game starts — critical: a mid-game role switch
        // to "spymaster" would otherwise leak the key card via the filtered view.
        if (state.phase !== "lobby") return this.toast(sender, "error", "Teams lock once the game starts — wait for the next round.");
        const valid = msg.team === null || state.mode.teams.some((t) => t.id === msg.team);
        if (!valid) return;
        player.team = msg.team;
        player.role = msg.team === null ? null : msg.role ?? "operative";
        if (player.role === "spymaster") this.demoteOtherSpymasters(player);
        break;
      }
      case "setRole": {
        if (!player.team) return this.toast(sender, "error", "Join a team first.");
        if (state.phase !== "lobby") return this.toast(sender, "error", "Roles lock once the game starts.");
        player.role = msg.role;
        if (msg.role === "spymaster") this.demoteOtherSpymasters(player);
        break;
      }
      case "autoBalance":
        this.requireHost(player);
        if (state.phase !== "lobby") return;
        this.autoBalance();
        break;
      case "randomizeTeams":
        this.requireHost(player);
        if (state.phase !== "lobby") return;
        this.randomizeTeams();
        break;
      case "kick": {
        this.requireHost(player);
        if (msg.targetId !== player.id) {
          delete state.players[msg.targetId];
          for (const [cid, clientId] of this.conns) {
            if (clientId === msg.targetId) {
              this.room.getConnection(cid)?.close();
            }
          }
        }
        break;
      }
      case "makeHost": {
        this.requireHost(player);
        if (state.players[msg.targetId]) {
          state.hostId = msg.targetId;
          this.syncHostFlags();
        }
        break;
      }
      case "setMode": {
        this.requireHost(player);
        if (state.phase !== "lobby") return;
        const mode = BUILTIN_MODES.find((m) => m.id === msg.modeId);
        if (mode) this.applyMode(mode);
        break;
      }
      case "setCustomMode": {
        this.requireHost(player);
        if (state.phase !== "lobby") return;
        const res = validateGamemode(msg.mode, { custom: true });
        if (!res.ok || !res.mode) {
          return this.toast(sender, "error", "Invalid gamemode: " + res.errors.join(" "));
        }
        this.applyMode(res.mode);
        this.toastAll("success", `Loaded custom mode “${res.mode.name}”.`);
        break;
      }
      case "togglePack": {
        this.requireHost(player);
        if (state.phase !== "lobby") return;
        const set = new Set(state.activePacks);
        if (set.has(msg.packId)) set.delete(msg.packId);
        else set.add(msg.packId);
        if (set.size === 0) set.add("classic");
        state.activePacks = [...set];
        break;
      }
      case "updateSettings": {
        this.requireHost(player);
        const s = msg.settings;
        const next: RoomSettings = { ...state.settings };
        if (typeof s.confirmReveal === "boolean") next.confirmReveal = s.confirmReveal;
        if (typeof s.oneSpymasterPerTeam === "boolean") next.oneSpymasterPerTeam = s.oneSpymasterPerTeam;
        if (typeof s.bestOf === "number") next.bestOf = Math.max(1, Math.min(9, Math.round(s.bestOf)));
        if (typeof s.allowSpectatorChat === "boolean") next.allowSpectatorChat = s.allowSpectatorChat;
        state.settings = next;
        break;
      }
      case "startGame": {
        this.requireHost(player);
        const issues = this.lobbyIssues();
        if (issues.length) return this.toast(sender, "error", issues[0]);
        this.startGame();
        break;
      }
      case "giveClue":
        this.giveClue(player, msg.word, msg.count, sender);
        break;
      case "guess":
        this.guess(player, msg.index, sender);
        break;
      case "endTurn":
        this.endTurnByPlayer(player, sender);
        break;
      case "rematch":
        this.requireHost(player);
        this.startGame(true);
        break;
      case "newGame":
        this.requireHost(player);
        this.resetSession();
        this.startGame();
        break;
      case "backToLobby":
        this.requireHost(player);
        state.phase = "lobby";
        this.clearTimer();
        break;
      case "chat":
        this.chat(player, msg.scope, msg.text);
        break;
    }
    await this.persist();
    this.broadcastViews();
  }

  // ---- lobby / teams ------------------------------------------------------

  private requireHost(player: Player) {
    if (this.ensureState().hostId !== player.id) throw new Error("Only the host can do that.");
  }

  private ensureHost() {
    const state = this.ensureState();
    const connectedIds = Object.values(state.players)
      .filter((p) => p.connected)
      .sort((a, b) => a.lastSeen - b.lastSeen)
      .map((p) => p.id);
    state.hostId = connectedIds[0] ?? Object.keys(state.players)[0] ?? "";
    this.syncHostFlags();
  }

  /** Keep every player's isHost flag consistent with hostId (single source). */
  private syncHostFlags() {
    const state = this.ensureState();
    for (const id of Object.keys(state.players)) state.players[id].isHost = id === state.hostId;
  }

  private isConnected(clientId: string): boolean {
    return [...this.conns.values()].includes(clientId);
  }

  private demoteOtherSpymasters(player: Player) {
    const state = this.ensureState();
    if (!state.settings.oneSpymasterPerTeam || !player.team) return;
    for (const p of Object.values(state.players)) {
      if (p.id !== player.id && p.team === player.team && p.role === "spymaster") {
        p.role = "operative";
      }
    }
  }

  private applyMode(mode: Gamemode) {
    const state = this.ensureState();
    state.mode = mode;
    state.modeId = mode.id;
    state.activePacks = mode.defaults.packs.slice();
    // Move everyone to valid teams for the new mode.
    const validTeams = new Set(mode.teams.map((t) => t.id));
    for (const p of Object.values(state.players)) {
      if (p.team && !validTeams.has(p.team)) {
        p.team = null;
        p.role = null;
      }
    }
  }

  private autoBalance() {
    const state = this.ensureState();
    const teams = state.mode.teams.map((t) => t.id);
    const players = Object.values(state.players);
    const seated = players.filter((p) => p.team);
    // distribute everyone round-robin, keep existing spymasters
    const counts: Record<string, number> = Object.fromEntries(teams.map((t) => [t, 0]));
    for (const p of seated) if (p.team) counts[p.team] = (counts[p.team] ?? 0) + 1;
    const unseated = players.filter((p) => !p.team);
    for (const p of unseated) {
      const target = teams.sort((a, b) => counts[a] - counts[b])[0];
      p.team = target;
      p.role = "operative";
      counts[target]++;
    }
    this.ensureSpymasters();
  }

  private randomizeTeams() {
    const state = this.ensureState();
    const teams = state.mode.teams.map((t) => t.id);
    const players = Object.values(state.players);
    // shuffle
    for (let i = players.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [players[i], players[j]] = [players[j], players[i]];
    }
    players.forEach((p, i) => {
      p.team = teams[i % teams.length];
      p.role = "operative";
    });
    this.ensureSpymasters();
  }

  private teamMembers(teamId: string): Player[] {
    return Object.values(this.ensureState().players).filter((p) => p.team === teamId);
  }

  // Make sure each populated team has exactly one spymaster.
  private ensureSpymasters() {
    const state = this.ensureState();
    for (const team of state.mode.teams) {
      const members = this.teamMembers(team.id);
      if (members.length === 0) continue;
      const masters = members.filter((p) => p.role === "spymaster");
      if (masters.length === 0) members[0].role = "spymaster";
      else if (masters.length > 1) masters.slice(1).forEach((m) => (m.role = "operative"));
    }
  }

  /** Human-readable reasons the game can't start (empty = good to go). */
  private lobbyIssues(): string[] {
    const state = this.ensureState();
    const issues: string[] = [];
    const teamsWithPlayers = state.mode.teams.filter((t) => this.teamMembers(t.id).length > 0);
    if (state.mode.win.cooperative) {
      const members = this.teamMembers(state.mode.teams[0].id);
      if (!members.some((p) => p.role === "spymaster")) issues.push("The team needs a spymaster.");
      if (!members.some((p) => p.role === "operative")) issues.push("The team needs at least one guesser.");
      if (members.length < 2) issues.push("Co-op needs at least 2 players on the team.");
      return issues;
    }
    if (teamsWithPlayers.length < 2) {
      issues.push("Need at least two teams with players.");
      return issues;
    }
    for (const t of state.mode.teams) {
      const members = this.teamMembers(t.id);
      if (members.length === 0) {
        issues.push(`${t.name} has no players.`);
        continue;
      }
      if (!members.some((p) => p.role === "spymaster")) issues.push(`${t.name} needs a spymaster.`);
      if (!members.some((p) => p.role === "operative")) issues.push(`${t.name} needs a guesser.`);
    }
    return issues;
  }

  // ---- game flow ----------------------------------------------------------

  private startGame(rematch = false) {
    const state = this.ensureState();
    this.ensureSpymasters();
    const build = createBoard(state.mode, state.activePacks);
    state.board = build.board;
    state.startingTeam = build.startingTeam;
    state.scores = build.scores;
    state.turn = { team: build.startingTeam, role: "spymaster" };
    state.currentClue = null;
    state.guessesRemaining = 0;
    state.clues = [];
    state.coopCluesLeft = state.mode.win.cooperative ? state.mode.win.coopClueBudget : 0;
    state.winner = null;
    state.loseReason = null;
    state.endReason = null;
    state.phase = "playing";
    this.systemMsg(
      rematch
        ? `New round — ${teamName(state, state.startingTeam)} starts.`
        : `Game on! ${teamName(state, state.startingTeam)} goes first.`,
    );
    this.armTimer("spymaster");
    this.broadcastEvent("start");
  }

  private resetSession() {
    const state = this.ensureState();
    state.sessionWins = {};
    state.gameNumber = 1;
  }

  private giveClue(player: Player, word: string, count: number, sender: Party.Connection) {
    const state = this.ensureState();
    if (state.phase !== "playing") return;
    if (state.turn.role !== "spymaster") return this.toast(sender, "error", "It's not the clue phase.");
    if (player.team !== state.turn.team || player.role !== "spymaster") {
      return this.toast(sender, "error", "Only the active spymaster can give a clue.");
    }
    const check = legalClue(state.mode, state.board, word, count);
    if (!check.ok) return this.toast(sender, "error", check.error ?? "Invalid clue.");

    const clue: Clue = {
      id: rid(),
      team: state.turn.team,
      word: check.word!,
      count: check.count!,
      byId: player.id,
      byName: player.name,
      createdAt: Date.now(),
      guesses: [],
    };
    state.currentClue = clue;
    state.clues.push(clue);
    state.guessesRemaining = Math.min(99, guessLimit(state.mode, check.count!));
    if (state.mode.win.cooperative) state.coopCluesLeft = Math.max(0, state.coopCluesLeft - 1);
    state.turn = { team: state.turn.team, role: "operative" };
    const numLabel = check.count === UNLIMITED ? "∞" : String(check.count);
    this.systemMsg(`${teamName(state, clue.team)} clue: “${clue.word}” ${numLabel}`);
    this.armTimer("operative");
    this.broadcastEvent("clue", { word: clue.word, count: clue.count, team: clue.team });
  }

  private guess(player: Player, index: number, sender: Party.Connection) {
    const state = this.ensureState();
    if (state.phase !== "playing") return;
    if (state.turn.role !== "operative") return this.toast(sender, "error", "Wait for a clue first.");
    if (player.team !== state.turn.team) return this.toast(sender, "error", "It's not your team's turn.");
    if (player.role === "spymaster") return this.toast(sender, "error", "Spymasters can't guess.");
    if (state.guessesRemaining <= 0) return this.toast(sender, "error", "No guesses left — the turn is over.");

    const outcome = processGuess(state, index, player.id, player.name);
    if ("error" in outcome) return this.toast(sender, "error", outcome.error);

    this.broadcastEvent(outcome.result as GameEventKind);

    if (outcome.gameEnded) {
      this.finishGame(outcome.winner, outcome.loseReason);
      return;
    }
    if (outcome.turnEnded) {
      const reason =
        outcome.result === "neutral" ? "🙋 Bystander — turn over."
        : outcome.result === "wrong" ? "❌ Wrong team's agent — turn over."
        : outcome.result === "assassin" ? "🔪 Assassin grazed — turn over."
        : "Turn over.";
      this.endOperativePhase(reason);
    }
  }

  private endTurnByPlayer(player: Player, sender: Party.Connection) {
    const state = this.ensureState();
    if (state.phase !== "playing" || state.turn.role !== "operative") return;
    if (player.team !== state.turn.team || player.role === "spymaster") {
      return this.toast(sender, "error", "Only the guessing team can end the turn.");
    }
    if (!state.mode.turn.endTurnAllowed) return this.toast(sender, "error", "You must keep guessing in this mode.");
    this.broadcastEvent("turn");
    this.endOperativePhase(`${teamName(state, state.turn.team)} ended their turn.`);
  }

  private endOperativePhase(reason: string) {
    const state = this.ensureState();
    state.currentClue = null;
    state.guessesRemaining = 0;
    if (state.mode.win.cooperative) {
      if (state.coopCluesLeft <= 0) {
        return this.finishGame(null, "🕯️ Out of clues — the mission failed.");
      }
    }
    state.turn = nextTurn(state);
    this.systemMsg(reason);
    this.armTimer("spymaster");
    this.broadcastEvent("turn");
  }

  private finishGame(winner: string | null, loseReason: string | null) {
    const state = this.ensureState();
    state.phase = "ended";
    state.winner = winner;
    state.loseReason = loseReason;
    this.clearTimer();
    // reveal everything (the view filter opens up once phase === ended)
    if (winner && winner !== "coop") {
      state.sessionWins[winner] = (state.sessionWins[winner] ?? 0) + 1;
      state.endReason = `${teamName(state, winner)} wins!`;
      this.broadcastEvent("win", { team: winner });
    } else if (winner === "coop") {
      state.sessionWins["coop"] = (state.sessionWins["coop"] ?? 0) + 1;
      state.endReason = "🎉 Mission accomplished — every agent contacted!";
      this.broadcastEvent("win", { team: "coop" });
    } else {
      state.endReason = loseReason ?? "Game over.";
      this.broadcastEvent("lose");
    }
    state.gameNumber = (state.gameNumber ?? 1) + 1;
    this.systemMsg(state.endReason ?? "Game over.");
  }

  // ---- timers -------------------------------------------------------------

  private async armTimer(kind: Role) {
    const state = this.ensureState();
    const seconds = kind === "spymaster" ? state.mode.timers.spymasterSeconds : state.mode.timers.operativeSeconds;
    if (!state.mode.timers.enabled || seconds <= 0) {
      state.timer = { endsAt: null, kind: null };
      await this.room.storage.deleteAlarm();
      return;
    }
    const endsAt = Date.now() + seconds * 1000;
    state.timer = { endsAt, kind };
    await this.room.storage.setAlarm(endsAt);
  }

  private async clearTimer() {
    const state = this.ensureState();
    state.timer = { endsAt: null, kind: null };
    await this.room.storage.deleteAlarm();
  }

  // ---- chat ---------------------------------------------------------------

  private chat(player: Player, scope: ChatMessage["scope"], text: string) {
    const state = this.ensureState();
    const clean = String(text ?? "").slice(0, 300).trim();
    if (!clean) return;
    if (scope === "team" && !player.team) return;
    if (scope === "system") return;
    if (!player.team && !state.settings.allowSpectatorChat && scope === "all") return;
    const msg: ChatMessage = {
      id: rid(),
      scope,
      team: scope === "team" ? player.team : null,
      authorId: player.id,
      authorName: player.name,
      text: clean,
      ts: Date.now(),
    };
    this.pushChat(msg);
  }

  private systemMsg(text: string) {
    this.pushChat({ id: rid(), scope: "system", team: null, authorId: "system", authorName: "Cipher", text, ts: Date.now() });
  }

  private pushChat(msg: ChatMessage) {
    const state = this.ensureState();
    state.chat.push(msg);
    if (state.chat.length > 150) state.chat = state.chat.slice(-150);
  }

  // ---- views (role-filtered) ---------------------------------------------

  private viewFor(clientId: string): ClientView {
    const state = this.ensureState();
    const me = state.players[clientId];
    const ended = state.phase === "ended";
    const isSpymaster = !!me && me.role === "spymaster" && !!me.team;
    const canSeeKey = ended || (state.phase === "playing" && isSpymaster);

    const board = state.board.map((t) => {
      if (canSeeKey || t.revealed) return { ...t };
      return { ...t, owner: "hidden" as const };
    });

    const myTeam = me?.team ?? null;
    // All-chat + system go to everyone; team chat only to that team.
    const chat = state.chat.filter((m) => m.scope !== "team" || m.team === myTeam);

    const filtered: RoomState = { ...state, board, chat };
    return {
      state: filtered,
      you: {
        id: clientId,
        team: myTeam,
        role: me?.role ?? null,
        isHost: state.hostId === clientId,
        canSeeKey,
      },
      serverNow: Date.now(),
      modes: MODE_SUMMARIES,
      packs: PACK_SUMMARIES,
    };
  }

  /** Serialize + deliver one message. `null` target broadcasts to the room. */
  private emit(target: Party.Connection | null, msg: ServerMessage) {
    const data = JSON.stringify(msg);
    if (target) target.send(data);
    else this.room.broadcast(data);
  }

  private sendViewTo(conn: Party.Connection, clientId: string) {
    this.emit(conn, { t: "view", view: this.viewFor(clientId) });
  }

  private broadcastViews() {
    for (const conn of this.room.getConnections()) {
      const clientId = this.conns.get(conn.id);
      if (clientId) this.sendViewTo(conn, clientId);
    }
  }

  private broadcastEvent(kind: GameEventKind, payload?: Record<string, unknown>) {
    this.emit(null, { t: "event", kind, payload });
  }

  private toast(conn: Party.Connection, kind: "info" | "error" | "success", text: string) {
    this.emit(conn, { t: "toast", kind, text });
  }

  private toastAll(kind: "info" | "error" | "success", text: string) {
    this.emit(null, { t: "toast", kind, text });
  }

  private async persist() {
    if (this.state) await this.room.storage.put("state", this.state);
  }
}
