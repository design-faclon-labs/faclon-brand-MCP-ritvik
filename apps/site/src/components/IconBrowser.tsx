import { useEffect, useMemo, useState } from "react";
import { iconSvg, pascalName, searchIcons, type IconNode } from "@brand/core/icons";
import { iconData, iconDefaultHex } from "../brand";
import { useCopy } from "./ui";

type Lucide = { nodes: Record<string, IconNode>; tags: Record<string, string[]> };
let cache: Promise<Lucide> | undefined;
/** Lucide data is large, so it loads in its own chunk when this page opens. */
const loadLucide = () =>
  (cache ??= Promise.all([import("lucide-static/icon-nodes.json"), import("lucide-static/tags.json")]).then(([n, t]) => ({
    nodes: n.default as unknown as Record<string, IconNode>,
    tags: t.default as unknown as Record<string, string[]>,
  })));

export function useLucide() {
  const [data, setData] = useState<Lucide | null>(null);
  useEffect(() => { loadLucide().then(setData); }, []);
  return data;
}

const PAGE = 240;

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function svgToPng(svg: string, size: number, scale = 4): Promise<Blob> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size * scale;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? res(b) : rej(new Error("PNG failed"))), "image/png");
    };
    img.onerror = rej;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

const Svg = ({ html, className }: { html: string; className?: string }) => <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;

export function IconBrowser() {
  const lucide = useLucide();
  const d = iconData.defaults;
  const [query, setQuery] = useState("");
  const hex = iconDefaultHex;
  const [size, setSize] = useState(d.size);
  const [stroke, setStroke] = useState(d.strokeWidth);
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<string | null>(null);
  const { copied, copy } = useCopy();

  const results = useMemo(() => (lucide ? searchIcons(lucide.nodes, lucide.tags, query) : []), [lucide, query]);
  useEffect(() => setLimit(PAGE), [query]);

  if (!lucide) return <p className="type-body-medium-regular muted">Loading icons…</p>;

  const opts = { color: hex, size, strokeWidth: stroke };
  const sel = selected && lucide.nodes[selected] ? selected : null;
  const selSvg = sel ? iconSvg(sel, lucide.nodes[sel], opts) : "";
  const jsx = sel ? `<${pascalName(sel)} color="${hex}" size={${size}} strokeWidth={${stroke}} />` : "";

  return (
    <div className="icons">
      <div className="icons-bar">
        <input
          className="icons-search"
          placeholder={`Search ${Object.keys(lucide.nodes).length.toLocaleString()} icons`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="sel">
          <span>Size</span>
          <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {iconData.sizes.map((s) => <option key={s} value={s}>{s}px</option>)}
          </select>
        </label>
        <label className="sel">
          <span>Stroke</span>
          <select value={stroke} onChange={(e) => setStroke(Number(e.target.value))}>
            {iconData.strokeWidths.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>

      {sel && (
        <div className="icon-detail">
          <div className="icon-detail-art"><Svg html={iconSvg(sel, lucide.nodes[sel], { ...opts, size: 96 })} /></div>
          <div className="icon-detail-info">
            <div>
              <h3 className="type-heading-small-medium">{sel}</h3>
              <p className="mono muted">{pascalName(sel)} · {size}px · stroke {stroke} · {hex}</p>
              {lucide.tags[sel]?.length ? <p className="type-body-small-regular muted">{lucide.tags[sel].slice(0, 10).join(", ")}</p> : null}
            </div>
            <div className="icon-actions">
              <button onClick={() => copy(selSvg, "svg")}>{copied === "svg" ? "Copied" : "Copy SVG"}</button>
              <button onClick={() => copy(jsx, "jsx")}>{copied === "jsx" ? "Copied" : "Copy React"}</button>
              <button onClick={() => copy(sel, "name")}>{copied === "name" ? "Copied" : "Copy name"}</button>
              <button onClick={() => save(new Blob([selSvg], { type: "image/svg+xml" }), `${sel}.svg`)}>Download SVG</button>
              <button onClick={async () => save(await svgToPng(selSvg, size), `${sel}.png`)}>Download PNG</button>
            </div>
          </div>
        </div>
      )}

      <p className="type-body-small-regular muted">
        {results.length.toLocaleString()} {results.length === 1 ? "icon" : "icons"}{query ? ` for “${query}”` : ""}
      </p>
      <div className="icon-grid">
        {results.slice(0, limit).map((n) => (
          <button key={n} className={`icon-tile${n === sel ? " on" : ""}`} onClick={() => setSelected(n)} title={n}>
            <Svg html={iconSvg(n, lucide.nodes[n], { color: hex, size: 24, strokeWidth: stroke })} />
            <span>{n}</span>
          </button>
        ))}
      </div>
      {results.length > limit && (
        <button className="btn more" onClick={() => setLimit((l) => l + PAGE)}>Show more ({(results.length - limit).toLocaleString()} left)</button>
      )}
    </div>
  );
}
