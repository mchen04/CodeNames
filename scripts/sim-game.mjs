// Headless multiplayer smoke test: connects 4 bots to the local PartyKit server,
// seats two full teams, and drives a complete Classic game to a win — asserting
// the realtime engine (clues, guessing, turn rotation, win detection) end to end.
//
//   node scripts/sim-game.mjs [host] [mode]
//   host defaults to 127.0.0.1:1998
import WebSocket from "ws";

const HOST = process.argv[2] || "127.0.0.1:1998";
const MODE = process.argv[3] || "classic";
const ROOM = `sim-${MODE}-${Date.now().toString(36)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Bot {
  constructor(name) {
    this.name = name;
    this.cid = `${name}-${Math.random().toString(36).slice(2)}`;
    this.view = null;
    this.errors = [];
    this.ws = new WebSocket(`ws://${HOST}/parties/main/${ROOM}?cid=${this.cid}&name=${encodeURIComponent(name)}`);
    this.ready = new Promise((res, rej) => {
      this.ws.on("open", () => res());
      this.ws.on("error", rej);
    });
    this.ws.on("message", (data) => {
      const m = JSON.parse(data.toString());
      if (m.t === "view") this.view = m.view;
      else if (m.t === "toast" && m.kind === "error") this.errors.push(m.text);
    });
  }
  send(msg) { this.ws.send(JSON.stringify(msg)); }
  hello() { this.send({ t: "hello", name: this.name, avatar: "🤖" }); }
  join(team, role) { this.send({ t: "joinTeam", team, role }); }
  setMode(modeId) { this.send({ t: "setMode", modeId }); }
  start() { this.send({ t: "startGame" }); }
  clue(word, count) { this.send({ t: "giveClue", word, count }); }
  guess(index) { this.send({ t: "guess", index }); }
  endTurn() { this.send({ t: "endTurn" }); }
  close() { this.ws.close(); }
}

const fail = (msg) => { console.error("❌ FAIL:", msg); process.exitCode = 1; };
const assert = (cond, msg) => { if (!cond) fail(msg); else console.log("  ✓", msg); };

function ownTiles(board, team) {
  const out = [];
  board.forEach((t, i) => { if (!t.revealed && t.owner === team) out.push(i); });
  return out;
}

async function main() {
  console.log(`▶ room=${ROOM} host=${HOST} mode=${MODE}`);
  const redSpy = new Bot("RedSpy");
  const redOp = new Bot("RedOp");
  const bluSpy = new Bot("BluSpy");
  const bluOp = new Bot("BluOp");
  const bots = [redSpy, redOp, bluSpy, bluOp];
  await Promise.all(bots.map((b) => b.ready));
  bots.forEach((b) => b.hello());
  await sleep(300);

  if (MODE !== "classic") redSpy.setMode(MODE);
  await sleep(200);

  redSpy.join("red", "spymaster");
  redOp.join("red", "operative");
  bluSpy.join("blue", "spymaster");
  bluOp.join("blue", "operative");
  await sleep(400);

  // Host (first connected) starts the game.
  const host = bots.find((b) => b.view?.you.isHost) || redSpy;
  console.log(`  host = ${host.name}`);
  host.start();
  await sleep(500);

  assert(redSpy.view?.state.phase === "playing", "game entered playing phase");
  assert(redSpy.view?.you.canSeeKey === true, "spymaster can see the key");
  assert(redOp.view?.you.canSeeKey === false, "operative canNOT see the key");
  const opBoard = redOp.view?.state.board || [];
  const hiddenForOp = opBoard.every((t) => t.revealed || t.owner === "hidden");
  assert(hiddenForOp, "operative board hides all unrevealed owners (no key leak)");

  // SECURITY: an operative must NOT be able to role-switch to spymaster mid-game
  // and peek the key card (seats lock once the game starts).
  redOp.errors.length = 0;
  redOp.send({ t: "setRole", role: "spymaster" });
  redOp.send({ t: "joinTeam", team: "blue", role: "spymaster" });
  await sleep(300);
  assert(redOp.view.you.role === "operative", "mid-game setRole is rejected (still operative)");
  assert(redOp.view.you.team === "red", "mid-game team switch is rejected (still red)");
  assert(redOp.view.you.canSeeKey === false, "mid-game role switch cannot reveal the key");
  assert(redOp.view.state.board.every((t) => t.revealed || t.owner === "hidden"), "board still hidden after exploit attempt");
  assert(redOp.errors.length >= 1, "server rejected the exploit with an error toast");
  redOp.errors.length = 0; // expected rejections — clear before the clean-run check

  // Drive the game.
  let guard = 0;
  while (guard++ < 80) {
    const st = redSpy.view.state; // redSpy always has the full key
    if (st.phase === "ended") break;
    const team = st.turn.team;
    const spy = team === "red" ? redSpy : bluSpy;
    const op = team === "red" ? redOp : bluOp;

    if (st.turn.role === "spymaster") {
      const mine = ownTiles(spy.view.state.board, team);
      const n = Math.min(3, Math.max(1, mine.length));
      spy.clue("SIGNAL", n);
      await sleep(220);
    } else {
      // operative guesses its own (known to the same-team spymaster) tiles
      const mine = ownTiles(spy.view.state.board, team);
      let remaining = redSpy.view.state.guessesRemaining;
      for (const idx of mine) {
        if (remaining-- <= 1) break; // keep one buffer, never risk a wrong guess
        op.guess(idx);
        await sleep(180);
        if (redSpy.view.state.phase === "ended") break;
      }
      if (redSpy.view.state.phase !== "ended" && redSpy.view.state.turn.team === team && redSpy.view.state.turn.role === "operative") {
        op.endTurn();
        await sleep(180);
      }
    }
  }

  const end = redSpy.view.state;
  assert(end.phase === "ended", "game reached an end state");
  assert(end.winner === "red" || end.winner === "blue", `a team won (winner=${end.winner})`);
  assert((end.scores[end.winner] ?? 1) === 0, "winner contacted all their agents (score 0)");
  assert(end.clues.length > 0, `clues were logged (${end.clues.length})`);
  const totalGuesses = end.clues.reduce((n, c) => n + c.guesses.length, 0);
  assert(totalGuesses > 0, `guesses were logged (${totalGuesses})`);
  assert(bots.every((b) => b.errors.length === 0), `no error toasts (${bots.flatMap((b) => b.errors).join("; ")})`);

  // sessionWins tally updated
  assert((end.sessionWins[end.winner] ?? 0) >= 1, "session win tally incremented");

  console.log(`▶ winner=${end.winner} clues=${end.clues.length} guesses=${totalGuesses}`);
  bots.forEach((b) => b.close());
  await sleep(150);
  console.log(process.exitCode ? "RESULT: FAIL" : "RESULT: PASS");
}

main().catch((e) => { console.error(e); process.exit(1); });
