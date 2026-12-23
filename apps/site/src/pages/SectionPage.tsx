import { productSvg, type ProductLogo } from "@brand/core/products";
import { type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { brand, colors, data, dataviz, iconData, layouts, logoData, clients, mcpUrl, sectionList, styleClass, type, weightName, infographics, architecture, technologies } from "../brand";
import { LogoInline, logoPng, logoSvg } from "../components/LogoArt";
import { IconBrowser } from "../components/IconBrowser";
import { ChartGallery, ChartRoles } from "../components/ChartGallery";
import { BorderWidthScale, ElevationScale, RadiusScale, SpacingScale } from "../components/Foundations";
import { ArchitectureGuide, ArchitectureTopics } from "../components/ArchitectureGallery";
import { InfographicGallery } from "../components/InfographicGallery";
import { ClientLibrary, CobrandExamples, IllustrationLibrary, PartnerLibrary, TechnologyLibrary, PeopleLibrary } from "../components/Clients";
import { DeckMaster, DeckTextSizes, DocMaster, GenericLayouts, SurfaceCards, TemplateGallery } from "../components/Layouts";
import { Block, CodeBlock, CopyField, Details, Pending, Status, useCopy } from "../components/ui";
import { ColorHierarchy, ColorRoles, Tabs } from "../components/ColorRoles";
import { useState } from "react";

type Renderer = (sub: string) => ReactNode | null;

function TypefaceCards() {
  return (
    <div className="cards">
      {Object.entries(type.families).map(([key, f]) => (
        <div key={key} className="card specimen">
          <span className="label">{f.roles.join(" · ")}</span>
          <div className="glyph" style={{ fontFamily: `"${f.name}", ${f.fallback}`, fontWeight: f.weights[1] ?? f.weights[0] }}>AaBb</div>
          <div className="specimen-foot">
            <div>
              <h3 className="type-heading-small-medium">{f.name}</h3>
              <p className="type-body-small-regular muted">{f.weights.map(weightName).join(" · ")}</p>
            </div>
            {f.source && <a className="btn" href={f.source} target="_blank" rel="noreferrer">Get font</a>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Specimen sheet: every size, in every permitted weight. */
function TypeScale() {
  return (
    <div className="specimens">
      {type.groups.map((g) => (
        <div key={g.id} className="spec-group">
          <div className="spec-group-head">
            <span className="label">{g.title} · {type.families[g.family].name}</span>
            {g.use && <span className="type-body-small-regular muted">{g.use}</span>}
          </div>
          {g.sizes.map((z) => (
            <div key={z.token} className="spec-row">
              <div className="spec-meta">
                <span className="type-body-small-semibold">{z.label}</span>
                <span className="mono muted">{z.size} / {z.lineHeight}</span>
              </div>
              <div className="spec-samples">
                {g.weights.map((w) => (
                  <div key={w} className={`spec-line ${styleClass(z.token, w)}`}>
                    {g.title} {z.label} {weightName(w)}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Rules({ rules }: { rules: string[] }) {
  return rules.length ? <ul className="rules">{rules.map((r) => <li key={r}>{r}</li>)}</ul> : null;
}

const CopyIcon = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.1" />
    <path d="M8.5 1.5h-6a1 1 0 0 0-1 1v6" fill="none" stroke="currentColor" strokeWidth="1.1" />
  </svg>
);

/** Key colours as large cards; HEX / RGB / CMYK copy row under each. */
function KeyPalette() {
  const { copied, copy } = useCopy();
  return (
    <div className="keypal">
      {colors.palette.map((c) => {
        const values: [string, string][] = [
          ["HEX", c.hex],
          ["RGB", `rgb(${c.rgb.join(", ")})`],
          ["CMYK", `cmyk(${c.cmyk.map((v) => v + "%").join(", ")})`],
        ];
        return (
          <div key={c.token} className="keycard">
            <div className="keycard-color" style={{ background: c.hex }} />
            <div className="keycard-info">
              <span className="type-body-medium-medium">{c.name}</span>
              <span className="mono muted">{c.hex}</span>
            </div>
            <div className="keycard-copy">
              {values.map(([label, v]) => (
                <button key={label} onClick={() => copy(v)} title={v}>
                  <CopyIcon /> {copied === v ? "Copied" : label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const DownloadIcon = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
    <path d="M6 1.5v6m0 0L3.5 5M6 7.5 8.5 5M2 10.5h8" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Logo / mark variants as tiles; copy or download each as SVG or PNG. */
function LogoTiles({ set }: { set: "logo" | "markOnly" }) {
  const { copied, copy } = useCopy();
  const group = logoData[set];
  if (!group) return null;
  const slug = brand.name.toLowerCase().replace(/\s+/g, "-");
  return (
    <div className="logotiles" style={{ gridTemplateColumns: `repeat(${Math.min(group.variants.length, 3)}, minmax(0, 1fr))` }}>
      {group.variants.map((v) => {
        const kind = set === "logo" ? "lockup" : "mark";
        const color = v.color.hex;
        const file = `${slug}-${set === "logo" ? "logo" : "mark"}-${v.id}`;
        const key = (k: string) => `${file}:${k}`;
        const actions: [string, string, () => void, boolean][] = [
          ["SVG", "copy-svg", () => copy(logoSvg(kind, color), key("copy-svg")), false],
          ["PNG", "copy-png", () => navigator.clipboard.write([new ClipboardItem({ "image/png": logoPng(kind, color) })]).then(() => copy(null, key("copy-png")), () => copy(null, key("copy-png-failed"))), false],
          ["SVG", "dl-svg", () => save(new Blob([logoSvg(kind, color)], { type: "image/svg+xml" }), `${file}.svg`), true],
          ["PNG", "dl-png", async () => save(await logoPng(kind, color), `${file}.png`), true],
        ];
        return (
          <div key={v.id} className="logotile">
            <div className="logotile-art" style={{ background: v.background.hex }}>
              <LogoInline kind={kind} color={color} height={set === "logo" ? 52 : 64} />
            </div>
            <div className="logotile-label type-body-small-regular">{v.label}</div>
            <div className="logotile-actions">
              {actions.map(([label, k, run, dl]) => (
                <button key={k} onClick={run}>
                  {dl ? <DownloadIcon /> : <CopyIcon />} {copied === key(k) ? "Copied" : copied === key(`${k}-failed`) ? "Blocked" : label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Faclon product logos in their own colours; copy or download each as SVG or PNG. */
function ProductLogos() {
  const { copied, copy } = useCopy();
  const products = logoData.products;
  if (!products) return null;
  const png = (p: ProductLogo) => new Promise<Blob>((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 512;
      c.getContext("2d")!.drawImage(img, 0, 0, 512, 512);
      c.toBlob((b) => (b ? res(b) : rej(new Error("no image"))), "image/png");
    };
    img.onerror = rej;
    img.src = `data:image/svg+xml,${encodeURIComponent(productSvg(p, 512))}`;
  });
  return (
    <>
      <p className="type-body-medium-regular muted">{products.summary}</p>
      <div className="logotiles products">
        {products.items.map((p) => {
          const key = (k: string) => `${p.id}:${k}`;
          const actions: [string, string, () => void, boolean][] = [
            ["SVG", "copy-svg", () => copy(productSvg(p), key("copy-svg")), false],
            ["PNG", "copy-png", () => navigator.clipboard.write([new ClipboardItem({ "image/png": png(p) })]).then(() => copy(null, key("copy-png")), () => copy(null, key("copy-png-failed"))), false],
            ["SVG", "dl-svg", () => save(new Blob([productSvg(p)], { type: "image/svg+xml" }), `${p.id}.svg`), true],
            ["PNG", "dl-png", async () => save(await png(p), `${p.id}.png`), true],
          ];
          return (
            <div key={p.id} className="logotile">
              <div className="logotile-art" dangerouslySetInnerHTML={{ __html: productSvg(p, 72) }} />
              <div className="logotile-label type-body-small-regular">{p.name}</div>
              <div className="logotile-actions">
                {actions.map(([label, k, run, dl]) => (
                  <button key={k} onClick={run} aria-label={`${dl ? "Download" : "Copy"} ${p.name} ${label}`}>
                    {dl ? <DownloadIcon /> : <CopyIcon />} {copied === key(k) ? "Copied" : copied === key(`${k}-failed`) ? "Blocked" : label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <Rules rules={products.rules} />
    </>
  );
}

/** Every key value in one table; click a cell to copy it. */
function ColorValues() {
  const { copied, copy } = useCopy();
  const Cell = ({ value, shown }: { value: string; shown: string }) => (
    <td>
      <button className="valcell" onClick={() => copy(value)} title={`Copy ${value}`}>
        <CopyIcon /> {copied === value ? "Copied" : shown}
      </button>
    </td>
  );
  return (
    <table className="valtable">
      <thead>
        <tr><th>Color</th><th>HEX</th><th>RGB</th><th>CMYK</th></tr>
      </thead>
      <tbody>
        {colors.values.map((c) => (
          <tr key={c.token}>
            <td><span className="valname"><i style={{ background: c.hex }} />{c.name}</span></td>
            <Cell value={c.hex} shown={c.hex} />
            <Cell value={`rgb(${c.rgb.join(", ")})`} shown={`RGB(${c.rgb.join(", ")})`} />
            <Cell value={`cmyk(${c.cmyk.map((v) => v + "%").join(", ")})`} shown={c.cmyk.join(", ")} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Ramps for every colour family, one tab at a time. */
function ColorRamps() {
  const [id, setId] = useState(colors.groups[0]?.id ?? "brand");
  return (
    <div className="usage-section">
      <Tabs value={id} onChange={setId} options={colors.groups.map((g) => [g.id, g.title ?? g.id] as [string, string])} />
      <ColorRamp id={id} />
    </div>
  );
}

/** One colour family: solid ramp (base outlined) and its alpha steps. */
function ColorRamp({ id }: { id: string }) {
  const g = colors.groups.find((x) => x.id === id);
  if (!g) return null;
  return (
    <div className="ramp">
      <div className="ramp-row">
        {Object.entries(g.ramp).map(([step, v]) => (
          <div key={step} className="sw">
            <div className={`sw-chip${step === g.base ? " base" : ""}`} style={{ background: v }} />
            <span className="sw-name">{step}{step === g.base ? " · base" : ""}</span>
            <span className="sw-hex">{v}</span>
          </div>
        ))}
      </div>
      {g.alpha && (
        <div className="ramp-row">
          {Object.entries(g.alpha).map(([step, a]) => (
            <div key={step} className="sw">
              <div className="sw-chip alpha"><i style={{ background: a.of, opacity: a.opacity }} /></div>
              <span className="sw-name">{step}</span>
              <span className="sw-hex">{a.of} · {Math.round(a.opacity * 100)}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Connect() {
  const url = mcpUrl();
  const name = brand.mcp.serverName;
  const clients: Record<string, { note: string; code: string }> = {
    "Claude Code": { note: "Run in your terminal:", code: `claude mcp add --transport http ${name} ${url}` },
    Claude: { note: "Settings → Connectors → Add custom connector, then paste:", code: url },
    Cursor: { note: "Add to ~/.cursor/mcp.json:", code: JSON.stringify({ mcpServers: { [name]: { url } } }, null, 2) },
    "VS Code": { note: "Add to .vscode/mcp.json:", code: JSON.stringify({ servers: { [name]: { type: "http", url } } }, null, 2) },
    Local: {
      note: "From a clone of this repo (stdio):",
      code: JSON.stringify({ mcpServers: { [name]: { command: "node", args: ["<repo>/packages/mcp/dist/stdio.js"] } } }, null, 2),
    },
  };
  const [tab, setTab] = useState("Claude Code");
  return (
    <>
      <CopyField label="MCP server URL" value={url} />
      <div className="tabs">
        {Object.keys(clients).map((k) => (
          <button key={k} className={k === tab ? "active" : ""} onClick={() => setTab(k)}>{k}</button>
        ))}
      </div>
      <p className="type-body-medium-regular muted">{clients[tab].note}</p>
      <CodeBlock code={clients[tab].code} />
    </>
  );
}

const tools = [
  ["get_brand_overview", "Brand name, version and every section with its status. Agents call this first."],
  ["get_guidelines", "Full rules and values for one section (colour, typography, logo, layouts…)."],
  ["get_tokens", "Exact values as CSS variables or W3C design tokens."],
  ["list_assets", "Logo files and other brand assets."],
  ["list_product_logos", "Logos of the Faclon products, as URL and SVG, with their rules."],
  ["list_technology_logos", "Logos of third-party platforms and vendors for diagrams and slides."],
  ["check_colour", "Is a hex in the palette? If not, the nearest palette colours."],
  ["search_icons", "Find icons in the Lucide library by meaning."],
  ["get_icon", "SVG for one icon, Grey by default."],
  ["list_chart_references", "Chart reference library by category."],
  ["suggest_chart", "Recommend a chart for a question or dataset."],
  ["get_chart_reference", "Full chart reference: rules, data shape and a Faclon rendering."],
  ["render_chart", "Render a reference chart with your data, in Faclon colours."],
  ["get_architecture_kit", "Architecture diagram rules, elements, icon set and reference diagrams."],
  ["render_architecture_diagram", "Draw an architecture diagram from its parts; layout and legend are automatic."],
  ["list_layout_templates", "Deck and A4 document templates by kind."],
  ["get_layout_template", "Full template: grid, logo, slots and rules."],
  ["render_deck", "Build deck slides (HTML) on the fixed deck master."],
  ["render_document", "Build A4 report pages (HTML) from the report templates."],
];

const illustrationItems = ((data.illustration as { items?: unknown[] })?.items ?? []) as Parameters<typeof IllustrationLibrary>[0]["items"];
const renderers: Record<string, Renderer> = {
  imagery: (sub) => (sub === "people" ? <PeopleLibrary /> : null),
  illustration: (sub) =>
    sub === "library" ? <IllustrationLibrary items={illustrationItems} /> :
    sub === "usage" ? <Rules rules={((data.illustration as { rules?: string[] })?.rules) ?? []} /> : null,
  foundations: (sub) =>
    sub === "spacing" ? <SpacingScale /> : sub === "radius" ? <RadiusScale /> : sub === "border-width" ? <BorderWidthScale /> : sub === "elevation" ? <ElevationScale /> : null,
  layouts: (sub) =>
    sub === "general" ? (<><Rules rules={layouts.general.rules} /><SurfaceCards /></>) : null,
  infographics: (sub) =>
    sub === "library" ? <InfographicGallery /> : sub === "rules" ? <Rules rules={infographics.rules} /> : null,
  architecture: (sub) => {
    const topic = architecture.guide.find((t) => t.id === sub);
    return topic ? <ArchitectureGuide topic={topic} /> : sub === "rules" ? <Rules rules={architecture.rules} /> : null;
  },
  "data-viz": (sub) =>
    sub === "principles" ? (<><ChartRoles /><Rules rules={dataviz.principles.rules} /></>) : sub === "gallery" ? <ChartGallery /> : null,
  iconography: (sub) =>
    sub === "library" ? (
      <>
        <p className="type-body-medium-regular muted">
          Every icon comes from <a className="link" href={iconData.library.url} target="_blank" rel="noreferrer">{iconData.library.name}</a>.
          Icons are Grey by default. Pick a size and stroke, then copy or download.
        </p>
        <IconBrowser />
      </>
    ) : sub === "usage" ? <Rules rules={iconData.rules} /> : null,
  logo: (sub) =>
    sub === "logo" ? <LogoTiles set="logo" /> : sub === "mark" ? <LogoTiles set="markOnly" /> : sub === "products" ? <ProductLogos /> :
    sub === "cobrand" ? (<><p className="type-body-medium-regular muted">{(logoData as { cobrand?: { summary: string } }).cobrand?.summary}</p><CobrandExamples /><Rules rules={(logoData as { cobrand?: { rules: string[] } }).cobrand?.rules ?? []} /></>) : null,
  clients: (sub) =>
    sub === "library" ? <ClientLibrary /> :
    sub === "partners" ? (<><p className="type-body-medium-regular muted">Partner logos for the Faclon | partner co-brand lockup (see Logo → Co-branding). AI tools pass a partner by id, e.g. <code>hpe</code>.</p><PartnerLibrary /></>) :
    sub === "technologies" ? (<><p className="type-body-medium-regular muted">{technologies.summary}</p><TechnologyLibrary /><Rules rules={technologies.rules} /></>) :
    sub === "usage" ? (
      <Rules rules={["Use the logo files exactly as provided — never recolour, redraw or crop a client logo.", "Logos tagged PNG or JPEG are images, not vectors: use them at or below their natural size.", "On a deck, use the Clients template; for one industry, pass its id (e.g. metals).", "A company listed in two industries appears once on a slide."]} />
    ) : null,
  typography: (sub) =>
    sub === "typefaces" ? <TypefaceCards /> : sub === "scale" ? <TypeScale /> : sub === "rules" ? <Rules rules={type.rules} /> : null,
  color: (sub) =>
    sub === "palette" ? <KeyPalette /> : sub === "hierarchy" ? <ColorHierarchy /> : sub === "roles" ? <ColorRoles /> : sub === "ramps" ? <ColorRamps /> :
    sub === "values" ? <Details label="all colour values"><ColorValues /></Details> : sub === "usage" ? <Details label="all colour rules"><Rules rules={colors.rules} /></Details> : null,
  "ai-guidelines": (sub) =>
    sub === "connect" ? <Connect /> :
    sub === "tools" ? (
      <table className="table"><tbody>{tools.map(([t, d]) => <tr key={t}><td><code>{t}</code></td><td className="muted">{d}</td></tr>)}</tbody></table>
    ) :
    sub === "rules" ? (
      <ul className="rules">
        <li>Read the overview and the relevant sections before designing anything.</li>
        <li>Use only colors, fonts and sizes returned by the MCP. Never invent values.</li>
        <li>When a section is pending, say so instead of guessing.</li>
        <li>Use logo and asset files as provided. Never redraw them.</li>
      </ul>
    ) : null,
};

function Exports() {
  return (
    <>
      <Block id="tokens" title="Design tokens">
        <div className="cards">
          {[["tokens.css", "/tokens.css", "CSS custom properties and type classes"], ["tokens.json", "/tokens.json", "W3C design tokens (DTCG)"]].map(([n, href, d]) => (
            <a key={n} className="card dl" href={href} target="_blank" rel="noreferrer">
              <span className="mono">{n}</span><span className="type-body-small-regular muted">{d}</span>
            </a>
          ))}
        </div>
      </Block>
      <Block id="downloads" title="Brand assets"><Pending what="Downloadable assets" /></Block>
      <Block id="pdf" title="PDF guidelines"><Pending what="The PDF guidelines" /></Block>
    </>
  );
}

/** Sections whose subsections are their own pages (e.g. Layouts → Deck). */
const subPages: Record<string, Record<string, { summary: string; count: string; render: () => ReactNode }>> = {
  layouts: Object.fromEntries(
    layouts.families.map((f) => {
      const n = layouts.templates.filter((t) => t.family === f.id).length;
      return [
        f.id,
        {
          summary: (f as { summary?: string }).summary ?? "",
          count: `${n} template${n === 1 ? "" : "s"}`,
          render: () => (
            <>
              {f.id === "deck" && <Block id="rules" title="Deck rules"><DeckMaster /></Block>}
              {f.id === "deck" && <Block id="text-sizes" title="Text sizes"><DeckTextSizes /></Block>}
              {f.id === "deck" && <Block id="generic" title="Generic layouts"><GenericLayouts /></Block>}
              {f.id === "document" && <Block id="rules" title="Document rules"><DocMaster /></Block>}
              <Block id="templates" title={f.id === "deck" ? "Section templates" : "Templates"}><TemplateGallery family={f.id} /></Block>
            </>
          ),
        },
      ];
    })
  ),
};

export function SubPage() {
  const { id = "", sub = "" } = useParams();
  const s = sectionList.find((x) => x.id === id);
  const entry = s?.subsections.find(([k]) => k === sub);
  const page = subPages[id]?.[sub];
  if (!s || !entry || !page) return <header className="pagehead"><h1 className="type-display-small-medium">Not found</h1></header>;
  return (
    <>
      <header className="pagehead">
        <Link to={`/${id}`} className="crumb label">{s.title} /</Link>
        <h1 className="type-display-small-medium">{entry[1]}</h1>
        <p className="type-body-medium-regular muted lead">{page.summary}</p>
      </header>
      {page.render()}
    </>
  );
}

export function SectionPage() {
  const { id = "" } = useParams();
  const s = sectionList.find((x) => x.id === id);
  if (!s) return <header className="pagehead"><h1 className="type-display-small-medium">Not found</h1></header>;
  const render = renderers[id];
  return (
    <>
      <header className="pagehead">
        <h1 className="type-display-small-medium">{s.title}</h1>
        <p className="type-body-medium-regular muted lead">{s.summary}</p>
        {s.kind !== "page" && <Status status={s.status} />}
      </header>
      {id === "architecture" && <ArchitectureTopics items={s.subsections} />}
      {id === "exports" ? <Exports /> : s.subsections.filter(([, , k]) => k !== "page").map(([sub, label]) => (
        <Block key={sub} id={sub} title={label}>{render?.(sub) ?? <Pending what={label} />}</Block>
      ))}
      {s.subsections.some(([, , k]) => k === "page") && (
        <Block id="categories" title="Categories">
          <div className="catcards">
            {s.subsections.filter(([, , k]) => k === "page").map(([sub, label]) => (
              <Link key={sub} to={`/${id}/${sub}`} className="catcard">
                <span className="type-heading-small-medium">{label}</span>
                <span className="type-body-medium-regular muted">{subPages[id]?.[sub]?.summary ?? ""}</span>
                <span className="label">{subPages[id]?.[sub]?.count ?? ""} · Open →</span>
              </Link>
            ))}
          </div>
        </Block>
      )}
      {data[id] !== undefined && (
        <Block id="data" title="Raw data">
          <p className="type-body-medium-regular muted">What the MCP returns for <code>get_guidelines("{id}")</code>.</p>
          <CodeBlock code={JSON.stringify(data[id], null, 2)} />
        </Block>
      )}
    </>
  );
}
