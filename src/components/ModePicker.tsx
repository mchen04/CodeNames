import { useState } from "react";
import yaml from "js-yaml";
import type { ClientMessage, ClientView } from "../../shared/types";
import { Modal, Icon, Segmented } from "./ui";
import { validateGamemode } from "../../shared/gamemode";
import { getMode } from "../lib/registry";
import { cx } from "../lib/util";
import { play } from "../lib/sound";

type Send = (m: ClientMessage) => void;

const TEMPLATE = `# A Cipher custom gamemode. Tweak anything and Load it.
id: my-mode
name: My Mode
emoji: "✨"
tagline: A custom twist on Codenames.
description: Describe how your mode plays and why it's fun.
tags: [custom]
difficulty: standard          # chill | casual | standard | spicy | expert
players: { min: 4, recommended: "4-8" }
board: { rows: 5, cols: 5 }   # rows*cols must equal the sum below
teams:
  - { id: red,  name: Red,  color: "#ef4444" }
  - { id: blue, name: Blue, color: "#3b82f6" }
distribution:                 # perTeam*teams + firstTeamBonus + neutral + assassins == rows*cols
  perTeam: 8
  firstTeamBonus: 1
  neutral: 7
  assassins: 1
clue:
  allowZero: true
  allowUnlimited: true
  requireNumber: true         # false = numberless / hardcore clues
  minNumber: 0
  maxNumber: 9
  forbidBoardWords: true
turn:
  guessRule: clue_plus_one    # clue_plus_one | exact | unlimited | single
  endTurnAllowed: true
timers:
  enabled: false
  spymasterSeconds: 0
  operativeSeconds: 0
win:
  assassinEndsGame: true
  cooperative: false          # true = one team vs the board
  coopClueBudget: 0
mechanics:
  suddenDeath: false
  revealOnNeutralEndsTurn: true
  spymasterSeesTimer: true
defaults:
  packs: [classic, simple, tricky]
`;

export function ModePicker({ view, send, onClose }: { view: ClientView; send: Send; onClose: () => void }) {
  const [tab, setTab] = useState<"browse" | "custom">("browse");
  const current = view.state.modeId;

  return (
    <Modal open onClose={onClose} wide title="Choose a gamemode">
      <div className="mb-4 flex items-center justify-between">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[{ value: "browse", label: `Browse (${view.modes.length})` }, { value: "custom", label: "Custom YAML" }]}
        />
      </div>
      {tab === "browse" ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {view.modes.map((m) => {
            const active = m.id === current;
            return (
              <button
                key={m.id}
                onClick={() => { send({ t: "setMode", modeId: m.id }); play("click"); onClose(); }}
                className={cx("card flex items-start gap-3 p-3 text-left transition hover:-translate-y-0.5")}
                style={active ? { borderColor: "var(--accent)", boxShadow: "0 0 0 2px var(--accent) inset" } : undefined}
              >
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
                  {m.emoji}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display font-bold">{m.name}</span>
                    {active && <Icon name="check" size={15} className="text-[var(--accent)]" />}
                  </div>
                  <p className="line-clamp-2 text-xs" style={{ color: "var(--muted)" }}>{m.tagline}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span className="pill !py-0.5 capitalize">{m.difficulty}</span>
                    <span className="pill !py-0.5">{m.board.rows}×{m.board.cols}</span>
                    <span className="pill !py-0.5">{m.cooperative ? "co-op" : `${m.teams} teams`}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <CustomTab view={view} send={send} onClose={onClose} />
      )}
    </Modal>
  );
}

function CustomTab({ view, send, onClose }: { view: ClientView; send: Send; onClose: () => void }) {
  const [text, setText] = useState(TEMPLATE);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const loadCurrent = () => {
    const m = getMode(view.state.modeId) ?? view.state.mode;
    // Strip the runtime-only flags so the dumped YAML is clean source.
    const raw: Record<string, unknown> = { ...m };
    delete raw.builtin;
    delete raw.custom;
    setText(yaml.dump(raw, { lineWidth: 100 }));
    setErrors([]); setWarnings([]);
  };

  const apply = () => {
    let parsed: unknown;
    try {
      parsed = yaml.load(text);
    } catch (e) {
      setErrors([`YAML parse error: ${e instanceof Error ? e.message : String(e)}`]);
      return;
    }
    const res = validateGamemode(parsed, { custom: true });
    setWarnings(res.warnings);
    if (!res.ok || !res.mode) {
      setErrors(res.errors);
      return;
    }
    setErrors([]);
    send({ t: "setCustomMode", mode: res.mode });
    play("start");
    onClose();
  };

  return (
    <div>
      <p className="mb-2 text-sm" style={{ color: "var(--muted)" }}>
        Define a mode in YAML — board size, teams, agent/assassin counts, timers, clue rules and win conditions are all configurable.
        The tile distribution must exactly fill the board.
      </p>
      <div className="mb-2 flex flex-wrap gap-2">
        <button className="btn btn-soft !py-1.5 text-xs" onClick={() => { setText(TEMPLATE); setErrors([]); setWarnings([]); }}>Reset template</button>
        <button className="btn btn-soft !py-1.5 text-xs" onClick={loadCurrent}>Load current mode</button>
        <button className="btn btn-soft !py-1.5 text-xs" onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { /* */ } }}>
          <Icon name="copy" size={13} /> Copy
        </button>
      </div>
      <textarea
        className="input font-mono !text-xs"
        style={{ minHeight: 260, resize: "vertical", whiteSpace: "pre" }}
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Custom gamemode YAML"
      />
      {errors.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-xl p-2.5 text-xs" style={{ background: "color-mix(in srgb, var(--danger) 12%, transparent)", color: "var(--danger)" }}>
          {errors.map((e, i) => <li key={i}>• {e}</li>)}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs" style={{ color: "var(--faint)" }}>
          {warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}
        </ul>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={apply}><Icon name="check" size={16} /> Load mode</button>
      </div>
    </div>
  );
}
