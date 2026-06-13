import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { ClientMessage, ClientView } from "../../shared/types";
import { UNLIMITED } from "../../shared/types";
import { Board } from "./Board";
import { CluePanel } from "./CluePanel";
import { Chat } from "./Chat";
import { PlayerList } from "./PlayerList";
import { EndOverlay } from "./EndOverlay";
import { HowToPlay } from "./HowToPlay";
import { Icon, Modal } from "./ui";
import { readableTextColor } from "../lib/util";
import { play } from "../lib/sound";

type Send = (m: ClientMessage) => void;

function useCountdown(endsAt: number | null, offset: number): number | null {
  const [, force] = useState(0);
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => force((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return null;
  return Math.max(0, Math.round((endsAt - (Date.now() + offset)) / 1000));
}

export function GameView({ view, send }: { view: ClientView; send: Send }) {
  const { state } = view;
  const me = state.players[view.you.id];
  const turn = state.turn;
  const isActiveSpymaster = state.phase === "playing" && turn.role === "spymaster" && me?.team === turn.team && me?.role === "spymaster";
  const canGuess = state.phase === "playing" && turn.role === "operative" && me?.team === turn.team && me?.role !== "spymaster";

  const [selected, setSelected] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | "chat" | "players">(null);
  const [showHelp, setShowHelp] = useState(false);
  const offset = view.serverNow - Date.now();
  const secondsLeft = useCountdown(state.timer.endsAt, offset);

  useEffect(() => {
    setSelected(null);
  }, [canGuess, state.currentClue?.id, state.phase]);

  const onActivate = (idx: number) => {
    if (!canGuess) return;
    if (state.settings.confirmReveal) {
      if (selected === idx) {
        send({ t: "guess", index: idx });
        setSelected(null);
      } else {
        setSelected(idx);
        play("click");
      }
    } else {
      send({ t: "guess", index: idx });
    }
  };

  return (
    <div className="grid h-full min-h-0 lg:grid-cols-[1fr_340px]">
      {/* main column */}
      <section className="flex min-h-0 flex-col">
        <StatusBar view={view} secondsLeft={secondsLeft} onHelp={() => setShowHelp(true)} />

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-2 py-3 sm:px-4">
          <Board view={view} selected={selected} onActivate={onActivate} canInteract={canGuess} />
        </div>

        <ActionBar
          view={view}
          send={send}
          isActiveSpymaster={isActiveSpymaster}
          canGuess={canGuess}
          selected={selected}
          onConfirm={() => selected != null && (send({ t: "guess", index: selected }), setSelected(null))}
          onCancelSelect={() => setSelected(null)}
          onOpenSheet={setSheet}
        />
      </section>

      {/* desktop side panel */}
      <aside className="hidden min-h-0 flex-col border-l lg:flex" style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--surface) 55%, transparent)" }}>
        <div className="max-h-[42%] overflow-y-auto border-b" style={{ borderColor: "var(--line)" }}>
          <PlayerList view={view} />
        </div>
        <div className="min-h-0 flex-1">
          <Chat view={view} send={send} />
        </div>
      </aside>

      {/* mobile sheets */}
      <Modal open={sheet === "chat"} onClose={() => setSheet(null)} title="Chat">
        <div className="h-[60vh]">
          <Chat view={view} send={send} />
        </div>
      </Modal>
      <Modal open={sheet === "players"} onClose={() => setSheet(null)} title="Players">
        <PlayerList view={view} />
      </Modal>
      <HowToPlay open={showHelp} onClose={() => setShowHelp(false)} />

      <AnimatePresence>{state.phase === "ended" && <EndOverlay view={view} send={send} />}</AnimatePresence>
    </div>
  );
}

function StatusBar({ view, secondsLeft, onHelp }: { view: ClientView; secondsLeft: number | null; onHelp: () => void }) {
  const { state } = view;
  const turn = state.turn;
  const clue = state.currentClue;
  const activeTeam = state.mode.teams.find((t) => t.id === turn.team);
  const me = state.players[view.you.id];
  const myTurn = me?.team === turn.team;
  const guessesLeft = state.guessesRemaining > 90 ? "∞" : state.guessesRemaining;

  let line = "";
  if (turn.role === "spymaster") {
    line = myTurn && me?.role === "spymaster" ? "Your move — give a clue" : `${activeTeam?.name} spymaster is thinking…`;
  } else {
    line = myTurn && me?.role !== "spymaster" ? "Your team is guessing" : `${activeTeam?.name} is guessing`;
  }

  return (
    <div className="flex items-center gap-2 border-b px-2 py-2 sm:px-4" style={{ borderColor: "var(--line)" }}>
      {/* scores — agents remaining to contact */}
      <div className="flex items-center gap-1.5">
        {state.mode.teams.map((t) => (
          <span
            key={t.id}
            title={`${t.name}: ${state.scores[t.id] ?? 0} agents left to contact`}
            aria-label={`${t.name}: ${state.scores[t.id] ?? 0} agents left`}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-extrabold tabular-nums"
            style={{ background: turn.team === t.id ? t.color : `${t.color}22`, color: turn.team === t.id ? readableTextColor(t.color) : t.color, border: `1px solid ${t.color}55` }}
          >
            {state.scores[t.id] ?? 0}
          </span>
        ))}
        {state.mode.win.cooperative && <span className="pill" title="Clues left">🕯 {state.coopCluesLeft}</span>}
      </div>

      {/* turn + active clue (shown to BOTH roles so the spymaster watches it land) */}
      <div className="min-w-0 flex-1 text-center">
        {clue && turn.role === "operative" ? (
          <div className="truncate">
            <span className="font-display text-base font-extrabold sm:text-lg" style={{ color: activeTeam?.color }}>“{clue.word}”</span>
            <span className="ml-1 font-bold" style={{ color: "var(--muted)" }}>{clue.count === UNLIMITED ? "∞" : clue.count}</span>
            <span className="ml-2 rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums" style={{ background: "var(--surface-2)", color: "var(--ink)", border: "1px solid var(--line)" }}>
              {guessesLeft} left
            </span>
          </div>
        ) : (
          <div className="truncate text-sm font-semibold" style={{ color: "var(--muted)" }}>{line}</div>
        )}
      </div>

      {/* timer + help */}
      <div className="flex items-center justify-end gap-1.5">
        {secondsLeft != null && (
          <span className="pill tabular-nums" style={secondsLeft <= 10 ? { color: "var(--danger)", borderColor: "var(--danger)" } : undefined}>
            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
          </span>
        )}
        <button onClick={onHelp} aria-label="How to play" title="How to play" className="grid h-8 w-8 place-items-center rounded-full text-sm font-bold" style={{ background: "var(--surface-2)", border: "1px solid var(--line)", color: "var(--muted)" }}>
          ?
        </button>
      </div>
    </div>
  );
}

