import { foundationsResolved as F, siteTheme } from "../brand";

/** Spacing scale as bars. */
export function SpacingScale() {
  return (
    <div className="ftable">
      {F.spacing.steps.map((s) => (
        <div key={s.token} className="frow">
          <code>{s.token}</code>
          <span className="mono muted">{s.value}px</span>
          <span className="fbar" style={{ width: Math.max(s.value * 4, 1) }} />
        </div>
      ))}
    </div>
  );
}

export function RadiusScale() {
  return (
    <div className="fgrid">
      {F.radius.steps.map((s) => (
        <div key={s.token} className="fcell">
          <div className="fstage"><span className="fbox" style={{ borderRadius: s.value }} /></div>
          <code>{s.token}</code>
          <span className="mono muted">{s.value}px{s.note ? ` · ${s.note}` : ""}</span>
        </div>
      ))}
    </div>
  );
}

export function BorderWidthScale() {
  return (
    <div className="fgrid">
      {F.borderWidth.steps.map((s) => (
        <div key={s.token} className="fcell">
          <div className="fstage"><span className="fbox outline" style={{ borderWidth: s.value }} /></div>
          <code>{s.token}</code>
          <span className="mono muted">{s.value}px</span>
        </div>
      ))}
    </div>
  );
}

export function ElevationScale() {
  return (
    <div className="felev">
      {(["light", "dark"] as const).map((mode) => (
        <div key={mode} className="felev-row" style={{ background: mode === "light" ? siteTheme.white : "#050505" }}>
          {F.elevation.levels.map((l) => (
            <div key={l.token} className="felev-cell">
              <div className="felev-card" style={{ boxShadow: mode === "light" ? l.css : l.cssDark, background: mode === "light" ? siteTheme.white : "#191D1F" }} />
              <code style={{ color: mode === "dark" ? siteTheme.white : undefined }}>{l.token}{mode === "dark" ? "-dark" : ""}</code>
              <span className="mono" style={{ color: mode === "dark" ? "#96A0A6" : undefined }}>{l.x} / {l.y} / {l.blur} / {l.spread} · {l.use}</span>
            </div>
          ))}
        </div>
      ))}
      <p className="type-body-small-regular muted">
        x / y / blur / spread in px. Shadow colour: {F.elevation.color.light.hex} at {Math.round(F.elevation.color.light.opacity * 100)}% on White and Grey,
        {" "}{F.elevation.color.dark.hex} at {Math.round(F.elevation.color.dark.opacity * 100)}% on Dark.
      </p>
    </div>
  );
}
