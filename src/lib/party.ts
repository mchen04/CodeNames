// PartyKit connection hook. Owns the socket, exposes the latest role-filtered
// view, a typed send(), transient game events (for SFX/FX), toasts, and a
// connection status for the "reconnecting…" indicator.
import { useCallbackRef } from "./useCallbackRef";
import { useEffect, useMemo, useRef, useState } from "react";
import PartySocket from "partysocket";
import type { ClientMessage, ClientView, ServerMessage, GameEventKind } from "../../shared/types";
import { getClientId } from "./identity";

export function partyHost(): string {
  const env = import.meta.env.VITE_PARTYKIT_HOST as string | undefined;
  if (env && env.length) return env;
  if (typeof location !== "undefined") {
    const h = location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return `${h}:1999`;
  }
  // Production fallback (deployed PartyKit project).
  return "codenames.mchen04.partykit.dev";
}

export interface GameEvent {
  seq: number;
  kind: GameEventKind;
  payload?: Record<string, unknown>;
}

export interface Toast {
  id: number;
  kind: "info" | "error" | "success";
  text: string;
}

export type ConnStatus = "connecting" | "online" | "reconnecting";

export interface PartyApi {
  view: ClientView | null;
  status: ConnStatus;
  /** True when we've never connected after a grace period — backend unreachable. */
  stalled: boolean;
  host: string;
  event: GameEvent | null;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  send: (msg: ClientMessage) => void;
}

export function usePartyGame(roomId: string, name: string, avatar: string): PartyApi {
  const [view, setView] = useState<ClientView | null>(null);
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [stalled, setStalled] = useState(false);
  const [event, setEvent] = useState<GameEvent | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const socketRef = useRef<PartySocket | null>(null);
  const everConnected = useRef(false);
  const seqRef = useRef(0);
  const toastId = useRef(0);
  const identity = useRef({ name, avatar });
  identity.current = { name, avatar };
  const host = partyHost();

  const pushToast = useCallbackRef((kind: Toast["kind"], text: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, kind, text }].slice(-4));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 5000 : 3200);
  });

  useEffect(() => {
    const cid = getClientId();
    const socket = new PartySocket({
      host: partyHost(),
      room: roomId,
      query: { cid, name: identity.current.name },
    });
    socketRef.current = socket;

    // If we never reach the backend within a grace period, surface it instead
    // of spinning forever.
    const stallTimer = setTimeout(() => {
      if (!everConnected.current) setStalled(true);
    }, 12000);

    const onOpen = () => {
      everConnected.current = true;
      setStalled(false);
      setStatus("online");
      socket.send(JSON.stringify({ t: "hello", name: identity.current.name, avatar: identity.current.avatar } satisfies ClientMessage));
    };
    const onClose = () => setStatus("reconnecting");
    const onError = () => setStatus("reconnecting");
    const onMessage = (e: MessageEvent) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(e.data as string);
      } catch {
        return;
      }
      if (msg.t === "view") setView(msg.view);
      else if (msg.t === "event") setEvent({ seq: ++seqRef.current, kind: msg.kind, payload: msg.payload });
      else if (msg.t === "toast") pushToast(msg.kind, msg.text);
    };

    socket.addEventListener("open", onOpen);
    socket.addEventListener("close", onClose);
    socket.addEventListener("error", onError);
    socket.addEventListener("message", onMessage);

    return () => {
      clearTimeout(stallTimer);
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("close", onClose);
      socket.removeEventListener("error", onError);
      socket.removeEventListener("message", onMessage);
      socket.close();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const send = useCallbackRef((msg: ClientMessage) => {
    const s = socketRef.current;
    if (s && s.readyState === WebSocket.OPEN) s.send(JSON.stringify(msg));
  });

  const dismissToast = useCallbackRef((id: number) => setToasts((t) => t.filter((x) => x.id !== id)));

  return useMemo(
    () => ({ view, status, stalled, host, event, toasts, dismissToast, send }),
    [view, status, stalled, host, event, toasts, dismissToast, send],
  );
}
