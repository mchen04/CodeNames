// Seats 3 bots into an existing room and auto-plays everything EXCEPT the Red
// spymaster (that's you, in the browser). Lets a human drive one seat while the
// rest of a 2-team Classic game plays itself — handy for live UI screenshots.
//   node scripts/fill-room.mjs <room> [host]
import WebSocket from "ws";

const ROOM = process.argv[2];
const HOST = process.argv[3] || "127.0.0.1:1998";
if (!ROOM) { console.error("usage: node scripts/fill-room.mjs <room> [host]"); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Bot {
  constructor(name) {
    this.name = name;
    this.view = null;
    this.ws = new WebSocket(`ws://${HOST}/parties/main/${ROOM}?cid=${name}-${Math.random().toString(36).slice(2)}&name=${name}`);
    this.ready = new Promise((res, rej) => { this.ws.on("open", res); this.ws.on("error", rej); });
    this.ws.on("message", (d) => { const m = JSON.parse(d.toString()); if (m.t === "view") this.view = m.view; });
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
}

const own = (board, team) => { const o = []; board.forEach((t, i) => { if (!t.revealed && t.owner === team) o.push(i); }); return o; };

async function main() {
  const redOp = new Bot("Robo-Red");
  const bluSpy = new Bot("Robo-BlueSpy");
  const bluOp = new Bot("Robo-BlueOp");
  const bots = [redOp, bluSpy, bluOp];
  await Promise.all(bots.map((b) => b.ready));
  bots.forEach((b) => b.send({ t: "hello", name: b.name, avatar: "🤖" }));
  await sleep(300);
  redOp.send({ t: "joinTeam", team: "red", role: "operative" });
  bluSpy.send({ t: "joinTeam", team: "blue", role: "spymaster" });
  bluOp.send({ t: "joinTeam", team: "blue", role: "operative" });
  console.log(`bots seated in ${ROOM}: Red operative + Blue spymaster/operative. Waiting for host to start…`);

  // bluSpy sees the FULL key (both teams), so it can also tell Red's operative
  // which tiles to pick once you (Red spymaster) give a clue in the browser.
  while (true) {
    await sleep(700);
    const st = bluSpy.view?.state;
    if (!st || st.phase !== "playing") continue;
    const team = st.turn.team;
    if (st.turn.role === "spymaster") {
      if (team === "blue") {
        const mine = own(bluSpy.view.state.board, "blue");
        bluSpy.send({ t: "giveClue", word: "AZURE", count: Math.min(2, Math.max(1, mine.length)) });
      }
      // red spymaster = human in browser; do nothing
    } else {
      const op = team === "red" ? redOp : bluOp;
      const mine = own(bluSpy.view.state.board, team);
      let rem = st.guessesRemaining;
      for (const idx of mine) {
        if (rem-- <= 1) break;
        op.send({ t: "guess", index: idx });
        await sleep(550);
        if (bluSpy.view.state.phase === "ended") break;
      }
      if (bluSpy.view.state.phase === "playing" && bluSpy.view.state.turn.team === team && bluSpy.view.state.turn.role === "operative") {
        op.send({ t: "endTurn" });
      }
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
