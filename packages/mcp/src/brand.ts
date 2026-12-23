import { gzipSync } from "node:zlib";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "@brand/core";
import * as icons from "@brand/core/icons";
import * as charts from "@brand/core/charts";
import * as infographicsCore from "@brand/core/infographics";
import * as illustrationsCore from "@brand/core/illustrations";
import * as layouts from "@brand/core/layouts";
import * as arch from "@brand/core/architecture";
import { withLogos } from "@brand/core/logos";
import { productSvg } from "@brand/core/products";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
type Nodes = Record<string, icons.IconNode>;
let lucide: { nodes: Nodes; tags: Record<string, string[]> } | undefined;
/** Lucide data (icon geometry + search tags), loaded once. */
export function lucideData() {
  lucide ??= { nodes: require("lucide-static/icon-nodes.json") as Nodes, tags: require("lucide-static/tags.json") as Record<string, string[]> };
  return lucide;
}

const here = dirname(fileURLToPath(import.meta.url));

/** Brand source folder. Override with BRAND_DIR. Read fresh on every call so edits go live without restart. */
export const BRAND_DIR = resolve(process.env.BRAND_DIR ?? join(here, "../../../brand"));

export type Section = { id: string; title: string; summary: string; status: string; kind?: "page"; subsections: [string, string][] };

function readJson<T = unknown>(file: string): T {
  return JSON.parse(readFileSync(join(BRAND_DIR, file), "utf8")) as T;
}

export function getMeta() {
  return readJson<{ name: string; tagline: string; version: string; updated: string; mcp: { serverName: string; publicUrl: string } }>("brand.json");
}

export function getSections(): Section[] {
  return readJson<Section[]>("sections.json");
}

/** Sections that hold guideline data (excludes site-only pages like Introduction). */
export function getDataSections(): Section[] {
  return getSections().filter((s) => s.kind !== "page");
}

export function getSection(id: string): unknown {
  if (!/^[a-z-]+$/.test(id)) throw new Error(`Unknown section: ${id}`);
  const file = `${id}.json`;
  if (!existsSync(join(BRAND_DIR, file))) throw new Error(`Unknown section: ${id}`);
  // Colour palette/values are stored as references; fill in hex, RGB and CMYK from the live ramps.
  if (id === "color") return core.resolveColorSection(readJson<Color>(file));
  if (id === "logo") return core.resolveLogoSection(readJson(file), readJson<Color>("color.json"));
  if (id === "layouts") return layouts.resolveLayoutsSection(readJson(file), readJson<Color>("color.json"), readJson("logo.json"));
  if (id === "foundations") return core.resolveFoundations(readJson(file), readJson<Color>("color.json"));
  if (id === "architecture") return arch.architectureGuidelines(architecture());
  if (id === "data-viz") {
    const dv = readJson<charts.DataVizData>(file);
    const c = readJson<Color>("color.json");
    const principles = { ...dv.principles, colorRoles: dv.principles.colorRoles.map((r) => ({ ...r, hex: core.resolveColor(c, r.ref).hex })) };
    return { ...dv, principles };
  }
  if (id === "iconography") {
    const ico = readJson<icons.IconographyData>(file);
    const defaultHex = icons.iconHex(ico, readJson<Color>("color.json"));
    return { ...ico, defaults: { ...ico.defaults, colorHex: defaultHex }, library: { ...ico.library, count: Object.keys(lucideData().nodes).length } };
  }
  return readJson(file);
}

export function listAssets(section?: string): { section: string; path: string; bytes: number }[] {
  const root = join(BRAND_DIR, "assets");
  if (!existsSync(root)) return [];
  const out: { section: string; path: string; bytes: number }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith(".")) continue;
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else {
        const rel = relative(root, p);
        out.push({ section: rel.split("/")[0], path: `/brand-assets/${rel}`, bytes: st.size });
      }
    }
  };
  walk(root);
  return section ? out.filter((a) => a.section === section) : out;
}

type Typo = Parameters<typeof core.typeStyles>[0];
type Color = Parameters<typeof core.colorTokens>[0];
const typo = () => readJson<Typo>("typography.json");
const color = () => readJson<Color>("color.json");

export const typeStyles = () => core.typeStyles(typo());
export const colorTokens = () => core.colorTokens(color());
/** Design tokens as CSS custom properties plus one class per allowed style. */
const foundations = () => readJson<core.FoundationsData>("foundations.json");
export const tokensCss = () => core.tokensCss(typo(), color(), foundations());
/** Tokens in W3C Design Tokens (DTCG) shape. */
export const tokensDtcg = () => core.tokensDtcg(typo(), color(), foundations());

export const iconography = () => readJson<icons.IconographyData>("iconography.json");

