import { useEffect, useRef, useState } from "react";
import { usePartyGame, type ConnStatus } from "../lib/party";
import { Toaster, Icon, CopyButton } from "./ui";
import { ThemeBar } from "./SettingsMenu";
import { Lobby } from "./Lobby";
import { GameView } from "./GameView";
import { getName, getAvatar, setName as persistName, setAvatar as persistAvatar, suggestName } from "../lib/identity";
import { play, primeAudio } from "../lib/sound";
import { roomPath } from "../lib/util";
import { AVATAR_CHOICES } from "../lib/constants";

export function Room({ code, onLeave }: { code: string; onLeave: () => void }) {
  const [joined, setJoined] = useState(() => !!getName());
  if (!joined) return <JoinGate code={code} onJoin={() => setJoined(true)} onLeave={onLeave} />;
  return <RoomInner code={code} onLeave={onLeave} />;
}

function JoinGate({ code, onJoin, onLeave }: { code: string; onJoin: () => void; onLeave: () => void }) {
  const [name, setName] = useState(() => getName() || suggestName());
  const [avatar, setAvatar] = useState(() => getAvatar() || AVATAR_CHOICES[Math.floor(Math.random() * AVATAR_CHOICES.length)]);
  const go = () => {
    persistName(name.trim() || suggestName());
    persistAvatar(avatar);
    primeAudio();
    onJoin();
  };
  return (
    <div className="grid min-h-full place-items-center p-4">
      <div className="card w-full max-w-sm p-6 animate-pop-in">
        <button className="btn btn-ghost mb-4 !px-2 !py-1 text-sm" onClick={onLeave}>
          <Icon name="back" size={16} /> Home
        </button>
        <h1 className="font-display text-2xl font-extrabold">Join room</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          You're joining <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>{code}</span>.
        </p>
        <div className="mt-5 flex items-center gap-3">
          <button
            className="grid h-12 w-12 place-items-center rounded-full text-2xl"
            style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}
            onClick={() => setAvatar(AVATAR_CHOICES[(AVATAR_CHOICES.indexOf(avatar) + 1) % AVATAR_CHOICES.length])}
            aria-label="Change avatar"
          >
            {avatar}
          </button>
          <label className="flex-1">
            <span className="label">Your name</span>
            <input className="input mt-1" value={name} maxLength={18} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} aria-label="Your name" autoFocus />
          </label>
        </div>
        <button className="btn btn-primary mt-5 w-full !py-3" onClick={go}>Enter room</button>
      </div>
    </div>
  );
}

function RoomInner({ code, onLeave }: { code: string; onLeave: () => void }) {
  const api = usePartyGame(code, getName() || suggestName(), getAvatar() || "🦊");
  const { view, status, stalled, host, event, toasts, dismissToast, send } = api;
  const lastSeq = useRef(0);

  // Play a sound + light haptic for each new game event.
  useEffect(() => {
    if (!event || event.seq === lastSeq.current) return;
    lastSeq.current = event.seq;
    play(event.kind as Parameters<typeof play>[0]);
    if (event.kind === "assassin" || event.kind === "win" || event.kind === "lose") {
      navigator.vibrate?.(event.kind === "win" ? [40, 30, 40] : 120);
    }
  }, [event]);

  const shareUrl = typeof location !== "undefined" ? location.origin + roomPath(code) : code;

  return (
    <div className="flex h-[100dvh] flex-col">
      <Header code={code} shareUrl={shareUrl} status={status} onLeave={onLeave} />
      <main className="min-h-0 flex-1">
        {!view ? (
          <Loading status={status} stalled={stalled} host={host} />
        ) : view.state.phase === "lobby" ? (
          <Lobby view={view} send={send} shareUrl={shareUrl} />
        ) : (
          <GameView view={view} send={send} />
        )}
      </main>
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function Header({ code, shareUrl, status, onLeave }: { code: string; shareUrl: string; status: ConnStatus; onLeave: () => void }) {
  return (
    <header className="flex items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-4" style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--surface) 70%, transparent)" }}>
      <div className="flex min-w-0 items-center gap-2">
        <button className="btn btn-ghost !px-2 !py-1.5" onClick={onLeave} aria-label="Leave room">
          <Icon name="back" size={18} />
        </button>
        <div className="grid h-8 w-8 shrink-0 grid-cols-2 grid-rows-2 gap-0.5 rounded-md p-1" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
          <i className="rounded-[2px]" style={{ background: "#ef4444" }} />
          <i className="rounded-[2px]" style={{ background: "#3b82f6" }} />
          <i className="rounded-[2px]" style={{ background: "var(--ink)", opacity: 0.85 }} />
          <i className="rounded-[2px]" style={{ background: "#cbb89a" }} />
        </div>
        <div className="min-w-0">
          <div className="truncate font-mono text-sm font-bold leading-tight">{code}</div>
          <ConnDot status={status} />
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <CopyButton text={shareUrl} label="Invite" className="!px-2.5 !py-1.5 text-xs sm:text-sm" />
        <ThemeBar compact />
      </div>
    </header>
  );
}

function ConnDot({ status }: { status: ConnStatus }) {
  const map = {
    online: { c: "var(--good)", t: "connected" },
    connecting: { c: "var(--accent)", t: "connecting…" },
    reconnecting: { c: "var(--danger)", t: "reconnecting…" },
  } as const;
  const s = map[status];
  return (
    <span className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: "var(--faint)" }}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.c, boxShadow: status === "online" ? `0 0 0 3px ${s.c}22` : "none" }} />
      {s.t}
    </span>
  );
}

function Loading({ status, stalled, host }: { status: ConnStatus; stalled: boolean; host: string }) {
  if (stalled) {
    return (
      <div className="grid h-full place-items-center p-6">
        <div className="card max-w-md p-6 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl text-2xl" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>📡</div>
          <h2 className="font-display text-lg font-bold">Can't reach the realtime server</h2>
          <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
            The game backend at <span className="font-mono text-xs">{host}</span> isn't responding. The lobby and gameplay
            need the PartyKit server running.
          </p>
          <p className="mt-2 text-xs" style={{ color: "var(--faint)" }}>
            Running locally? Start it with <span className="font-mono">npm run dev</span>. Still retrying in the background…
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="grid h-full place-items-center">
      <div className="flex flex-col items-center gap-3">
        <div className="flex gap-1.5">
          {["#ef4444", "#3b82f6", "#cbb89a"].map((c, i) => (
            <span key={c} className="h-3 w-3 animate-bounce rounded-full" style={{ background: c, animationDelay: `${i * 0.12}s` }} />
          ))}
        </div>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {status === "reconnecting" ? "Reconnecting to the room…" : "Connecting to the room…"}
        </p>
      </div>
    </div>
  );
}
