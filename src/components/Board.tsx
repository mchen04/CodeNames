import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { ClientView, Tile } from "../../shared/types";
import { cx, readableTextColor } from "../lib/util";

// Per-team glyphs so teams are distinguishable WITHOUT relying on hue.
const TEAM_GLYPHS = ["◆", "■", "▲", "●", "✦", "⬢"];

interface OwnerLook {
  bg: string;
  ink: string;
  label: string;
  glyph: string;
}

function ownerLook(owner: string, view: ClientView): OwnerLook | null {
  if (owner === "neutral") return { bg: "#cbb89a", ink: "#3a2f1e", label: "Bystander", glyph: "•" };
  if (owner === "assassin") return { bg: "#11151f", ink: "#ffffff", label: "Assassin", glyph: "☠" };
  const idx = view.state.mode.teams.findIndex((x) => x.id === owner);
  const t = view.state.mode.teams[idx];
  if (t) return { bg: t.color, ink: readableTextColor(t.color), label: t.name, glyph: TEAM_GLYPHS[idx % TEAM_GLYPHS.length] };
  return null;
}

export function Board({
  view,
  selected,
  onActivate,
  canInteract,
}: {
  view: ClientView;
  selected: number | null;
  onActivate: (idx: number) => void;
  canInteract: boolean;
}) {
  const { state } = view;
  const cols = state.mode.board.cols;
  const gridRef = useRef<HTMLDivElement>(null);

  // Roving tabindex: the grid is a single tab stop; arrows move within it.
  const firstInteractive = useMemo(() => {
    if (!canInteract) return -1;
    return state.board.findIndex((t) => !t.revealed);
  }, [canInteract, state.board]);
  const [rovingIdx, setRovingIdx] = useState(firstInteractive);
  // Keep the keyboard tab stop where the user left it; only move it if their
  // tile got revealed or interaction ended (don't yank focus on every reveal).
  useEffect(() => {
    setRovingIdx((idx) => {
      if (!canInteract) return -1;
      if (idx < 0 || state.board[idx]?.revealed) return firstInteractive;
      return idx;
    });
  }, [firstInteractive, canInteract, state.board]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tiles = Array.from(gridRef.current?.querySelectorAll<HTMLButtonElement>("[data-tile]") ?? []);
    const idx = tiles.findIndex((t) => t === document.activeElement);
    if (idx < 0) return;
    let next = idx;
    if (e.key === "ArrowRight") next = Math.min(tiles.length - 1, idx + 1);
    else if (e.key === "ArrowLeft") next = Math.max(0, idx - 1);
    else if (e.key === "ArrowDown") next = Math.min(tiles.length - 1, idx + cols);
    else if (e.key === "ArrowUp") next = Math.max(0, idx - cols);
    else return;
    e.preventDefault();
    tiles[next]?.focus();
  };

  return (
    <div
      ref={gridRef}
      onKeyDown={onKeyDown}
      className="mx-auto grid w-full"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gap: "clamp(5px, 1.1vw, 11px)",
        maxWidth: cols <= 4 ? 560 : cols === 5 ? 720 : 880,
      }}
      role="grid"
      aria-label="Game board"
    >
      {state.board.map((tile, i) => (
        <TileButton
          key={i}
          tile={tile}
          view={view}
          selected={selected === i}
          canInteract={canInteract}
          roving={i === rovingIdx}
          onFocus={() => setRovingIdx(i)}
          onActivate={() => onActivate(i)}
        />
      ))}
    </div>
  );
}

const TILE_MIN = "clamp(46px, 12.5vh, 86px)";
const TILE_FONT = "clamp(11px, 3.2vw, 14px)";

