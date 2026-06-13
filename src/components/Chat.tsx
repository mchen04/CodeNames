import { useEffect, useMemo, useRef, useState } from "react";
import type { ClientMessage, ClientView } from "../../shared/types";
import { UNLIMITED } from "../../shared/types";
import { Icon, Segmented } from "./ui";
import { cx } from "../lib/util";

type Send = (m: ClientMessage) => void;
type Tab = "all" | "team" | "log";

export function Chat({ view, send }: { view: ClientView; send: Send }) {
  const onTeam = !!view.you.team;
  const [tab, setTab] = useState<Tab>("all");
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const messages = useMemo(() => {
    if (tab === "team") return view.state.chat.filter((m) => m.scope === "team");
    return view.state.chat.filter((m) => m.scope !== "team");
  }, [view.state.chat, tab]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, tab, view.state.clues.length]);

  const sendChat = () => {
    const t = text.trim();
    if (!t) return;
    send({ t: "chat", scope: tab === "team" ? "team" : "all", text: t });
    setText("");
  };

  const tabs: { value: Tab; label: string }[] = [
    { value: "all", label: "All" },
    ...(onTeam ? [{ value: "team" as Tab, label: "Team" }] : []),
    { value: "log", label: "Log" },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b px-3 py-2" style={{ borderColor: "var(--line)" }}>
        <Segmented value={tab} onChange={setTab} options={tabs} ariaLabel="Chat channel" />
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-2.5">
        {tab === "log" ? (
          <ClueLog view={view} />
        ) : messages.length === 0 ? (
          <p className="pt-6 text-center text-sm" style={{ color: "var(--faint)" }}>No messages yet — say hi 👋</p>
        ) : (
          messages.map((m) =>
            m.scope === "system" ? (
              <div key={m.id} className="py-0.5 text-center text-xs italic" style={{ color: "var(--faint)" }}>
                {m.text}
              </div>
            ) : (
              <div key={m.id} className={cx("text-sm", m.authorId === view.you.id && "text-right")}>
                <span className="font-semibold" style={{ color: m.authorId === view.you.id ? "var(--accent)" : "var(--ink)" }}>
                  {m.authorName}
                </span>{" "}
                <span style={{ color: "var(--muted)" }}>{m.text}</span>
              </div>
            ),
          )
        )}
      </div>

      {tab !== "log" && (
        <div className="flex items-center gap-2 border-t p-2.5" style={{ borderColor: "var(--line)" }}>
          <input
            className="input !py-2"
            placeholder={tab === "team" ? "Message your team…" : "Message everyone…"}
            value={text}
            maxLength={300}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendChat()}
            aria-label="Chat message"
          />
          <button className="btn btn-primary shrink-0 !px-3 !py-2" onClick={sendChat} disabled={!text.trim()} aria-label="Send">
            <Icon name="send" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function ClueLog({ view }: { view: ClientView }) {
  const clues = view.state.clues;
  if (clues.length === 0) return <p className="pt-6 text-center text-sm" style={{ color: "var(--faint)" }}>The clue history will appear here.</p>;
  return (
    <div className="space-y-2">
      {clues.map((c) => {
        const team = view.state.mode.teams.find((t) => t.id === c.team);
        const right = c.guesses.filter((g) => g.result === "correct").length;
        return (
          <div key={c.id} className="rounded-xl p-2.5" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">
                <span style={{ color: team?.color }}>“{c.word}”</span>{" "}
                <span style={{ color: "var(--muted)" }}>{c.count === UNLIMITED ? "∞" : c.count}</span>
              </span>
              <span className="text-xs" style={{ color: "var(--faint)" }}>{c.byName}</span>
            </div>
            {c.guesses.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {c.guesses.map((g, i) => (
                  <span
                    key={i}
                    className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                    style={{
                      background:
                        g.result === "correct" ? "color-mix(in srgb, var(--good) 25%, transparent)"
                        : g.result === "assassin" ? "#11151f"
                        : "color-mix(in srgb, var(--danger) 18%, transparent)",
                      color: g.result === "assassin" ? "#fff" : "var(--ink)",
                    }}
                  >
                    {g.word} {g.result === "correct" ? "✓" : g.result === "assassin" ? "☠" : "✕"}
                  </span>
                ))}
                <span className="text-[11px]" style={{ color: "var(--faint)" }}>· {right}/{c.guesses.length} right</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
