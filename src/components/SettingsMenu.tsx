import { useState } from "react";
import { Icon, Modal, Toggle, Segmented } from "./ui";
import { usePrefs, setPref } from "../lib/prefs";
import { cx } from "../lib/util";

/** Compact theme/sound/accessibility controls used in headers. */
export function ThemeBar({ compact = false }: { compact?: boolean }) {
  const prefs = usePrefs();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-1.5">
      <IconToggle
        label="Toggle theme"
        active
        onClick={() => setPref("theme", prefs.theme === "dark" ? "light" : "dark")}
        icon={prefs.theme === "dark" ? "🌙" : "☀️"}
      />
      <IconToggle
        label={prefs.sound ? "Mute sounds" : "Unmute sounds"}
        active={prefs.sound}
        onClick={() => setPref("sound", !prefs.sound)}
        icon={prefs.sound ? "🔊" : "🔈"}
      />
      {!compact && (
        <button className="btn btn-ghost !p-2" aria-label="Accessibility & settings" onClick={() => setOpen(true)}>
          <Icon name="gear" size={18} />
        </button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Display & accessibility">
        <div className="space-y-5">
          <Row label="Theme">
            <Segmented
              value={prefs.theme}
              onChange={(v) => setPref("theme", v)}
              options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]}
            />
          </Row>
          <Row label="Contrast">
            <Segmented
              value={prefs.contrast}
              onChange={(v) => setPref("contrast", v)}
              options={[{ value: "normal", label: "Normal" }, { value: "high", label: "High" }]}
            />
          </Row>
          <Row label="Motion">
            <Toggle checked={prefs.motion === "on"} onChange={(v) => setPref("motion", v ? "on" : "off")} label={prefs.motion === "on" ? "Animations on" : "Reduced"} />
          </Row>
          <Row label="Sound">
            <Toggle checked={prefs.sound} onChange={(v) => setPref("sound", v)} label={prefs.sound ? "On" : "Muted"} />
          </Row>
          <p className="text-xs" style={{ color: "var(--faint)" }}>
            Tiles always show a role label and pattern in addition to color, so the board is readable without relying on hue.
          </p>
        </div>
      </Modal>
    </div>
  );
}

function IconToggle({ icon, label, onClick, active }: { icon: string; label: string; onClick: () => void; active: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx("grid h-9 w-9 place-items-center rounded-xl text-base transition")}
      style={{ background: "var(--surface-2)", border: "1px solid var(--line)", opacity: active ? 1 : 0.6 }}
    >
      {icon}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}
