import { Modal } from "./ui";

const SWATCHES = [
  { bg: "#ef4444", glyph: "◆", title: "Your agents", body: "Tiles your team must contact. Find all of them to win." },
  { bg: "#3b82f6", glyph: "■", title: "Enemy agents", body: "The other team's tiles. Guess one and you hand them a point." },
  { bg: "#cbb89a", glyph: "•", title: "Bystander", body: "Innocent. No penalty, but your turn ends.", ink: "#3a2f1e" },
  { bg: "#11151f", glyph: "☠", title: "Assassin", body: "Never touch it — guessing the assassin loses the game instantly." },
];

export function HowToPlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="How to play" wide>
      <div className="space-y-5 text-sm" style={{ color: "var(--muted)" }}>
        <p>
          <b style={{ color: "var(--ink)" }}>Goal.</b> Two teams race to contact all of their secret agents first. Each team has a{" "}
          <b style={{ color: "var(--ink)" }}>Spymaster</b> who sees the colour key, and{" "}
          <b style={{ color: "var(--ink)" }}>Operatives</b> who guess.
        </p>
        <ol className="space-y-2">
          <li><b style={{ color: "var(--ink)" }}>1.</b> The spymaster gives a <b style={{ color: "var(--ink)" }}>one-word clue + a number</b> — the number is how many tiles relate to that clue (e.g. <i>“OCEAN 2”</i>).</li>
          <li><b style={{ color: "var(--ink)" }}>2.</b> The operatives discuss and tap tiles. A correct agent lets them keep going (up to the number + 1).</li>
          <li><b style={{ color: "var(--ink)" }}>3.</b> A wrong guess — bystander, enemy agent, or the assassin — ends the turn (or the game).</li>
          <li><b style={{ color: "var(--ink)" }}>4.</b> First team to contact <b style={{ color: "var(--ink)" }}>all</b> their agents wins.</li>
        </ol>
        <div>
          <div className="label mb-2">The tiles</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {SWATCHES.map((s) => (
              <div key={s.title} className="flex items-center gap-3 rounded-xl p-2" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
                <span className="grid h-10 w-12 shrink-0 place-items-center rounded-lg text-base font-extrabold" style={{ background: s.bg, color: s.ink ?? "#fff" }}>
                  {s.glyph}
                </span>
                <div>
                  <div className="font-bold" style={{ color: "var(--ink)" }}>{s.title}</div>
                  <div className="text-xs">{s.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs" style={{ color: "var(--faint)" }}>
          Tiles always show a glyph + label as well as colour, so the board reads clearly for everyone. Spymasters: speak only the clue and number — no extra hints!
        </p>
      </div>
    </Modal>
  );
}
