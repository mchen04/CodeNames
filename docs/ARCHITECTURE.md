# Architecture

Cipher is split into a **stateless static client** and a **stateful realtime server**, with a shared, pure rules layer used by both.

## Components

### `party/server.ts` — authoritative realtime server (PartyKit)
One `CipherServer` instance exists per room (PartyKit maps room id → a single Durable Object). It is the single source of truth.

Responsibilities:
- **Identity & presence.** Each connection carries a durable `cid` (client id) + `name` in its query string. Players are keyed by `cid` in `state.players`, so reconnecting after a refresh/redeploy reattaches to the same seat. `connected` is derived from live connections; a disconnected player's seat is held (and dropped only if they leave while still in the lobby).
- **Authority.** Every `ClientMessage` is validated: only the active spymaster can clue, only operatives on the active team can guess, guess counts are enforced (`clue_plus_one` etc.), one‑spymaster‑per‑team is enforced, host‑only actions check `hostId`.
- **Hidden information.** The board's `owner` field (the key card) is the secret. `viewFor(cid)` builds a **per‑recipient** snapshot: spymasters (and everyone once the game ends) get true owners; everyone else gets `owner: "hidden"` for unrevealed tiles. The key never crosses the wire to operatives or spectators. Team chat is filtered the same way.
- **Persistence.** After every mutation the full `RoomState` is written to `room.storage`. `onStart` restores it (and re‑arms any pending turn alarm), so deploys/hibernation are transparent.
- **Timers.** Turn timers use PartyKit storage **alarms** — the server sets one alarm for the deadline rather than ticking every second; the client computes the countdown locally from `timer.endsAt` + a server‑time offset.

### `shared/` — the contract + the rules
- `types.ts` — every wire type (`RoomState`, `ClientView`, `ClientMessage`, `ServerMessage`, `Gamemode`, …). Pure types, no runtime deps, importable by both browser and worker.
- `gamemode.ts` — `validateGamemode(raw)`: coerces + strictly validates a parsed YAML/JSON object into a `Gamemode`, bounding everything (board ≤ 49 cells, ≤ 6 teams, timer ≤ 3600s, …) and rejecting any mode whose distribution doesn't exactly fill the board. This is the **single validation path** for built‑ins and user‑submitted custom modes alike, which keeps the YAML system from becoming an abuse/crash vector.
- `engine.ts` — pure functions over state: `createBoard`, `legalClue`, `guessLimit`, `processGuess`, `nextTurn`. No I/O, fully deterministic given its inputs, so the rules are unit‑testable (and tested headlessly via `scripts/sim-*.mjs`).
- `builtins.ts` — validates `RAW_MODES` through `validateGamemode` at module load and exposes the mode/pack registry + `buildWordPool`.
- `gamedata.ts` — **generated** by `scripts/build-data.mjs` from `gamemodes/*.yaml` + `data/wordbank.json`.

### `src/` — the React client
- `lib/party.ts` — `usePartyGame()` wraps `partysocket` (which auto‑reconnects). It holds the latest `ClientView`, exposes a typed `send()`, surfaces transient game `events` (for SFX/FX) and `toasts`, and a connection `status` for the "reconnecting…" indicator.
- Components render the role‑filtered view. Tile taps are confirm‑gated (misclick protection) and reconciled against the next authoritative broadcast.
- `lib/prefs.ts` drives theme/contrast/motion/sound via `<html>` data‑attributes; `lib/sound.ts` synthesizes all SFX with the Web Audio API (no asset files).

## Data flow (one guess)

```
operative taps tile ──ws──▶ server validates (turn? operative? guesses left?)
                              │
                              ├─ processGuess() mutates board/scores/turn
                              ├─ persist() to storage
                              ├─ broadcast {event: "correct"|"wrong"|…}  (drives SFX)
                              └─ broadcast role-filtered {view} to every connection
                                         │
client reconciles view ◀───────────────┘  (board reveal, score, turn, log update)
```

## Why these choices

- **PartyKit** gives us a per‑room authoritative object with built‑in storage, alarms, hibernation, and websockets — exactly the primitives a realtime board game needs, with none of the "RAM‑only room that dies on restart" failure mode common to hobby clones.
- **A pure engine + single validation path** means correctness lives in one small, testable place and the custom‑YAML feature can't smuggle in an invalid or malicious board.
- **Role‑filtered snapshots** make hidden information a server guarantee, not a client‑side UI trick that a crafted client can defeat.
- **A static Vite client on Vercel** keeps first load fast (≈140 KB gzip) and deployment trivial, while the realtime concern lives where it belongs.
