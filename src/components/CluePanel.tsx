import { useState } from "react";
import type { ClientMessage, ClientView } from "../../shared/types";
import { UNLIMITED } from "../../shared/types";
import { Icon } from "./ui";
import { legalClue } from "../../shared/engine";
import { cx } from "../lib/util";
import { play } from "../lib/sound";

type Send = (m: ClientMessage) => void;

export function CluePanel({ view, send }: { view: ClientView; send: Send }) {
  const mode = view.state.mode;
  const [word, setWord] = useState("");
  const [count, setCount] = useState<number>(Math.max(1, mode.clue.minNumber || 1));
  const [error, setError] = useState<string | null>(null);

  const numbers: number[] = [];
  for (let n = Math.max(1, mode.clue.minNumber); n <= Math.min(mode.clue.maxNumber, 9); n++) numbers.push(n);

  const submit = () => {
    const c = mode.clue.requireNumber ? count : 0;
    const check = legalClue(mode, view.state.board, word, c);
    if (!check.ok) {
      // Block the send entirely — show the problem inline rather than round-tripping.
      setError(check.error ?? "Invalid clue.");
      play("wrong");
      return;
    }
    setError(null);
    send({ t: "giveClue", word: check.word!, count: c });
    play("clue");
    setWord("");
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          className="input font-semibold"
          style={error ? { borderColor: "var(--danger)" } : undefined}
          placeholder="One-word clue…"
          value={word}
          maxLength={30}
          onChange={(e) => { setWord(e.target.value); if (error) setError(null); }}
          onKeyDown={(e) => e.key === "Enter" && word.trim() && submit()}
          aria-label="Clue word"
          aria-invalid={!!error}
          autoFocus
        />
        <button className="btn btn-primary shrink-0 !px-4" style={{ minHeight: 44 }} disabled={!word.trim()} onClick={submit}>
          <Icon name="send" size={16} /> Give
        </button>
      </div>
      {error && <p className="text-xs font-semibold" style={{ color: "var(--danger)" }}>{error}</p>}
      {mode.clue.requireNumber ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label mr-1">Number</span>
          {mode.clue.allowZero && <NumChip label="0" active={count === 0} onClick={() => setCount(0)} />}
          {numbers.map((n) => (
            <NumChip key={n} label={String(n)} active={count === n} onClick={() => setCount(n)} />
          ))}
          {mode.clue.allowUnlimited && <NumChip label="∞" active={count === UNLIMITED} onClick={() => setCount(UNLIMITED)} />}
        </div>
      ) : (
        <p className="text-xs" style={{ color: "var(--faint)" }}>Numberless mode — give a single word, no count.</p>
      )}
    </div>
  );
}

function NumChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cx("grid place-items-center rounded-lg text-sm font-bold transition")}
      style={{
        minWidth: 40,
        minHeight: 40,
        ...(active
          ? { background: "var(--accent)", color: "var(--accent-ink)" }
          : { background: "var(--surface-2)", color: "var(--muted)", border: "1px solid var(--line)" }),
      }}
      aria-pressed={active}
      aria-label={label === "∞" ? "unlimited" : label}
    >
      {label}
    </button>
  );
}
