import { useEffect, useRef, useState } from "react";
import { renderSlide, renderDeckHtml, renderDocPage, renderDocumentHtml } from "@brand/core/layouts";
import { brandForLayouts, layouts, surfaces } from "../brand";
import { resolveTokens, typeStyles } from "@brand/core";
const typeStylesList = typeStyles(brandForLayouts.typo as never);
import { Details, useCopy } from "./ui";
import { LogoInline } from "./LogoArt";

/** Each surface drawn as a mini slide, with the logo version it must use. */
export function SurfaceCards() {
  return (
    <div className="surfaces">
      {surfaces.map((s) => (
        <div key={s.id} className="surface">
          <div className="surface-slide" style={{ background: s.hex.background }}>
            <LogoInline color={s.logoColor} height={18} />
            <div className="surface-copy">
              <span className="surface-bar" style={{ background: s.hex.accent }} />
              <span className="surface-title" style={{ color: s.hex.text }}>Slide title</span>
              <span className="surface-sub" style={{ color: s.hex.muted }}>Supporting line</span>
            </div>
          </div>
          <div className="surface-info">
            <span className="type-body-medium-medium">{s.label}</span>
            <span className="type-body-small-regular muted">{s.logoColor === "#FFFFFF" ? "White" : "Brand-colour"} logo · background {s.hex.background}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Template gallery for one family (deck or A4 documents), filtered by kind. */
export function TemplateGallery({ family }: { family: string }) {
  const fam = layouts.families.find((f) => f.id === family)!;
  const [kind, setKind] = useState("all");
  const all = layouts.templates.filter((t) => t.family === family);
  const shown = all.filter((t) => kind === "all" || t.kind === kind);
  const kindTitle = fam.kinds.find((k) => k.id === kind)?.title;
  return (
    <div className="gallery">
      <div className="chips">
        <button className={kind === "all" ? "on" : ""} onClick={() => setKind("all")}>All <span>{all.length}</span></button>
        {fam.kinds.map((k) => (
          <button key={k.id} className={kind === k.id ? "on" : ""} onClick={() => setKind(k.id)}>
            {k.title} <span>{all.filter((t) => t.kind === k.id).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="pending">
          <span className="label">No templates yet</span>
          <p className="type-body-small-regular muted">
            {kind === "all" ? `Templates for ${fam.title.toLowerCase()} will appear here once samples are added.` : `The ${kindTitle} template will appear here once its sample is added.`}
          </p>
        </div>
      ) : (
        shown.map((t) => t.family === "deck" ? <DeckTemplateCard key={t.id} id={t.id} /> : t.family === "document" ? <DocTemplateCard key={t.id} id={t.id} /> : (
          <article key={t.id} className="chartcard">
            <header className="chartcard-head">
              <div>
                <span className="label">{fam.kinds.find((k) => k.id === t.kind)?.title} · {t.id}</span>
                <h3 className="type-heading-small-medium">{t.title}</h3>
              </div>
            </header>
            {t.whenToUse && <div className="chartcard-body"><p className="type-body-medium-regular">{t.whenToUse}</p></div>}
          </article>
        ))
      )}
    </div>
  );
}

/** A 1920x1080 slide scaled to fit its container. */
export function SlidePreview({ html, w = 1920, h = 1080 }: { html: string; w?: number; h?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / w));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="slide-preview" style={{ aspectRatio: `${w} / ${h}` }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

const deck = () => layouts.families.find((f) => f.id === "deck")!;

/** Deck master: the fixed grid, logo and title, documented with a live preview. */
export function DeckMaster() {
  const M = resolveTokens(deck().master, brandForLayouts.foundations);
  const [grid, setGrid] = useState(true);
  if (!M) return null;
  const rows: [string, string][] = [
    ["Canvas", `${deck().page.width} × ${deck().page.height} px`],
    ["Margin", `${M.grid.outerMargin} px on every side — logo, title and all content align to it`],
    ["Logo", `Top-right, ${M.logo.offsetTop} px from top and right · ${Math.round(M.logo.width)} × ${Math.round(M.logo.height)} px · white on Dark, Brand colour on White and Grey`],
    ["Title", `${titleStyleLabel(M.title.style)} · starts ${M.title.x}, ${M.title.y} · max width ${M.title.maxWidth} px · max ${M.title.maxLines} lines`],
    ["Title colour", "Layout text colour; any phrase can be highlighted in the layout highlight colour"],
    ["Content area", `Inside the ${M.grid.outerMargin} px margin, ${M.content.gapBelowTitle} px below a two-line title`],
  ];
  return (
    <div className="master">
      <label className="gridtoggle"><input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Show grid</label>
      <SlidePreview html={renderSlide(layouts, null, null, brandForLayouts, { showGrid: grid })} />
      <table className="table spec">
        <tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="muted">{v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** The three generic deck layouts every slide starts from. */
export function GenericLayouts() {
  const M = deck().master;
  const { copied, copy } = useCopy();
  const ids: string[] = M?.generic?.layouts ?? [];
  return (
    <div className="generic">
      {M?.generic?.summary && <p className="type-body-medium-regular muted">{M.generic.summary}</p>}
      {(M?.generic?.usage ?? []).length ? (
        <ul className="rules">{(M.generic.usage as string[]).map((r) => <li key={r}>{r}</li>)}</ul>
      ) : (
        <div className="pending">
          <span className="label">When to use each</span>
          <p className="type-body-small-regular muted">Rules for choosing White, Grey or Dark will appear here.</p>
        </div>
      )}
      <div className="generic-grid">
        {ids.map((id) => {
          const sf = surfaces.find((s) => s.id === id)!;
          const html = renderSlide(layouts, null, null, brandForLayouts, { surface: id });
          const doc = () => renderDeckHtml(layouts, [{ template: null, options: { surface: id } }], brandForLayouts, `${sf.label} slide`);
          return (
            <article key={id} className="generic-card">
              <SlidePreview html={html} />
              <div className="generic-info">
                <span className="type-body-medium-medium">{sf.label}</span>
                <span className="type-body-small-regular muted">{sf.hex.background} · {sf.logoColor === "#FFFFFF" ? "white" : "Brand-colour"} logo</span>
              </div>
              <div className="chartcard-actions two">
                <button onClick={() => copy(doc(), id)}>{copied === id ? "Copied" : "Copy HTML"}</button>
                <button onClick={() => save(new Blob([doc()], { type: "text/html" }), `deck-${id}.html`)}>Download HTML</button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function DeckTemplateCard({ id }: { id: string }) {
  const t = layouts.templates.find((x) => x.id === id)!;
  const { copied, copy } = useCopy();
  const fragment = renderSlide(layouts, t, null, brandForLayouts);
  const doc = () => renderDeckHtml(layouts, [{ template: t }], brandForLayouts, t.title);
  return (
    <article className="chartcard">
      <header className="chartcard-head">
        <div>
          <span className="label">{deck().kinds.find((k) => k.id === t.kind)?.title} · {t.id}</span>
          <h3 className="type-heading-small-medium">{t.title}</h3>
        </div>
      </header>
      <div className="chartcard-art"><SlidePreview html={fragment} /></div>
      <Details>
      <div className="chartcard-body">
        <div>
          <span className="label">Use it for</span>
          <p className="type-body-medium-regular">{t.whenToUse}</p>
          <span className="label">Slots</span>
          <ul className="rules small">{Object.entries((t.slots ?? {}) as Record<string, string>).map(([k, v]) => <li key={k}><code>{k}</code> — {v}</li>)}</ul>
        </div>
        <div>
          <span className="label">Rules</span>
          <ul className="rules small">{((t.rules ?? []) as string[]).map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
      </Details>
      <div className="chartcard-actions three">
        <button onClick={() => copy(doc(), "html")}>{copied === "html" ? "Copied" : "Copy HTML"}</button>
        <button onClick={() => save(new Blob([doc()], { type: "text/html" }), `${t.id}.html`)}>Download HTML</button>
        <button onClick={() => copy(JSON.stringify(t, null, 2), "spec")}>{copied === "spec" ? "Copied" : "Copy spec"}</button>
      </div>
    </article>
  );
}

const docFam = () => layouts.families.find((f) => f.id === "document")!;

/** A4 master: margins, header, footer — documented with a live page preview. */
export function DocMaster() {
  const fam = docFam();
  const M = fam.master;
  const sample = layouts.templates.find((t) => t.family === "document" && (t as { page?: string }).page === "content");
  const [grid, setGrid] = useState(true);
  if (!M || !sample) return null;
  const rows: [string, string][] = [
    ["Page", `${fam.page.width} × ${fam.page.height} px — A4 proportion, prints to A4`],
    ["Margins", `${M.margin} px on every side`],
    ["Header", "Section label (Body / XSmall / Semibold, uppercase, Grey muted) left · logo 19 px tall right · Border light rule below"],
    ["Footer", "Note left (Body / XSmall / Medium, Grey muted) · page number right (Body / XSmall / Bold) · rule above"],
    ["Page heading", "Eyebrow (Body / XSmall / Bold, Brand, uppercase) · title Heading / Large / Semibold · lead Body / Small / Regular"],
    ["Body", "Section heads Body / Medium / Bold · text Body / XSmall / Regular · bullets as small Brand squares"],
    ["Key figures", "Up to 5 cards on Grey, value Heading / Small / Semibold in Brand, label in Grey subtle"],
    ["Columns", `Two 330 px columns, ${M.columns.gap} px gap`],
    ["Dark pages", "Cover and part dividers on Dark with the white logo; Accent for labels and rules"],
  ];
  return (
    <div className="master">
      <label className="gridtoggle"><input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Show margins</label>
      <div className="docpreview"><SlidePreview w={fam.page.width} h={fam.page.height} html={renderDocPage(layouts, sample, null, brandForLayouts, { showGrid: grid })} /></div>
      <table className="table spec">
        <tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="muted">{v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function DocTemplateCard({ id }: { id: string }) {
  const t = layouts.templates.find((x) => x.id === id)!;
  const fam = layouts.families.find((f) => f.id === t.family) ?? docFam();
  const { copied, copy } = useCopy();
  const doc = () => renderDocumentHtml(layouts, [{ template: t }], brandForLayouts, t.title);
  return (
    <article className="chartcard">
      <header className="chartcard-head">
        <div>
          <span className="label">{fam.kinds.find((k) => k.id === t.kind)?.title} · {t.id}</span>
          <h3 className="type-heading-small-medium">{t.title}</h3>
        </div>
      </header>
      <div className="chartcard-art"><div className="docpreview"><SlidePreview w={fam.page.width} h={fam.page.height} html={renderDocPage(layouts, t, null, brandForLayouts)} /></div></div>
      <Details>
        <div className="chartcard-body">
          <div>
            <span className="label">Use it for</span>
            <p className="type-body-medium-regular">{t.whenToUse}</p>
            <span className="label">Slots</span>
            <ul className="rules small">{Object.entries((t.slots ?? {}) as Record<string, string>).map(([k, v]) => <li key={k}><code>{k}</code> — {v}</li>)}</ul>
          </div>
          <div>
            <span className="label">Rules</span>
            <ul className="rules small">{((t.rules ?? []) as string[]).map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
      </Details>
      <div className="chartcard-actions three">
        <button onClick={() => copy(doc(), "html")}>{copied === "html" ? "Copied" : "Copy HTML"}</button>
        <button onClick={() => save(new Blob([doc()], { type: "text/html" }), `${t.id}.html`)}>Download HTML</button>
        <button onClick={() => copy(JSON.stringify(t, null, 2), "spec")}>{copied === "spec" ? "Copied" : "Copy spec"}</button>
      </div>
    </article>
  );
}

/** "display-small-semibold" → "Display / Small / Semibold (48/56)" from the live type scale. */
function titleStyleLabel(name: string) {
  const st = typeStylesList.find((x) => x.name === name);
  const words = name.split("-").map((w) => w.replace(/^(\d*)xlarge$/, "$1XLarge").replace(/^./, (c) => c.toUpperCase()));
  return `${words.join(" / ")}${st ? ` (${st.size}/${st.lineHeight})` : ""}`;
}

/** Deck text sizes: role → type style, with the minimum. */
export function DeckTextSizes() {
  const deck = layouts.families.find((f) => f.id === "deck") as unknown as { typography?: { roles: { role: string; style: string; use: string }[]; rules: string[]; minimum: { size: number } } };
  const T = deck.typography;
  if (!T) return null;
  return (
    <div className="deck-text-sizes">
      <p className="type-body-medium-regular muted">{T.roles.length} text roles for slides, from 72 px titles down to the {T.minimum.size} px minimum.</p>
      <Details label="text sizes">
      <table className="table spec">
        <tbody>
          {T.roles.map((r) => {
            const st = typeStylesList.find((x) => x.name === r.style);
            return (
              <tr key={r.role}>
                <td style={{ width: 190 }}><span className="type-body-medium-semibold">{r.role}</span></td>
                <td style={{ width: 210 }}><span className="mono" style={{ fontSize: 12 }}>{titleStyleLabel(r.style)}</span></td>
                <td className="muted">{r.use}</td>
                <td style={{ width: 80, textAlign: "right" }}><span className="mono">{st?.size} px</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="rules">{T.rules.map((x) => <li key={x}>{x}</li>)}</ul>
      </Details>
    </div>
  );
}

