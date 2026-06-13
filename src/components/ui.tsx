import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { Toast } from "../lib/party";
import { useCallbackRef } from "../lib/useCallbackRef";
import { cx } from "../lib/util";

// ---- icons (inline, no dependency) ----------------------------------------

const PATHS: Record<string, ReactNode> = {
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>,
  check: <path d="M5 12l4 4L19 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M16.9 16.9l2.1 2.1M19.1 4.9l-2.1 2.1M7 16.9l-2.1 2.1" /></>,
  send: <path d="M4 12l16-8-6 16-2.5-6.5L4 12z" />,
  crown: <path d="M3 7l4 4 5-6 5 6 4-4-2 12H5L3 7z" />,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="2.6" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 5.2a3.2 3.2 0 0 1 0 6.1M17 14.5a6.5 6.5 0 0 1 4.5 5.5" /></>,
  sparkle: <path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" />,
  link: <><path d="M9 15l6-6" /><path d="M11 6l1-1a4 4 0 0 1 6 6l-1 1M13 18l-1 1a4 4 0 0 1-6-6l1-1" /></>,
  chat: <path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.8A8 8 0 1 1 21 12z" />,
  back: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  flag: <><path d="M5 21V4M5 5h11l-2 4 2 4H5" /></>,
  shuffle: <><path d="M3 6h4l10 12h4M3 18h4l3-3.5M14 7l3-1-1 3M17 17l3 1-1-3" /></>,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
};

export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {PATHS[name] ?? null}
    </svg>
  );
}

// ---- avatar ----------------------------------------------------------------

export function Avatar({ emoji, color, size = 30, ring = false, dim = false }: { emoji: string; color?: string; size?: number; ring?: boolean; dim?: boolean }) {
  return (
    <span
      className={cx("inline-flex items-center justify-center rounded-full select-none", ring && "ring-2")}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.55,
        background: color ? `${color}22` : "var(--surface-2)",
        border: `1px solid ${color ?? "var(--line)"}55`,
        opacity: dim ? 0.5 : 1,
        ["--tw-ring-color" as string]: color ?? "var(--accent)",
      } as CSSProperties}
    >
      {emoji}
    </span>
  );
}

// ---- copy button -----------------------------------------------------------

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={cx("btn btn-soft", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          /* ignore */
        }
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      aria-label={label}
    >
      <Icon name={done ? "check" : "copy"} size={16} />
      {done ? "Copied" : label}
    </button>
  );
}

// ---- modal -----------------------------------------------------------------

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  // Stable handler so the Escape listener attaches once per open, not per render.
  const close = useCallbackRef(onClose);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cx("card relative w-full overflow-hidden", wide ? "max-w-3xl" : "max-w-md")}
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
          >
            {title && (
              <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: "var(--line)" }}>
                <h2 className="font-display text-lg font-bold">{title}</h2>
                <button className="btn btn-ghost !p-2" onClick={onClose} aria-label="Close">
                  <Icon name="close" size={18} />
                </button>
              </div>
            )}
            <div className="max-h-[78vh] overflow-y-auto p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---- toaster ---------------------------------------------------------------

export function Toaster({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            onClick={() => onDismiss(t.id)}
            className="pointer-events-auto max-w-sm rounded-xl px-4 py-2.5 text-sm font-semibold shadow-pop"
            style={{
              background: t.kind === "error" ? "var(--danger)" : t.kind === "success" ? "var(--good)" : "var(--surface-2)",
              color: t.kind === "info" ? "var(--ink)" : "#0b1020",
              border: "1px solid var(--line)",
            }}
          >
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

// ---- segmented control -----------------------------------------------------

export function Segmented<T extends string>({ value, onChange, options, ariaLabel }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; ariaLabel?: string }) {
  return (
    <div className="inline-flex rounded-xl p-1" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }} role="tablist" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold transition")}
          style={value === o.value ? { background: "var(--accent)", color: "var(--accent-ink)" } : { color: "var(--muted)" }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="flex items-center gap-2.5 text-sm">
      <span className="relative h-6 w-10 rounded-full transition" style={{ background: checked ? "var(--accent)" : "var(--surface-2)", border: "1px solid var(--line)" }}>
        <span className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" style={{ left: checked ? 20 : 3 }} />
      </span>
      <span className="font-medium" style={{ color: "var(--muted)" }}>{label}</span>
    </button>
  );
}