function ActionBar({
  view,
  send,
  isActiveSpymaster,
  canGuess,
  selected,
  onConfirm,
  onCancelSelect,
  onOpenSheet,
}: {
  view: ClientView;
  send: Send;
  isActiveSpymaster: boolean;
  canGuess: boolean;
  selected: number | null;
  onConfirm: () => void;
  onCancelSelect: () => void;
  onOpenSheet: (s: "chat" | "players") => void;
}) {
  const { state } = view;
  const me = state.players[view.you.id];
  const clue = state.currentClue;
  const selectedWord = selected != null ? state.board[selected]?.word : null;
  const guessesLeft = state.guessesRemaining > 90 ? "∞" : state.guessesRemaining;
  // spymaster watching their own clue being guessed
  const myClueLive = me?.role === "spymaster" && clue && clue.team === me.team && state.turn.role === "operative";

  return (
    <div className="border-t px-2 py-2.5 sm:px-4" style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--surface) 80%, transparent)", paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}>
      <div className="flex items-stretch gap-2">
        {/* mobile panel buttons */}
        <div className="flex shrink-0 gap-1.5 lg:hidden">
          <button className="btn btn-soft grid place-items-center !p-0" style={{ minWidth: 44, minHeight: 44 }} onClick={() => onOpenSheet("players")} aria-label="Players">
            <Icon name="users" size={18} />
          </button>
          <button className="btn btn-soft grid place-items-center !p-0" style={{ minWidth: 44, minHeight: 44 }} onClick={() => onOpenSheet("chat")} aria-label="Chat">
            <Icon name="chat" size={18} />
          </button>
        </div>

        {/* contextual action */}
        <div className="min-w-0 flex-1">
          {isActiveSpymaster ? (
            <CluePanel view={view} send={send} />
          ) : canGuess ? (
            <div className="flex items-center gap-2">
              {selected != null ? (
                <>
                  <button className="btn btn-soft shrink-0 !py-2.5" style={{ minWidth: 44 }} onClick={onCancelSelect} aria-label="Cancel selection">
                    <Icon name="close" size={16} />
                  </button>
                  <button className="btn btn-primary flex-1 !py-2.5" onClick={onConfirm}>
                    <Icon name="check" size={17} /> Confirm “{selectedWord}”
                  </button>
                </>
              ) : (
                <div className="flex-1 truncate rounded-xl px-3 py-2.5 text-sm font-semibold" style={{ background: "var(--surface-2)", border: "1px solid var(--line)", color: "var(--ink)" }}>
                  {state.settings.confirmReveal ? "Tap a tile, then confirm" : "Tap a tile to guess"} · {guessesLeft} left
                </div>
              )}
              {state.mode.turn.endTurnAllowed && (
                <button className="btn btn-ghost shrink-0 !py-2.5" onClick={() => { send({ t: "endTurn" }); play("turn"); }}>
                  <Icon name="flag" size={16} /> <span className="hidden sm:inline">End turn</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex h-full items-center truncate rounded-xl px-3 py-2.5 text-sm font-medium" style={{ background: "var(--surface-2)", border: "1px solid var(--line)", color: "var(--muted)" }}>
              <WaitingHint view={view} myClueLive={!!myClueLive} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// The contextual "what's happening / what to do" line shown when it's not your
// move — a flat lookup instead of a deep ternary.
function WaitingHint({ view, myClueLive }: { view: ClientView; myClueLive: boolean }) {
  const { state } = view;
  const me = state.players[view.you.id];
  const clue = state.currentClue;
  const guessesLeft = state.guessesRemaining > 90 ? "∞" : state.guessesRemaining;

  if (myClueLive && clue) {
    return (
      <span>
        Your clue <b style={{ color: "var(--ink)" }}>“{clue.word}” {clue.count === UNLIMITED ? "∞" : clue.count}</b> — watching… <b style={{ color: "var(--ink)" }}>{guessesLeft} left</b>
      </span>
    );
  }
  if (!me?.team) return <>👀 You're spectating.</>;
  if (me.role === "spymaster") {
    return <>{me.team !== state.turn.team ? "Sit tight — the other team is up." : "Your operatives are guessing your clue."}</>;
  }
  return <>Waiting for the spymaster's clue…</>;
}