function TileButton({
  tile,
  view,
  selected,
  canInteract,
  roving,
  onFocus,
  onActivate,
}: {
  tile: Tile;
  view: ClientView;
  selected: boolean;
  canInteract: boolean;
  roving: boolean;
  onFocus: () => void;
  onActivate: () => void;
}) {
  const known = tile.owner !== "hidden";
  const look = known ? ownerLook(tile.owner, view) : null;
  const spymasterPeek = !tile.revealed && known;

  let label = `${tile.word}.`;
  if (tile.revealed && look) label += ` ${look.label}, revealed.`;
  else if (spymasterPeek && look) label += ` Key: ${look.label}.`;
  else if (canInteract) label += selected ? " Selected. Activate to confirm your guess." : " Tap to guess.";

  const base =
    "relative grid place-items-center rounded-xl px-1 text-center font-bold uppercase leading-tight transition select-none";
  const fontSize = TILE_FONT;

  // Revealed tile — show the team glyph + word; for colorblind safety the owner
  // is also named via the corner glyph + aria.
  if (tile.revealed && look) {
    return (
      <motion.button
        data-tile
        initial={{ rotateY: 90, opacity: 0.4 }}
        animate={{ rotateY: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
        className={cx(base, "cursor-default")}
        style={{
          background: look.bg,
          color: look.ink,
          minHeight: TILE_MIN,
          fontSize,
          boxShadow: "inset 0 0 0 1px rgba(0,0,0,.14)",
        }}
        aria-label={label}
        disabled
        tabIndex={-1}
      >
        <span className="absolute left-1 top-0.5 text-[11px] font-extrabold opacity-80">{look.glyph}</span>
        {tile.owner === "assassin" && <span className="absolute right-1 top-0.5 text-sm">☠</span>}
        <span className="break-words" style={{ opacity: 0.97 }}>{tile.word}</span>
      </motion.button>
    );
  }

  // Spymaster / ended peek at an un-revealed tile — vivid fill carries identity.
  if (spymasterPeek && look) {
    const isAssassin = tile.owner === "assassin";
    const isNeutral = tile.owner === "neutral";
    const fill = isAssassin
      ? "#11151f"
      : isNeutral
      ? `color-mix(in srgb, ${look.bg} 55%, var(--surface))`
      : `color-mix(in srgb, ${look.bg} 72%, #0b1020)`;
    return (
      <button
        data-tile
        onClick={canInteract ? onActivate : undefined}
        onFocus={onFocus}
        className={cx(base, canInteract ? "cursor-pointer hover:-translate-y-0.5" : "cursor-default", isAssassin && "hatch-mine")}
        style={{
          background: fill,
          color: isAssassin || !isNeutral ? "#fff" : "#3a2f1e",
          minHeight: TILE_MIN,
          fontSize,
          border: `2px solid ${isAssassin ? "var(--danger)" : look.bg}`,
          boxShadow: selected ? "0 0 0 3px var(--accent)" : isAssassin ? "0 0 0 1px var(--danger) inset" : undefined,
        }}
        aria-label={label}
        tabIndex={canInteract ? (roving ? 0 : -1) : -1}
      >
        <span className="absolute left-1 top-0.5 text-[11px] font-extrabold tracking-wide" style={{ color: isNeutral ? "#3a2f1e" : "#fff" }}>
          {look.glyph} {look.label}
        </span>
        {isAssassin && <span className="absolute right-1 top-0.5 text-sm">☠</span>}
        <span className="break-words pt-2.5">{tile.word}</span>
      </button>
    );
  }

  // Hidden tile (operative / spectator)
  return (
    <button
      data-tile
      onClick={canInteract ? onActivate : undefined}
      onFocus={onFocus}
      disabled={!canInteract}
      className={cx(base, canInteract ? "cursor-pointer hover:-translate-y-0.5 active:translate-y-0" : "cursor-default")}
      style={{
        background: "var(--tile-hidden)",
        color: "var(--tile-hidden-ink)",
        minHeight: TILE_MIN,
        fontSize,
        border: selected ? "2px solid var(--accent)" : "1px solid rgba(0,0,0,.08)",
        boxShadow: selected ? "0 0 0 3px var(--accent), 0 6px 16px rgba(0,0,0,.18)" : "0 1px 2px rgba(0,0,0,.06)",
        transform: selected ? "translateY(-2px)" : undefined,
      }}
      aria-label={label}
      aria-pressed={selected}
      tabIndex={canInteract ? (roving ? 0 : -1) : -1}
    >
      <span className="break-words">{tile.word}</span>
      {selected && (
        <span className="absolute -bottom-0 left-0 right-0 rounded-b-xl py-0.5 text-[9px] font-bold" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
          tap again ✓
        </span>
      )}
    </button>
  );
}
