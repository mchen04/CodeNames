import { useState } from "react";
import { motion } from "framer-motion";
import { Icon } from "./ui";
import { ThemeBar } from "./SettingsMenu";
import { HowToPlay } from "./HowToPlay";
import { getName, setName as persistName, suggestName, getAvatar, setAvatar as persistAvatar } from "../lib/identity";
import { makeRoomCode, normalizeRoomCode } from "../lib/util";
import { MODE_SUMMARIES, TOTAL_WORDS, WORDPACKS } from "../lib/registry";
import { play, primeAudio } from "../lib/sound";

const HERO_TILES = ["CIPHER", "AGENT", "MAPLE", "ORBIT", "JESTER", "COMET", "VIKING", "PIXEL", "RIVER"];
const TILE_TONE = ["red", "blue", "blue", "neutral", "red", "blue", "assassin", "red", "neutral"] as const;

const AVATAR_CHOICES = ["🦊", "🐼", "🦁", "🐯", "🐸", "🦉", "🐙", "🦄", "🐝", "🐲", "🦅", "🐬"];

export function Home({ onJoin }: { onJoin: (code: string) => void }) {
  const [name, setName] = useState(() => getName() || suggestName());
  const [avatar, setAvatar] = useState(() => getAvatar() || AVATAR_CHOICES[Math.floor(Math.random() * AVATAR_CHOICES.length)]);
  const [joinCode, setJoinCode] = useState("");
  const [showHelp, setShowHelp] = useState(false);

  const commit = () => {
    persistName(name.trim() || suggestName());
    persistAvatar(avatar);
    primeAudio();
  };
  const create = () => {
    commit();
    play("start");
    onJoin(makeRoomCode());
  };
  const join = () => {
    const code = normalizeRoomCode(joinCode);
    if (!code) return;
    commit();
    play("click");
    onJoin(code);
  };

  return (
    <div className="min-h-full">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-xl font-extrabold tracking-tight">Cipher</span>
          <span className="pill ml-1 hidden sm:inline-flex">realtime codenames</span>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-ghost !py-2 text-sm" onClick={() => setShowHelp(true)}>How to play</button>
          <ThemeBar />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 pb-16 pt-6 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pt-12">
        {/* left: pitch */}
        <section className="flex flex-col justify-center">
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl"
          >
            Give a one-word clue.<br />
            <span style={{ color: "var(--accent)" }}>Read your team's mind.</span>
          </motion.h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg" style={{ color: "var(--muted)" }}>
            A clean, modern take on the classic word-association party game. Spin up a room, share the link,
            and play instantly on any device — no account, no download. Built-in chat, a {TOTAL_WORDS.toLocaleString()}-word
            curated bank, and {MODE_SUMMARIES.length} configurable gamemodes (plus your own).
          </p>

          <ul className="mt-6 flex flex-wrap gap-2">
            {[
              { icon: "bolt", t: "Instant & accountless" },
              { icon: "users", t: "Realtime, reconnect-safe" },
              { icon: "chat", t: "Team & all chat" },
              { icon: "sparkle", t: "Custom YAML modes" },
            ].map((f) => (
              <li key={f.t} className="pill !text-[13px]" style={{ color: "var(--ink)" }}>
                <Icon name={f.icon} size={14} /> {f.t}
              </li>
            ))}
          </ul>

          <div className="mt-8 grid grid-cols-3 gap-3 sm:max-w-md">
            <Stat n={MODE_SUMMARIES.length} label="gamemodes" />
            <Stat n={WORDPACKS.length} label="word packs" />
            <Stat n={TOTAL_WORDS} label="curated words" />
          </div>
        </section>

        {/* right: action card + hero board */}
        <section className="flex flex-col gap-6">
          <HeroBoard />
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-semibold" style={{ color: "var(--muted)" }}>
            <Legend color="#ef4444" label="your agents" />
            <Legend color="#3b82f6" label="enemy agents" />
            <Legend color="#cbb89a" label="bystander" />
            <Legend color="#11151f" label="assassin = instant loss" />
          </div>
          <div className="card p-5 sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <button
                className="grid h-12 w-12 place-items-center rounded-full text-2xl transition hover:scale-105"
                style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}
                onClick={() => {
                  const next = AVATAR_CHOICES[(AVATAR_CHOICES.indexOf(avatar) + 1) % AVATAR_CHOICES.length];
                  setAvatar(next);
                  play("click");
                }}
                aria-label="Change avatar"
                title="Tap to change avatar"
              >
                {avatar}
              </button>
              <label className="flex-1">
                <span className="label">Your name</span>
                <input
                  className="input mt-1"
                  value={name}
                  maxLength={18}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && create()}
                  placeholder="Pick a nickname"
                  aria-label="Your name"
                />
              </label>
            </div>

            <button className="btn btn-primary w-full text-base !py-3" onClick={create}>
              <Icon name="sparkle" size={18} /> Create a room
            </button>

            <div className="my-4 flex items-center gap-3 text-xs font-semibold" style={{ color: "var(--faint)" }}>
              <div className="h-px flex-1" style={{ background: "var(--line)" }} /> OR JOIN <div className="h-px flex-1" style={{ background: "var(--line)" }} />
            </div>

            <div className="flex gap-2">
              <input
                className="input"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && join()}
                placeholder="room code, e.g. amber-otter-37"
                aria-label="Room code"
              />
              <button className="btn btn-soft shrink-0" onClick={join} disabled={!joinCode.trim()}>
                Join
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 text-center text-xs sm:px-6" style={{ color: "var(--faint)" }}>
        Built with PartyKit · React · Tailwind — open the same link on two devices to play together.
      </footer>
      <HowToPlay open={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-3 w-4 rounded" style={{ background: color, border: "1px solid rgba(255,255,255,.15)" }} />
      {label}
    </span>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="card !rounded-2xl px-3 py-3 text-center">
      <div className="font-display text-2xl font-extrabold" style={{ color: "var(--accent)" }}>{n.toLocaleString()}</div>
      <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--faint)" }}>{label}</div>
    </div>
  );
}

const TONE_BG: Record<string, string> = {
  red: "#ef4444",
  blue: "#3b82f6",
  neutral: "#cbb89a",
  assassin: "#11151f",
};

function HeroBoard() {
  return (
    <div className="card grid grid-cols-3 gap-2.5 p-3 sm:gap-3 sm:p-4">
      {HERO_TILES.map((w, i) => {
        const tone = TILE_TONE[i];
        const bg = TONE_BG[tone];
        return (
          <motion.div
            key={w}
            initial={{ opacity: 0, scale: 0.9, rotateX: -30 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0 }}
            transition={{ delay: 0.05 * i, type: "spring", stiffness: 260, damping: 22 }}
            className="grid aspect-[5/3] place-items-center rounded-xl text-center text-[11px] font-bold uppercase tracking-wide sm:text-sm"
            style={{ background: bg, color: tone === "neutral" ? "#3a2f1e" : "#fff", boxShadow: "0 3px 10px rgba(0,0,0,.25)" }}
          >
            {w}
          </motion.div>
        );
      })}
    </div>
  );
}

function Logo() {
  return (
    <span className="grid h-9 w-9 grid-cols-2 grid-rows-2 gap-0.5 rounded-lg p-1" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
      <i className="rounded-[3px]" style={{ background: "#ef4444" }} />
      <i className="rounded-[3px]" style={{ background: "#3b82f6" }} />
      <i className="rounded-[3px]" style={{ background: "var(--ink)", opacity: 0.85 }} />
      <i className="rounded-[3px]" style={{ background: "#cbb89a" }} />
    </span>
  );
}