export function searchIcons(query: string, limit: number) {
  const { nodes, tags } = lucideData();
  return icons.searchIcons(nodes, tags, query, limit).map((name) => ({ name, component: icons.pascalName(name), tags: tags[name] ?? [] }));
}

export function iconSvg(name: string, opts: { color?: string; size?: number; strokeWidth?: number }) {
  const { nodes } = lucideData();
  const node = nodes[name];
  if (!node) throw new Error(`No Lucide icon named "${name}". Use search_icons to find one.`);
  const ico = iconography();
  return icons.iconSvg(name, node, {
    color: icons.iconHex(ico, color(), opts.color),
    size: opts.size ?? ico.defaults.size,
    strokeWidth: opts.strokeWidth ?? ico.defaults.strokeWidth,
  });
}

// ---- Data visualisation references ----
export const dataviz = () => readJson<charts.DataVizData>("data-viz.json");
export const chartRef = (id: string) => {
  if (!dataviz().references.includes(id)) throw new Error(`No chart reference "${id}". Use list_chart_references.`);
  return readJson<charts.ChartReference>(`data-viz/${id}.json`);
};
export const chartRefs = () => dataviz().references.map(chartRef);
const chartCtx = () => charts.chartContext({ color: color(), typo: typo(), dataviz: dataviz(), foundations: foundations() });
export const renderChart = (id: string, data?: unknown) => charts.renderChart(chartRef(id), data, chartCtx());
export const suggestCharts = (q: string) => charts.suggestCharts(q, chartRefs(), dataviz().categories);
export function chartImage(id: string) {
  const ref = chartRef(id);
  const file = join(BRAND_DIR, "assets", ref.image.replace(/^\/brand-assets\//, ""));
  return existsSync(file) ? readFileSync(file).toString("base64") : null;
}

// ---- Layouts (decks + A4 documents) ----
export const layoutsData = () => readJson<layouts.LayoutsData>("layouts.json");
export const layoutTemplate = (id: string) => {
  const t = layoutsData().templates.find((x) => x.id === id);
  if (!t) throw new Error(`No layout template "${id}". Use list_layout_templates.`);
  return t;
};

export function renderDeck(slides: { template?: string; layout?: string; rows?: unknown[]; content?: layouts.SlideContent }[], title?: string) {
  const brand = { color: color(), typo: typo(), logo: readJson<core.LogoData>("logo.json"), foundations: foundations(), clients: clientsData(), partners: partnersData(), assetBase: assetBase(), charts: { dataviz: dataviz(), refs: Object.fromEntries(chartRefs().map((r) => [r.id, r])) }, illustrations: illustrationsBrand(), people: peopleData(), architecture: architecture(), architectureRefs: Object.fromEntries(architecture().references.map((id) => [id, readJson<arch.ArchitectureReference>(`architecture/${id}.json`)])), icons: lucideData().nodes };
  const ids = layoutsData().general.surfaces.map((s) => s.id);
  return layouts.renderDeckHtml(
    layoutsData(),
    slides.map((s) => {
      if (s.layout && !ids.includes(s.layout)) throw new Error(`layout must be one of: ${ids.join(", ")}`);
      if (s.rows) return { template: { id: "custom", family: "deck", kind: "content", title: "Custom slide", renderer: "blocks", surface: s.layout ?? "light", rows: s.rows }, content: s.content, options: { surface: s.layout } };
      return { template: s.template ? layoutTemplate(s.template) : null, content: s.content, options: { surface: s.layout } };
    }),
    brand,
    title
  );
}

export const checkColor = (hex: string) => core.checkColor(color(), hex);

export function renderDocument(pages: { template: string; content?: Record<string, unknown> }[], title?: string) {
  const brand = { color: color(), typo: typo(), logo: readJson<core.LogoData>("logo.json"), foundations: foundations(), clients: clientsData(), partners: partnersData(), assetBase: assetBase(), charts: { dataviz: dataviz(), refs: Object.fromEntries(chartRefs().map((r) => [r.id, r])) }, illustrations: illustrationsBrand(), people: peopleData(), architecture: architecture(), architectureRefs: Object.fromEntries(architecture().references.map((id) => [id, readJson<arch.ArchitectureReference>(`architecture/${id}.json`)])), icons: lucideData().nodes };
  return layouts.renderDocumentHtml(
    layoutsData(),
    pages.map((p) => {
      const t = layoutTemplate(p.template);
      if (t.family !== "document") throw new Error(`"${p.template}" is not an A4 document template`);
      return { template: t, content: p.content };
    }),
    brand,
    title
  );
}

// ---- Client logos ----
export const clientsData = () =>
  existsSync(join(BRAND_DIR, "clients.json")) ? readJson<layouts.ClientsData & { approval?: string }>("clients.json") : { industries: [], logos: [] };
/** Public base URL for assets (MCP URL without /mcp), so rendered HTML can load logos from anywhere. */
const assetBase = () => getMeta().mcp.publicUrl.replace(/\/mcp\/?$/, "");
export function listClientLogos(industry?: string) {
  const d = clientsData();
  const base = assetBase();
  return {
    approval: (d as { approval?: string }).approval,
    industries: d.industries.map((i) => ({ ...i, count: d.logos.filter((l) => l.industry === i.id).length })),
    logos: d.logos
      .filter((l) => !industry || l.industry === industry)
      .map((l) => ({ ...l, url: `${base}/${l.file.replace(/^brand\/assets\//, "brand-assets/")}` })),
  };
}

// ---- Faclon product logos ----
const productLogos = () => readJson<core.LogoData>("logo.json").products ?? { summary: "", items: [], rules: [] };
export function listProductLogos() {
  const d = productLogos(), base = assetBase();
  return { summary: d.summary, rules: d.rules, products: d.items.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases, url: `${base}/${p.file.replace(/^brand\/assets\//, "brand-assets/")}`, svg: productSvg(p) })) };
}

