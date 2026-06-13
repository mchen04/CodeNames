import type { ClientView } from "../../shared/types";
import { Icon, Avatar } from "./ui";
import { cx } from "../lib/util";

export function PlayerList({ view }: { view: ClientView }) {
  const { state } = view;
  const players = Object.values(state.players);
  const spectators = players.filter((p) => !p.team);

  return (
    <div className="space-y-3 p-3">
      {state.mode.teams.map((team) => {
        const members = players.filter((p) => p.team === team.id);
        const isTurn = state.phase === "playing" && state.turn.team === team.id;
        return (
          <div key={team.id} className={cx("rounded-xl p-2", isTurn && "animate-pulse-ring")} style={{ border: `1px solid ${isTurn ? team.color : "var(--line)"}`, ["--ring-color" as string]: `${team.color}66` }}>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: team.color }} />
                {team.name}
              </span>
              <span className="text-sm font-bold tabular-nums" style={{ color: team.color }}>
                {state.scores[team.id] ?? 0}<span className="text-xs" style={{ color: "var(--faint)" }}> left</span>
              </span>
            </div>
            <div className="space-y-1">
              {members.length === 0 && <p className="px-1 text-xs" style={{ color: "var(--faint)" }}>empty</p>}
              {members
                .slice()
                .sort((a, b) => (a.role === "spymaster" ? -1 : 1) - (b.role === "spymaster" ? -1 : 1))
                .map((p) => (
                  <div key={p.id} className="flex items-center gap-2 px-1">
                    <Avatar emoji={p.avatar} color={team.color} size={22} dim={!p.connected} />
                    <span className="flex-1 truncate text-sm">{p.name}{p.id === view.you.id && <span style={{ color: "var(--faint)" }}> (you)</span>}</span>
                    {p.role === "spymaster" && <span title="Spymaster" style={{ color: team.color }}><Icon name="eye" size={14} /></span>}
                    {p.isHost && <span title="Host" style={{ color: "var(--accent)" }}><Icon name="crown" size={13} /></span>}
                  </div>
                ))}
            </div>
          </div>
        );
      })}
      {spectators.length > 0 && (
        <div className="px-1">
          <div className="label mb-1">Spectators</div>
          <div className="flex flex-wrap gap-1.5">
            {spectators.map((p) => (
              <span key={p.id} className="pill !py-0.5" title={p.name}>
                <Avatar emoji={p.avatar} size={16} dim={!p.connected} /> {p.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
