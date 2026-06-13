import { useMemo, useState } from "react";
import type { ClientMessage, ClientView, Player } from "../../shared/types";
import { Icon, Avatar, Modal, Toggle, Segmented } from "./ui";
import { ModePicker } from "./ModePicker";
import { HowToPlay } from "./HowToPlay";
import { buildWordPool } from "../lib/registry";
import { cx, readableTextColor } from "../lib/util";
import { play } from "../lib/sound";

type Send = (m: ClientMessage) => void;

export function Lobby({ view, send, shareUrl }: { view: ClientView; send: Send; shareUrl: string }) {
  const { state } = view;
  const me = state.players[view.you.id];
  const isHost = view.you.isHost;
  const mode = state.mode;
  const [showMode, setShowMode] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const players = Object.values(state.players);
  const spectators = players.filter((p) => !p.team);
  const poolCount = useMemo(() => buildWordPool(state.activePacks).length, [state.activePacks]);
  const issues = clientLobbyIssues(view);

  return (
    <div className="mx-auto h-full max-w-6xl overflow-y-auto px-3 py-4 sm:px-5">
      {/* mode banner */}
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
            {mode.emoji}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-extrabold">{mode.name}</h1>
              <span className="pill capitalize">{mode.difficulty}</span>
              {mode.custom && <span className="pill" style={{ color: "var(--accent)" }}>custom</span>}
            </div>
            <p className="mt-0.5 text-sm" style={{ color: "var(--muted)" }}>{mode.tagline}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden text-right text-xs sm:block" style={{ color: "var(--faint)" }}>
            <div>{mode.board.rows}×{mode.board.cols} board · {mode.win.cooperative ? "co-op" : `${mode.teams.length} teams`}</div>
            <div>{poolCount.toLocaleString()} words in pool</div>
          </div>
          <button className="btn btn-ghost" onClick={() => setShowHelp(true)}>
            <Icon name="eye" size={16} /> How to play
          </button>
          {isHost && (
            <button className="btn btn-soft" onClick={() => setShowMode(true)}>
              <Icon name="sparkle" size={16} /> Change
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* teams */}
        <div>
          <div className={cx("grid gap-3", mode.teams.length >= 3 ? "sm:grid-cols-2" : "sm:grid-cols-2")}>
            {mode.teams.map((team) => {
              const members = players.filter((p) => p.team === team.id);
              const spymaster = members.find((p) => p.role === "spymaster");
              const operatives = members.filter((p) => p.role !== "spymaster");
              const onTeam = me?.team === team.id;
              const ink = readableTextColor(team.color);
              return (
                <div key={team.id} className="card overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5" style={{ background: team.color, color: ink }}>
                    <span className="font-display font-bold">{team.name}</span>
                    <span className="text-sm font-semibold opacity-90">{members.length} player{members.length === 1 ? "" : "s"}</span>
                  </div>
                  <div className="space-y-2 p-3">
                    <div className="flex items-baseline justify-between">
                      <span className="label flex items-center gap-1.5"><Icon name="eye" size={13} /> Spymaster</span>
                      <span className="text-[10px]" style={{ color: "var(--faint)" }}>sees the key · gives clues</span>
                    </div>
                    {spymaster ? (
                      <PlayerChip p={spymaster} me={me} isHost={isHost} send={send} accent={team.color} />
                    ) : (
                      <div className="rounded-xl border border-dashed px-3 py-2 text-sm" style={{ borderColor: "var(--line)", color: "var(--faint)" }}>
                        No spymaster yet
                      </div>
                    )}
                    <div className="flex items-baseline justify-between pt-1">
                      <span className="label flex items-center gap-1.5"><Icon name="users" size={13} /> Operatives</span>
                      <span className="text-[10px]" style={{ color: "var(--faint)" }}>guess from the clue</span>
                    </div>
                    {operatives.length === 0 && (
                      <div className="rounded-xl border border-dashed px-3 py-2 text-sm" style={{ borderColor: "var(--line)", color: "var(--faint)" }}>
                        No operatives yet
                      </div>
                    )}
                    {operatives.map((p) => (
                      <PlayerChip key={p.id} p={p} me={me} isHost={isHost} send={send} accent={team.color} />
                    ))}

                    {/* my controls for this team */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {!onTeam && (
                        <button className="btn btn-soft flex-1 text-sm" onClick={() => { send({ t: "joinTeam", team: team.id, role: "operative" }); play("join"); }}>
                          Join {team.name}
                        </button>
                      )}
                      {onTeam && me?.role !== "spymaster" && (
                        <button className="btn btn-soft flex-1 text-sm" title="See the key card and give your team one-word clues" onClick={() => { send({ t: "setRole", role: "spymaster" }); play("click"); }}>
                          <Icon name="eye" size={15} /> Be spymaster
                        </button>
                      )}
                      {onTeam && me?.role === "spymaster" && (
                        <button className="btn btn-ghost flex-1 text-sm" onClick={() => send({ t: "setRole", role: "operative" })}>
                          Step down
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* spectators */}
          <div className="card mt-3 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="label flex items-center gap-1.5"><Icon name="eye" size={13} /> Spectators</span>
              {me?.team && (
                <button className="btn btn-ghost !py-1 text-xs" onClick={() => send({ t: "joinTeam", team: null })}>
                  Spectate
                </button>
              )}
            </div>
            {spectators.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--faint)" }}>Nobody spectating.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {spectators.map((p) => <PlayerChip key={p.id} p={p} me={me} isHost={isHost} send={send} compact />)}
              </div>
            )}
          </div>
        </div>

        {/* side: host controls */}
        <aside className="space-y-3">
          <div className="card p-4">
            <div className="label mb-2">Invite players</div>
            <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
              <Icon name="link" size={15} />
              <span className="flex-1 truncate font-mono text-xs">{shareUrl}</span>
            </div>
            <button
              className="btn btn-soft mt-2 w-full"
              onClick={async () => { try { await navigator.clipboard.writeText(shareUrl); } catch { /* */ } play("click"); }}
            >
              <Icon name="copy" size={15} /> Copy invite link
            </button>
          </div>

          {isHost && (
            <div className="card p-4">
              <div className="label mb-2">Host controls</div>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-soft text-sm" onClick={() => { send({ t: "autoBalance" }); play("click"); }}>
                  <Icon name="users" size={15} /> Balance
                </button>
                <button className="btn btn-soft text-sm" onClick={() => { send({ t: "randomizeTeams" }); play("click"); }}>
                  <Icon name="shuffle" size={15} /> Shuffle
                </button>
              </div>
              <button className="btn btn-ghost mt-2 w-full text-sm" onClick={() => setShowSettings(true)}>
                <Icon name="gear" size={15} /> Game settings
              </button>
            </div>
          )}

          {/* word packs */}
          <div className="card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="label">Word packs</span>
              <span className="pill">{poolCount.toLocaleString()} words</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {view.packs.map((pk) => {
                const on = state.activePacks.includes(pk.id);
                return (
                  <button
                    key={pk.id}
                    disabled={!isHost}
                    onClick={() => { send({ t: "togglePack", packId: pk.id }); play("click"); }}
                    className={cx("rounded-full px-2.5 py-1 text-xs font-semibold transition disabled:opacity-100")}
                    style={on
                      ? { background: "var(--accent)", color: "var(--accent-ink)", border: "1px solid var(--accent)" }
                      : { background: "var(--surface-2)", color: "var(--muted)", border: "1px solid var(--line)" }}
                    title={pk.description + (pk.familyFriendly ? "" : " (18+)")}
                  >
                    {pk.name}{!pk.familyFriendly && " 🔞"}
                  </button>
                );
              })}
            </div>
            {!isHost && <p className="mt-2 text-xs" style={{ color: "var(--faint)" }}>Only the host can change packs.</p>}
          </div>

          {/* start */}
          {isHost ? (
            <div className="card p-4">
              <button
                className="btn btn-primary w-full text-base !py-3"
                disabled={issues.length > 0}
                onClick={() => { send({ t: "startGame" }); play("start"); }}
              >
                <Icon name="bolt" size={18} /> Start game
              </button>
              {issues.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs" style={{ color: "var(--danger)" }}>
                  {issues.map((i) => <li key={i}>• {i}</li>)}
                </ul>
              )}
            </div>
          ) : (
            <div className="card p-4 text-center text-sm" style={{ color: "var(--muted)" }}>
              Waiting for the host to start…
            </div>
          )}
        </aside>
      </div>

      {showMode && <ModePicker view={view} send={send} onClose={() => setShowMode(false)} />}
      {showSettings && <SettingsModal view={view} send={send} onClose={() => setShowSettings(false)} />}
      <HowToPlay open={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
}

function PlayerChip({ p, me, isHost, send, accent, compact }: { p: Player; me?: Player; isHost: boolean; send: Send; accent?: string; compact?: boolean }) {
  const isMe = me?.id === p.id;
  return (
    <div
      className={cx("flex items-center gap-2 rounded-xl px-2.5 py-1.5", compact ? "" : "w-full")}
      style={{ background: "var(--surface-2)", border: `1px solid ${isMe ? "var(--accent)" : "var(--line)"}` }}
    >
      <Avatar emoji={p.avatar} color={accent} size={26} dim={!p.connected} />
      <span className="flex-1 truncate text-sm font-semibold">
        {p.name}{isMe && <span style={{ color: "var(--faint)" }}> (you)</span>}
      </span>
      {p.isHost && <span title="Host" style={{ color: "var(--accent)" }}><Icon name="crown" size={14} /></span>}
      {!p.connected && <span className="pill !px-1.5 !py-0.5 !text-[10px]">away</span>}
      {isHost && !isMe && (
        <button className="opacity-50 hover:opacity-100" title="Kick" onClick={() => send({ t: "kick", targetId: p.id })} aria-label={`Kick ${p.name}`}>
          <Icon name="close" size={14} />
        </button>
      )}
    </div>
  );
}

function SettingsModal({ view, send, onClose }: { view: ClientView; send: Send; onClose: () => void }) {
  const s = view.state.settings;
  return (
    <Modal open onClose={onClose} title="Game settings">
      <div className="space-y-4">
        <Toggle checked={s.confirmReveal} onChange={(v) => send({ t: "updateSettings", settings: { confirmReveal: v } })} label="Confirm before revealing a tile (misclick protection)" />
        <Toggle checked={s.oneSpymasterPerTeam} onChange={(v) => send({ t: "updateSettings", settings: { oneSpymasterPerTeam: v } })} label="One spymaster per team" />
        <Toggle checked={s.allowSpectatorChat} onChange={(v) => send({ t: "updateSettings", settings: { allowSpectatorChat: v } })} label="Allow spectators to use all-chat" />
        <Toggle checked={s.lockTeamsOnStart} onChange={(v) => send({ t: "updateSettings", settings: { lockTeamsOnStart: v } })} label="Lock teams & roles once the game starts" />
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold">Series length</span>
          <Segmented
            value={String(s.bestOf)}
            onChange={(v) => send({ t: "updateSettings", settings: { bestOf: Number(v) } })}
            options={[{ value: "1", label: "Single" }, { value: "3", label: "Best of 3" }, { value: "5", label: "Best of 5" }]}
          />
        </div>
      </div>
    </Modal>
  );
}

// Client-side readiness hints (server remains authoritative).
function clientLobbyIssues(view: ClientView): string[] {
  const { state } = view;
  const players = Object.values(state.players);
  const out: string[] = [];
  if (state.mode.win.cooperative) {
    const t = state.mode.teams[0];
    const members = players.filter((p) => p.team === t.id);
    if (!members.some((p) => p.role === "spymaster")) out.push("Team needs a spymaster.");
    if (!members.some((p) => p.role !== "spymaster")) out.push("Team needs a guesser.");
    if (members.length < 2) out.push("Co-op needs at least 2 players.");
    return out;
  }
  const populated = state.mode.teams.filter((t) => players.some((p) => p.team === t.id));
  if (populated.length < 2) { out.push("Need at least two teams with players."); return out; }
  for (const t of state.mode.teams) {
    const members = players.filter((p) => p.team === t.id);
    if (members.length === 0) { out.push(`${t.name} has no players.`); continue; }
    if (!members.some((p) => p.role === "spymaster")) out.push(`${t.name} needs a spymaster.`);
    if (!members.some((p) => p.role !== "spymaster")) out.push(`${t.name} needs a guesser.`);
  }
  return out;
}
