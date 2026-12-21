// Colour roles (Background / Text / Border) with live previews on White, Grey and Dark,
// the colour hierarchy, and tab helpers for the Color page.
import { useState, type ReactNode } from "react";
import { colors } from "../brand";

type U = { token: string; ref: string; hex: string; name?: string; use: string; opacity?: number; family?: string; level?: string };
type Group = { summary?: string; items?: U[]; families?: string[]; light?: U[]; dark?: U[] };
const usage = () => (colors as unknown as { usage?: Record<string, Group> }).usage ?? {};

const FAMILY_NAMES: Record<string, string> = {};
export const familyName = (f: string) => FAMILY_NAMES[f] ?? colors.groups.find((x) => x.id === f)?.title ?? f;
const STATUS_OF: Record<string, string> = { green: "green", orange: "orange", red: "red", brand: "brand" };

const allRoles = () => Object.values(usage()).flatMap((g) => [...(g.items ?? []), ...(g.light ?? []), ...(g.dark ?? [])]);
const hexOf = (token: string) => allRoles().find((x) => x.token === token)?.hex;
const stageHex = (dark: boolean, grey = false) => hexOf(dark ? "bg-dark" : grey ? "bg-grey" : "bg-white") ?? (dark ? "#050505" : "#fff");
const rgba = (hex: string, a = 1) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return a === 1 ? hex : `rgba(${r}, ${g}, ${b}, ${a})`;
};

/** Small Lucide-style glyphs per family (icons are text: they take the text colour). */
const GLYPHS: Record<string, ReactNode> = {
  grey: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>,
  brand: <><path d="M12 3l2.6 5.6L20 9.3l-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.4-.7z" /></>,
  green: <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>,
  orange: <><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4M12 17h.01" /></>,
  red: <><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" /></>,
};
export const Glyph = ({ family, color, size = 16 }: { family: string; color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{GLYPHS[family] ?? GLYPHS.grey}</svg>
);

/** A chip built from the roles: background + text (and icon) + border. */
export function Chip({ bg, text, border, family, label }: { bg: string; text: string; border?: string; family: string; label: string }) {
  return (
    <span className="role-chip" style={{ background: bg, color: text, borderColor: border ?? "transparent" }}>
      <Glyph family={family} color={text} size={14} /> {label}
    </span>
  );
}

/** Pill tabs. */
export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="chips" role="tablist">
      {options.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  );
}

// ---------- Previews ----------
function TextPreview({ u, dark, family }: { u: U; dark: boolean; family: string }) {
  const sample = (bg: string) => (
    <div className="role-stage-half" style={{ background: bg }}>
      <span className="role-aa" style={{ color: u.hex }}>Aa</span>
      <span className="role-line" style={{ color: u.hex }}><Glyph family={family} color={u.hex} /> Sample text</span>
    </div>
  );
  return <div className="role-stage split">{dark ? sample(stageHex(true)) : <>{sample(stageHex(false))}{sample(stageHex(false, true))}</>}</div>;
}

function BackgroundPreview({ u, dark, family }: { u: U; dark: boolean; family: string }) {
  const s = STATUS_OF[family] ?? family;
  const intense = /intense/.test(u.token);
  const text = intense ? hexOf(dark ? "text-on-dark-normal" : "text-on-dark-normal") ?? "#fff" : hexOf(`${dark ? "text-on-dark-" : "text-"}${s}-normal`) ?? u.hex;
  const sub = intense ? text : hexOf(`${dark ? "text-on-dark-" : "text-"}${s}-subtle`) ?? text;
  const border = intense ? undefined : hexOf(`${dark ? "border-on-dark-" : "border-"}${s}`);
  const fill = rgba(u.hex, u.opacity);
  return (
    <div className="role-stage" style={{ background: stageHex(dark) }}>
      <div className="role-bgdemo">
        <Chip bg={fill} text={text} border={border} family={family} label={familyName(family)} />
        <div className="role-panel" style={{ background: fill, borderColor: border ?? "transparent" }}>
          <Glyph family={family} color={text} />
          <div><b style={{ color: text }}>{familyName(family)} message</b><span style={{ color: sub }}>Supporting line on this background.</span></div>
        </div>
      </div>
    </div>
  );
}

function BorderPreview({ u, dark }: { u: U; dark: boolean }) {
  return <div className="role-stage" style={{ background: stageHex(dark) }}><span className="role-border" style={{ borderColor: u.hex }} /></div>;
}

function RoleTile({ u, dark, kind, family }: { u?: U; dark: boolean; kind: string; family: string }) {
  if (!u) return <div className="usage-tile empty" />;
  return (
    <div className="usage-tile">
      {kind === "text" ? <TextPreview u={u} dark={dark} family={family} /> : kind === "background" ? <BackgroundPreview u={u} dark={dark} family={family} /> : <BorderPreview u={u} dark={dark} />}
      <div className="usage-meta">
        <div><span className="type-body-medium-medium">{u.name ?? u.token}</span> <span className="mono muted">{u.hex}{u.opacity !== undefined ? ` · ${Math.round(u.opacity * 100)}%` : ""}</span></div>
        <code className="mono muted">{u.token}</code>
        <p className="type-body-small-regular muted">{u.use}</p>
      </div>
    </div>
  );
}

const levelOf = (u: U) => u.level ?? (/intense/.test(u.token) ? "intense" : /subtle/.test(u.token) ? "subtle" : "border");

