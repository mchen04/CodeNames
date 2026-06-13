import { useState } from "react";
import { motion } from "framer-motion";
import type { ClientMessage, ClientView } from "../../shared/types";
import type { GameEvent } from "../lib/party";
import { Icon } from "./ui";
import { usePrefs } from "../lib/prefs";
import { readableTextColor } from "../lib/util";

type Send = (m: ClientMessage) => void;

export function EndOverlay({ view, send, event }: { view: ClientView; send: Send; event: GameEvent | null }) {
  void event;
  const { state } = view;
  const [hidden, setHidden] = useState(false);
  const prefs = usePrefs();
  const isHost = view.you.isHost;

  const winnerTeam = state.winner && state.winner !== "coop" ? state.mode.teams.find((t) => t.id === state.winner) : null;
  const isWin = !!state.winner;
  const myTeamWon = winnerTeam && view.you.team === winnerTeam.id;

  const bestOf = state.settings.bestOf;
  const needed = Math.ceil((bestOf + 1) / 2);
  const seriesOver = bestOf > 1 && Object.values(state.sessionWins).some((w) => w >= needed);

  if (hidden) {
    return (
      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="btn btn-primary fixed bottom-20 left-1/2 z-40 -translate-x-1/2 shadow-pop lg:bottom-6"
        onClick={() => setHidden(false)}
      >
        <Icon name="sparkle" size={16} /> Results
      </motion.button>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-40 grid place-items-center p-3">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setHidden(true)} />
      {isWin && winnerTeam && prefs.motion === "on" && <Confetti colors={[winnerTeam.color, "#ffffff", "var(--accent)"]} />}

      <motion.div
        initial={{ scale: 0.92, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 280, damping: 26 }}
        className="card relative w-full max-w-md overflow-hidden p-6 text-center"
      >
        <div
          className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl text-3xl"
          style={{ background: winnerTeam ? winnerTeam.color : state.winner === "coop" ? "var(--good)" : "#11151f", color: winnerTeam ? readableTextColor(winnerTeam.color) : "#fff" }}
        >
          {state.winner === "coop" ? "🎉" : winnerTeam ? "🏆" : "☠"}
        </div>

        <h2 className="font-display text-2xl font-extrabold">
          {winnerTeam ? `${winnerTeam.name} wins!` : state.winner === "coop" ? "Mission accomplished!" : "Game over"}
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          {state.winner === "coop"
            ? "Beautifully done — you read each other's minds. "
            : myTeamWon
            ? "Your team takes it! "
            : ""}
          {state.endReason}
        </p>

        {/* series scoreboard */}
        <div className="mt-4 flex items-center justify-center gap-3">
          {state.mode.teams.map((t) => (
            <div key={t.id} className="flex flex-col items-center">
              <span className="text-2xl font-extrabold tabular-nums" style={{ color: t.color }}>{state.sessionWins[t.id] ?? 0}</span>
              <span className="text-[11px] font-semibold uppercase" style={{ color: "var(--faint)" }}>{t.name}</span>
            </div>
          ))}
        </div>
        {bestOf > 1 && (
          <p className="mt-1 text-xs font-semibold" style={{ color: "var(--faint)" }}>
            Best of {bestOf}{seriesOver ? " — series decided!" : ` · first to ${needed}`}
          </p>
        )}

        <div className="mt-5 space-y-2">
          {isHost ? (
            <>
              <button className="btn btn-primary w-full !py-3" onClick={() => send({ t: "rematch" })}>
                <Icon name="bolt" size={17} /> Rematch (same teams)
              </button>
              <div className="flex gap-2">
                <button className="btn btn-soft flex-1" onClick={() => send({ t: "newGame" })}>New game</button>
                <button className="btn btn-ghost flex-1" onClick={() => send({ t: "backToLobby" })}>Back to lobby</button>
              </div>
            </>
          ) : (
            <p className="text-sm" style={{ color: "var(--muted)" }}>Waiting for the host to start the next round…</p>
          )}
          <button className="btn btn-ghost w-full !py-2 text-sm" onClick={() => setHidden(true)}>
            <Icon name="eye" size={15} /> View the revealed board
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Confetti({ colors }: { colors: string[] }) {
  const pieces = Array.from({ length: 70 }, (_, i) => i);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((i) => {
        const left = Math.random() * 100;
        const delay = Math.random() * 0.5;
        const dur = 1.6 + Math.random() * 1.4;
        const color = colors[i % colors.length];
        const size = 6 + Math.random() * 8;
        return (
          <motion.span
            key={i}
            initial={{ y: -40, x: 0, opacity: 1, rotate: 0 }}
            animate={{ y: "110vh", rotate: 360 + Math.random() * 360, x: (Math.random() - 0.5) * 160 }}
            transition={{ duration: dur, delay, ease: "easeIn" }}
            className="absolute top-0 rounded-sm"
            style={{ left: `${left}%`, width: size, height: size * 0.6, background: color }}
          />
        );
      })}
    </div>
  );
}
