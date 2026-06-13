// Co-op smoke test: drives a Duet-style cooperative mode to completion and
// asserts the cooperative win/budget branch of the engine.
//   node scripts/sim-coop.mjs [host] [mode]
import WebSocket from "ws";

const HOST = process.argv[2] || "127.0.0.1:1998";
const MODE = process.argv[3] || "duet-coop";
const ROOM = `coop-${Date.now().toString(36)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Bot {
  constructor(name) {
    this.name = name;
    this.cid = `${name}-${Math.random().toString(36).slice(2)}`;
    this.view = null;
    this.errors = [];
    this.ws = new WebSocket(`ws://${HOST}/parties/main/${ROOM}?cid=${this.cid}&name=${name}`);
    this.ready = new Promise((res, rej) => { this.ws.on("open", res); this.ws.on("error", rej); });
    this.ws.on("message", (d) => { const m = JSON.parse(d.toString()); if (m.t === "view") this.view = m.view; else if (m.t === "toast" && m.kind === "error") this.errors.push(m.text); });
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  close() { this.ws.close(); }
}

const assert = (c, m) => { if (!c) { console.error("❌", m); process.exitCode = 1; } else console.log("  ✓", m); };
const own = (board, team) => { const o = []; board.forEach((t, i) => { if (!t.revealed && t.owner === team) o.push(i); }); return o; };

async function main() {
  console.log(`▶ co-op room=${ROOM} mode=${MODE}`);
  const spy = new Bot("Spy");
  const op = new Bot("Op");
  await Promise.all([spy.ready, op.ready]);
  spy.send({ t: "hello", name: "Spy" }); op.send({ t: "hello", name: "Op" });
  await sleep(250);
  spy.send({ t: "setMode", modeId: MODE });
  await sleep(250);
  const team = spy.view.state.mode.teams[0].id;
  assert(spy.view.state.mode.win.cooperative, "mode is cooperative");
  spy.send({ t: "joinTeam", team, role: "spymaster" });
  op.send({ t: "joinTeam", team, role: "operative" });
  await sleep(300);
  const host = spy.view?.you.isHost ? spy : op;
  host.send({ t: "startGame" });
  await sleep(400);
  assert(spy.view.state.phase === "playing", "co-op game started");

  let guard = 0;
  while (guard++ < 60) {
    const st = spy.view.state;
    if (st.phase === "ended") break;
    if (st.turn.role === "spymaster") {
      const mine = own(spy.view.state.board, team);
      spy.send({ t: "giveClue", word: "LINK", count: Math.min(3, Math.max(1, mine.length)) });
      await sleep(220);
    } else {
      const mine = own(spy.view.state.board, team);
      let rem = spy.view.state.guessesRemaining;
      for (const idx of mine) {
        if (rem-- <= 1) break;
        op.send({ t: "guess", index: idx });
        await sleep(170);
        if (spy.view.state.phase === "ended") break;
      }
      if (spy.view.state.phase !== "ended" && spy.view.state.turn.role === "operative") {
        op.send({ t: "endTurn" });
        await sleep(170);
      }
    }
  }

  const end = spy.view.state;
  assert(end.phase === "ended", "co-op game ended");
  assert(end.winner === "coop" || end.winner === null, `co-op resolved (winner=${end.winner}, reason="${end.endReason}")`);
  assert([spy, op].every((b) => b.errors.length === 0), `no error toasts (${[spy, op].flatMap((b) => b.errors).join("; ")})`);
  console.log(`▶ result: ${end.winner === "coop" ? "MISSION WIN" : "mission failed"} — ${end.endReason}`);
  spy.close(); op.close();
  await sleep(150);
  console.log(process.exitCode ? "RESULT: FAIL" : "RESULT: PASS");
}
main().catch((e) => { console.error(e); process.exit(1); });
