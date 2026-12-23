import { useEffect, useRef, useState } from "react";
import { logoOrLockup } from "@brand/core/layouts";
import { brandForLayouts, clients, colors, foundations, illustrationSvg, partners, people, siteTheme, technologies } from "../brand";

const url = (file: string) => "/" + file.replace(/^brand\/assets\//, "brand-assets/");

/** Render any image URL (SVG, PNG, JPEG) to a PNG blob at `scale`, keeping transparency. */
async function toPng(src: string, scale = 2): Promise<Blob> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("PNG failed"))), "image/png"));
}

/** Copy button with a small menu: SVG logos offer SVG or PNG; raster logos offer PNG. */
export function CopyMenu({ file, format }: { file: string; format: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const flash = (msg: string) => { setDone(msg); setOpen(false); setTimeout(() => setDone(null), 1400); };
  const copySvg = async () => {
    try { await navigator.clipboard.writeText(await (await fetch(url(file))).text()); flash("SVG copied"); } catch { flash("Copy blocked"); }
  };
  const copyPng = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": toPng(url(file)) })]); flash("PNG copied"); } catch { flash("Copy blocked"); }
  };
  const isSvg = format === "svg";
  return (
    <div className="copymenu" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button className="copybtn" aria-label="Copy logo" aria-expanded={open} onClick={() => (isSvg ? setOpen((v) => !v) : copyPng())} title={isSvg ? "Copy as SVG or PNG" : "Copy as PNG"}>
        {done ?? (
          <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden><rect x="3.5" y="3.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.1" /><path d="M8.5 1.5h-6a1 1 0 0 0-1 1v6" fill="none" stroke="currentColor" strokeWidth="1.1" /></svg>
        )}
      </button>
      {open && (
        <div className="copydrop" role="menu">
          <button role="menuitem" onClick={copySvg}>Copy SVG</button>
          <button role="menuitem" onClick={copyPng}>Copy PNG</button>
        </div>
      )}
    </div>
  );
}