export const partnersData = () =>
  existsSync(join(BRAND_DIR, "partners.json")) ? readJson<layouts.PartnersData>("partners.json") : { partners: [] };
export function listPartnerLogos() {
  const base = assetBase();
  const u = (f: string | null) => (f ? `${base}/${f.replace(/^brand\/assets\//, "brand-assets/")}` : null);
  return partnersData().partners.map((p) => ({ ...p, url: u(p.light) }));
}

// ---- Illustrations ----
export function listIllustrations() {
  const d = readJson<{ items: { id: string; name: string; file: string; format: string; [k: string]: unknown }[] }>("illustration.json");
  const base = assetBase();
  return d.items.map((i) => (i.file ? { ...i, url: `${base}/${i.file.replace(/^brand\/assets\//, "brand-assets/")}` } : { ...i, render: "render_illustration" }));
}

// ---- Infographics ----
export const infographicsIndex = () => readJson<{ references: string[]; categories: { id: string; title: string; question: string }[]; rules: string[] }>("infographics.json");
export const infographicRef = (id: string) => {
  if (!infographicsIndex().references.includes(id)) throw new Error(`No infographic "${id}". Use list_infographics.`);
  return readJson<infographicsCore.InfographicReference>(`infographics/${id}.json`);
};
export const infographicRefs = () => infographicsIndex().references.map(infographicRef);
const publicAsset = (file: string) => `${assetBase()}/${file.replace(/^brand\/assets\//, "brand-assets/")}`;
export const renderInfographic = (id: string, data?: unknown) => infographicsCore.renderInfographic(infographicRef(id), data, chartCtx(), { assetUrl: publicAsset });

// ---- Architecture diagrams ----
const architecture = () => arch.assembleArchitecture({ architecture: readJson("architecture.json"), illustrations: readJson("architecture-illustrations.json"), logo: readJson("logo.json") });
/** Everything needed to describe a diagram: rules, element kinds, data shape, icon set and the reference diagrams. */
export function architectureKit() {
  const { $status, $note, layout, stroke, guide, ...spec } = arch.architectureGuidelines(architecture());
  return { ...spec, references: spec.references.map((id) => readJson<arch.ArchitectureReference>(`architecture/${id}.json`)) };
}
/** Fetch the logos of a diagram, or say which address to replace. */
async function logosOf(data: arch.ArchitectureDiagram) {
  const { diagram, failed } = await withLogos(data, architecture().logos.hosts);
  if (failed.length) throw new Error(`Logo not usable:\n- ${failed.join("\n- ")}\nFind another file, or leave logo out and use an icon with the name.`);
  return diagram;
}
export async function renderArchitecture(data: unknown) {
  const d = await logosOf(data as arch.ArchitectureDiagram), icons = lucideData().nodes;
  if (d.size !== "slide") return arch.renderArchitecture(architecture(), d, chartCtx(), { icons });
  return layouts.renderArchitectureSlide(layoutsData(), d, { color: color(), typo: typo(), logo: readJson<core.LogoData>("logo.json"), foundations: foundations(), charts: { dataviz: dataviz() }, architecture: architecture() }, { icons });
}

/**
 * Link to the page that opens a diagram and downloads it as PowerPoint, PNG or SVG. The diagram is compressed into the part after "#",
 * which browsers never send to a server; gzip's checksum shows when a link was damaged. apps/site/src/pages/OpenDiagram.tsx reads it.
 */