/** One kind of role: families as tabs, each level a row with White/Grey and Dark side by side. */
function RoleKind({ kind }: { kind: "text" | "background" | "border" }) {
  const g = usage()[kind];
  const all = [...(g?.light ?? []), ...(g?.dark ?? [])];
  const families = (g?.families ?? []).filter((f) => all.some((u) => (u.family ?? "grey") === f));
  const pending = (g?.families ?? []).filter((f) => !families.includes(f));
  const [fam, setFam] = useState(families[0] ?? "");
  if (!g) return null;
  const order = kind === "background" ? ["intense", "subtle"] : ["normal", "subtle", "muted", "border"];
  const L = (g.light ?? []).filter((u) => (u.family ?? "grey") === fam);
  const D = (g.dark ?? []).filter((u) => (u.family ?? "grey") === fam);
  const rows = order.filter((l) => [...L, ...D].some((u) => levelOf(u) === l));
  return (
    <div className="usage-section">
      {g.summary && <p className="type-body-medium-regular muted lead">{g.summary}</p>}
      {g.items?.length ? (
        <div className="usage-group">
          <span className="label">Slide and page backgrounds</span>
          <div className="usage-tiles four">
            {g.items.map((u) => (
              <div key={u.token} className="usage-tile">
                <div className="usage-swatch" style={{ background: u.hex, height: 96 }} />
                <div className="usage-meta">
                  <div><span className="type-body-medium-medium">{u.name ?? u.token}</span> <span className="mono muted">{u.hex}</span></div>
                  <code className="mono muted">{u.token}</code>
                  <p className="type-body-small-regular muted">{u.use}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {families.length > 0 && (
        <div className="usage-group">
          {g.items?.length ? <span className="label">Emphasis and status backgrounds</span> : null}
          <Tabs value={fam} onChange={setFam} options={families.map((f) => [f, familyName(f)] as [string, string])} />
          <div className="usage-pair">
            <span className="label">On White and Grey</span>
            <span className="label">On Dark</span>
            {rows.map((l) => [
              <div key={`${l}-l`}><RoleTile u={L.find((u) => levelOf(u) === l)} dark={false} kind={kind} family={fam} /></div>,
              <div key={`${l}-d`}><RoleTile u={D.find((u) => levelOf(u) === l)} dark kind={kind} family={fam} /></div>,
            ])}
          </div>
        </div>
      )}
      {pending.length > 0 && <p className="type-body-small-regular muted">Still to come: {pending.map(familyName).join(", ")}.</p>}
    </div>
  );
}

/** Colour roles: Background / Text / Border tabs. */
export function ColorRoles() {
  const [kind, setKind] = useState<"background" | "text" | "border">("background");
  return (
    <div className="usage-section">
      <Tabs value={kind} onChange={setKind} options={[["background", "Background"], ["text", "Text and icons"], ["border", "Border"]]} />
      <RoleKind key={kind} kind={kind} />
    </div>
  );
}

/** The two-layer hierarchy with a small visual per layer, then the recipes. */
export function ColorHierarchy() {
  const h = (colors as unknown as { colorHierarchy?: { summary: string; layers: { layer: number; name: string; use: string }[]; recipes: { name: string; light: string; dark: string; example?: string }[]; defaults: string[] } }).colorHierarchy;
  if (!h) return null;
  const statuses = ["brand", "green", "orange", "red"].filter((f) => hexOf(`bg-${STATUS_OF[f]}-subtle`));
  const chip = (f: string, dark: boolean) => {
    const s = STATUS_OF[f];
    const bg = allRoles().find((x) => x.token === `${dark ? "bg-on-dark-" : "bg-"}${s}-subtle`);
    return bg ? <Chip key={f} bg={rgba(bg.hex, bg.opacity)} text={hexOf(`${dark ? "text-on-dark-" : "text-"}${s}-normal`) ?? bg.hex} border={hexOf(`${dark ? "border-on-dark-" : "border-"}${s}`)} family={f} label={familyName(f)} /> : null;
  };
  return (
    <div className="usage-section">
      <p className="type-body-medium-regular muted lead">{h.summary}</p>
      <div className="layer-cards">
        <div className="layer-card">
          <div className="layer-art">
            {(["bg-white", "bg-grey", "bg-dark", "bg-brand"] as const).map((t) => <span key={t} style={{ background: hexOf(t) }} title={t} />)}
          </div>
          <span className="label">Layer 1 · {h.layers[0]?.name}</span>
          <p className="type-body-small-regular muted">{h.layers[0]?.use}</p>
        </div>
        <div className="layer-card">
          <div className="layer-art chips-art">
            <div style={{ background: stageHex(false) }}>{statuses.map((f) => chip(f, false))}</div>
            <div style={{ background: stageHex(true) }}>{statuses.map((f) => chip(f, true))}</div>
          </div>
          <span className="label">Layer 2 · {h.layers[1]?.name}</span>
          <p className="type-body-small-regular muted">{h.layers[1]?.use}</p>
        </div>
      </div>
      <ul className="rules">
        {h.defaults.map((d) => <li key={d}>{d}</li>)}
        {h.recipes.map((r) => <li key={r.name}><b>{r.name}:</b> {r.light}. On Dark: {r.dark}.</li>)}
      </ul>
    </div>
  );
}