/** Client logo library with industry filter; PNG/JPEG logos carry a format tag. */
export function ClientLibrary() {
  const [ind, setInd] = useState("all");
  const shown = clients.logos.filter((l) => ind === "all" || l.industry === ind);
  return (
    <div className="gallery">
      {clients.approval && <p className="type-body-small-regular muted">{clients.approval}.</p>}
      <div className="chips">
        <button className={ind === "all" ? "on" : ""} onClick={() => setInd("all")}>All <span>{clients.logos.length}</span></button>
        {clients.industries.map((i) => (
          <button key={i.id} className={ind === i.id ? "on" : ""} onClick={() => setInd(i.id)}>
            {i.title} <span>{clients.logos.filter((l) => l.industry === i.id).length}</span>
          </button>
        ))}
      </div>
      <div className="clientgrid">
        {shown.map((l) => (
          <div key={l.file} className="clienttile" title={`${l.name} · ${l.format.toUpperCase()}`}>
            {l.tag && <span className="fmt">{l.tag}</span>}
            <CopyMenu file={l.file} format={l.format} />
            <div className="clientart"><img src={url(l.file)} alt={l.name} loading="lazy" /></div>
            <span className="type-body-small-medium">{l.name}</span>
            {ind === "all" && <span className="type-body-xsmall-regular muted">{clients.industries.find((i) => i.id === l.industry)?.title}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Live co-brand lockups on White and Dark using the placeholder partner logo. */
export function CobrandExamples() {
  const logo = brandForLayouts.logo;
  // Examples from the Figma co-branding page: HPE on light, AWS (dark-background version) on dark.
  const rows: [string, string, string, boolean, { src: string; name: string }][] = [
    ["Faclon Labs and HPE · on White and Grey", siteTheme.white, siteTheme.accent, false, { src: "/brand-assets/partners/hpe.svg", name: "HPE" }],
    ["Faclon Labs (white) and Microsoft Azure · on Dark", "#050505", "#FFFFFF", true, { src: "/brand-assets/partners/azure.svg", name: "Microsoft Azure" }],
  ];
  return (
    <div className="cobrand">
      {rows.map(([label, bg, col, dark, partner]) => (
        <div key={label} className="cobrand-row">
          <span className="label">{label}</span>
          <div className="cobrand-stage" style={{ background: bg }} dangerouslySetInnerHTML={{ __html: logoOrLockup(logo, colors, col, 52, partner, dark, foundations) }} />
        </div>
      ))}
    </div>
  );
}

/** Partner logos for co-branding: light version on White, dark version on Dark. */
/** Logos of third-party technologies, placed in architecture diagrams by name. */
export function TechnologyLibrary() {
  return (
    <div className="clientgrid">
      {technologies.items.map((t) => (
        <div key={t.id} className="clienttile">
          <CopyMenu file={t.file} format="svg" />
          <div className="clientart tech"><img src={url(t.file)} alt={t.name} loading="lazy" /></div>
          <span className="type-body-small-medium">{t.name}</span>
          <span className="type-body-xsmall-regular muted"><code>{t.id}</code></span>
        </div>
      ))}
    </div>
  );
}

export function PartnerLibrary() {
  return (
    <div className="clientgrid">
      {partners.partners.map((p) => (
        <div key={p.id} className="clienttile">
          <CopyMenu file={p.light!} format={p.format} />
          <div className="clientart"><img src={url(p.light!)} alt={p.name} loading="lazy" /></div>
          <span className="type-body-small-medium">{p.name}</span>
          <span className="type-body-xsmall-regular muted"><code>{p.id}</code> · {p.format.toUpperCase()}</span>
        </div>
      ))}
    </div>
  );
}

type Illustration = { id: string; name: string; file?: string; format: string; type?: string; renderer?: string; variants?: Record<string, { label?: string }>; use?: string; layers?: string[]; width: number; height: number; greysMapped?: Record<string, string>; keptFromFigma?: Record<string, string>; pending?: string };

/** Illustration cards on their intended Dark background, with download and copy. */
export function IllustrationLibrary({ items }: { items: Illustration[] }) {
  return (
    <div className="illus">
      {items.map((it) => it.type === "vector" ? <VectorIllustration key={it.id} it={it} /> : (
        <article key={it.id} className="chartcard">
          <header className="chartcard-head"><div><span className="label">{it.format.toUpperCase()} · {it.id}</span><h3 className="type-heading-small-medium">{it.name}</h3></div></header>
          <div className="illus-art" style={{ position: "relative" }}>
            <CopyMenu file={it.file!} format="png" />
            <img src={url(it.file!)} alt={it.name} loading="lazy" style={{ aspectRatio: `${it.width} / ${it.height}` }} />
          </div>
          <div className="chartcard-body">
            <div>
              <span className="label">Use it for</span><p className="type-body-medium-regular">{it.use}</p>
              {it.layers && (<><span className="label">Layers</span><p className="type-body-medium-regular">{it.layers.join(" → ")}</p></>)}
            </div>
          </div>
          <div className="chartcard-actions two">
            <a className="dlbtn" href={url(it.file!)} download>Download SVG</a>
            <a className="dlbtn" href={url(it.file!)} target="_blank" rel="noreferrer">Open full size</a>
          </div>
        </article>
      ))}
    </div>
  );
}


/** Vector illustration drawn from geometry + colour roles: one tile per variant (On Dark, On Brand). */
function VectorIllustration({ it }: { it: Illustration }) {
  const variants = Object.entries(it.variants ?? {});
  const save = (svg: string, name: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  return (
    <article className="chartcard">
      <header className="chartcard-head"><div><span className="label">VECTOR · {it.id}</span><h3 className="type-heading-small-medium">{it.name}</h3></div></header>
      <div className="illus-variants" style={{ gridTemplateColumns: `repeat(${variants.length}, 1fr)` }}>
        {variants.map(([id, v]) => {
          const svg = illustrationSvg(it, id, true);
          return (
            <div key={id} className="illus-variant">
              <div className="illus-variant-art" dangerouslySetInnerHTML={{ __html: svg }} />
              <div className="illus-variant-bar">
                <span className="type-body-small-medium">{v.label ?? id}</span>
                <span className="illus-variant-actions">
                  <button className="dlbtn" onClick={() => navigator.clipboard.writeText(illustrationSvg(it, id, false))}>Copy SVG</button>
                  <button className="dlbtn" onClick={() => save(illustrationSvg(it, id, false), `${it.id}-${id}.svg`)}>Download</button>
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="chartcard-body"><div><span className="label">Use it for</span><p className="type-body-medium-regular">{it.use}</p></div></div>
    </article>
  );
}

/** People library: cut-out portraits with name and role; copy or download either version. */
export function PeopleLibrary() {
  return (
    <div className="peoplegrid">
      {people.people.map((p) => (
        <div key={p.id} className="persontile">
          <CopyMenu file={p.cutout} format="png" />
          <div className="personart"><img src={url(p.cutout)} alt={p.name} loading="lazy" /></div>
          <div className="personmeta">
            <span className="type-body-medium-semibold">{p.name}</span>
            <span className="type-body-small-regular muted">{p.role ?? p.note ?? ""}</span>
            <span className="type-body-xsmall-regular muted"><code>{p.id}</code> · <a className="link" href={url(p.photo)} download>original</a> · <a className="link" href={url(p.cutout)} download>cut-out</a></span>
          </div>
        </div>
      ))}
    </div>
  );
}