export function architectureLink(data: unknown) {
  const { size, artboard, ratio, description, ...diagram } = data as arch.ArchitectureDiagram;
  // The site only has the architecture icons; any other Lucide icon goes along.
  const known = architecture(), nodes = lucideData().nodes as Record<string, unknown>, icons: Record<string, unknown> = {};
  const collect = (list: { icon?: string; children?: unknown[] }[]) => list.forEach((e) => {
    if (e.icon && !known.icons[e.icon] && !known.iconSet.some((i) => i.id === e.icon)) icons[e.icon] = nodes[e.icon];
    if (e.children) collect(e.children as typeof list);
  });
  collect(diagram.children);
  const packed = gzipSync(JSON.stringify({ diagram, ...(Object.keys(icons).length && { icons }) }), { level: 9 }).toString("base64url");
  return `${assetBase()}/diagram#${packed}`;
}
/** Deck slides with the logos of their diagrams loaded. */
export const loadDeckLogos = <T extends { content?: Record<string, any> }>(slides: T[]) => Promise.all(slides.map(async (s) => (s.content?.diagram ? { ...s, content: { ...s.content, diagram: await logosOf(s.content.diagram) } } : s)));
/** The same link for every architecture slide of a deck. */
export const deckDiagramLinks = (slides: { template?: string; content?: Record<string, any> }[]) => slides.filter((s) => s.template === "deck-architecture-01").flatMap(({ content: c = {} }) => {
  const d = c.diagram ?? (c.reference && readJson<arch.ArchitectureReference>(`architecture/${c.reference}.json`).sample);
  return d ? [architectureLink({ ...d, title: c.title ?? d.title })] : [];
});

/** One illustration of equipment, drawn from a description. */
export function renderArchitectureIllustration({ theme, faclon, background, ...drawing }: arch.ArchitectureDrawing & { theme?: string; faclon?: string[]; background?: boolean }) {
  return arch.renderArchitectureIllustration(architecture(), drawing, chartCtx(), { theme, faclon, background });
}

/** Slide-building kit: colour roles (resolved), block catalogue, rules, icons available. */
export function slideKit() {
  const L = layoutsData() as unknown as { families: { id: string; typography?: unknown; blocks?: { catalog: unknown; rules: string[]; roles: unknown; icons: Record<string, unknown>; tones: unknown } }[]; general: { surfaces: unknown[] } };
  const deck = L.families.find((f) => f.id === "deck")!;
  const c = color();
  const roles = Object.entries(c.usage ?? {}).flatMap(([group, g]) =>
    [...((g as { items?: { token: string; ref: string; use?: string }[] }).items ?? []), ...((g as { light?: { token: string; ref: string; use?: string }[] }).light ?? []), ...((g as { dark?: { token: string; ref: string; use?: string }[] }).dark ?? [])].map((x) => ({ group, token: x.token, ref: x.ref, hex: core.resolveColor(c, x.ref).hex, use: x.use }))
  );
  return { textSizes: deck.typography, colourHierarchy: (c as unknown as { colorHierarchy?: unknown }).colorHierarchy, colourRules: (c as unknown as { rules?: string[] }).rules, colourRoles: roles, surfaces: L.general.surfaces, rules: deck.blocks?.rules, roleMapping: deck.blocks?.roles, blocks: deck.blocks?.catalog, icons: Object.keys(deck.blocks?.icons ?? {}) };
}

const globeGeometry = () => readJson<illustrationsCore.GlobeGeometry>("assets/illustrations/globe-dots.json");
export function renderIllustrationSvg(id: string, variant: string, background = false) {
  const d = readJson<{ items: { id: string; renderer?: string; variants?: Record<string, unknown> }[] }>("illustration.json");
  const item = d.items.find((i) => i.id === id);
  if (!item) throw new Error(`No illustration "${id}". Use list_illustrations.`);
  const geometry = item.id === "presence" ? readJson("assets/illustrations/world-dots.json") : globeGeometry();
  return illustrationsCore.renderIllustration(item, geometry, variant, color(), { background, typo: typo(), foundations: foundations() });
}
export const illustrationsBrand = () => ({ items: readJson<{ items: unknown[] }>("illustration.json").items, geometry: { globe: globeGeometry(), presence: readJson("assets/illustrations/world-dots.json") } });

// ---- People ----
export const peopleData = () => readJson<{ people: { id: string; name: string; role: string | null; photo: string; cutout: string }[]; rules: string[] }>("people.json");
export function listPeople() {
  const base = assetBase(), u = (f: string) => `${base}/${f.replace(/^brand\/assets\//, "brand-assets/")}`;
  const d = peopleData();
  return { rules: d.rules, people: d.people.map((p) => ({ ...p, photoUrl: u(p.photo), cutoutUrl: u(p.cutout) })) };
}
