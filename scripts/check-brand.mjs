// Brand consistency check: every colour/type reference used by the site and the MCP
// must resolve against brand/. Run: npm run check  (also runs before every build).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, typeStyles, resolveColorSection, tokensCss, resolveFoundations, resolveTokens } from "@brand/core";
import { chartContext, renderChart } from "@brand/core/charts";
import { assembleArchitecture } from "@brand/core/architecture";
import { validateLayouts, renderSlide, renderDocPage, renderArchitectureSlide } from "@brand/core/layouts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const json = (f) => JSON.parse(readFileSync(join(root, "brand", f), "utf8"));
const typo = json("typography.json");
const color = json("color.json");

// Collect what the website uses.
const files = [];
const walk = (d) => readdirSync(d).forEach((n) => { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(n) && files.push(p); });
walk(join(root, "apps/site/src"));
const src = files.map((f) => readFileSync(f, "utf8")).join("\n");

const weights = Object.values(typo.weightNames).map((w) => w.toLowerCase()).join("|");
const usedStyles = [...new Set([...src.matchAll(new RegExp(`type-([a-z0-9]+-[a-z0-9]+-(?:${weights}))\\b`, "g"))].map((m) => m[1]))];
const usedRoles = [...new Set([...src.matchAll(/var\(--font-([a-z]+)\)/g)].map((m) => m[1]))].filter((r) => r !== "mono");
const themeBlock = readFileSync(join(root, "apps/site/src/brand.ts"), "utf8").match(/siteThemeRefs[^{]*\{([^}]*)\}/)?.[1] ?? "";
const usedColors = [...themeBlock.matchAll(/:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]);

const logo = json("logo.json");
const iconography = json("iconography.json");
const errs = validate(typo, color, { colors: usedColors, typeStyles: usedStyles, fontRoles: usedRoles, logo, iconography });
try { resolveColorSection(color); tokensCss(typo, color); } catch (e) { errs.push(e.message); }

// Every chart reference must render with the live palette + type scale.
const dataviz = json("data-viz.json");
let charts = 0;
try {
  const foundations = json("foundations.json");
  const ctx = chartContext({ color, typo, dataviz, foundations });
  for (const id of dataviz.references) {
    try { renderChart(json(`data-viz/${id}.json`), null, ctx); charts++; } catch (e) { errs.push(`chart ${id}: ${e.message}`); }
  }
} catch (e) { errs.push(`data-viz roles: ${e.message}`); }

// Every infographic must render, and every file it references must exist.
let infos = 0;
try {
  const { renderInfographic, infographicFiles } = await import("@brand/core/infographics");
  const ctx = chartContext({ color, typo, dataviz, foundations: json("foundations.json") });
  for (const id of json("infographics.json").references) {
    try {
      const ref = json(`infographics/${id}.json`);
      renderInfographic(ref, null, ctx);
      for (const f of infographicFiles(ref.sample)) if (!existsSync(join(root, f))) errs.push(`infographic ${id}: missing ${f}`);
      infos++;
    } catch (e) { errs.push(`infographic ${id}: ${e.message}`); }
  }
} catch (e) { errs.push(`infographics: ${e.message}`); }

const architectureSpec = () => assembleArchitecture({ architecture: json("architecture.json"), illustrations: json("architecture-illustrations.json"), logo: json("logo.json"), technologies: json("technologies.json") });
// Every architecture diagram must render in each theme and size, and embedded icons must match Lucide.
let diagrams = 0, figures = 0;
try {
  const { renderArchitecture, renderArchitectureIllustration } = await import("@brand/core/architecture");
  const spec = architectureSpec();
  const lucide = JSON.parse(readFileSync(join(root, "node_modules/lucide-static/icon-nodes.json"), "utf8"));
  for (const [n, node] of Object.entries(spec.icons)) if (JSON.stringify(node) !== JSON.stringify(lucide[n])) errs.push(`architecture icon "${n}" differs from the Lucide library`);
  for (const i of [...spec.iconSet, ...Object.values(spec.badges)]) if (!spec.icons[i.icon]) errs.push(`architecture icon set: "${i.icon}" is not embedded in icons`);
  const ctx = chartContext({ color, typo, dataviz, foundations: json("foundations.json") });
  for (const id of spec.references) for (const theme of Object.keys(spec.themes)) for (const size of Object.keys(spec.sizes))
    try {
      const data = { ...json(`architecture/${id}.json`).sample, theme, size };
      const svg = size === "slide" ? renderArchitectureSlide(json("layouts.json"), data, { color, typo, logo, foundations: json("foundations.json"), charts: { dataviz }, architecture: spec }) : renderArchitecture(spec, data, ctx);
      if (/NaN|undefined/.test(svg)) throw new Error("has empty values");
      const small = size === "slide" && [...svg.matchAll(/font-size="([\d.]+)"/g)].some(([, n]) => n < 14);
      if (small) throw new Error("has text below the 14 px deck minimum");
      diagrams++;
    } catch (e) { errs.push(`architecture ${id} (${theme}, ${size}): ${e.message}`); }
  // Illustrations use only tones the themes define, and their points sit on the 8 px grid.
  for (const i of spec.illustrations) {
    for (const [name, t] of Object.entries(spec.themes)) for (const s of i.shapes) for (const tone of [s.fill, s.stroke]) if (tone && tone !== "none" && !(s.part ? t.illustration[tone] && t.illustrationFaclon[tone] : t.illustration[tone])) errs.push(`illustration ${i.id}: tone "${tone}" is not in themes.${name}.illustration`);
    for (const p of i.points) if (p.x % 8) errs.push(`illustration ${i.id}: point ${p.id} is off the 8 px grid`);
    if (i.width % 16) errs.push(`illustration ${i.id}: width must be a multiple of 16`);
  }
  // The drawing format in the guide must work: both example descriptions, alone in each theme and inside a diagram.
  for (const d of spec.illustrationDrawing.examples) for (const theme of Object.keys(spec.themes)) try {
    renderArchitectureIllustration(spec, d, ctx, { theme, faclon: ["a"] });
    renderArchitecture(spec, { title: d.label, theme, illustrations: [d], children: [{ id: "x", title: d.label, illustration: d.id, points: { a: "Level" }, faclon: ["a"] }, { id: "y", title: "Gateway", kind: "faclon" }], connectors: [{ from: "x.a", to: "y" }] }, ctx);
  } catch (e) { errs.push(`architecture drawing example ${d.id} (${theme}): ${e.message}`); }
  for (const t of Object.values(spec.themes)) for (const c of Object.values(t.illustration)) if (!/^(grey-\d+|bg-(white|dark))$/.test(c)) errs.push(`architecture illustration tones must be neutral, not "${c}"`);
  for (const t of Object.values(spec.themes)) for (const c of Object.values(t.illustrationFaclon)) if (!/^brand-\d+$/.test(c)) errs.push(`architecture illustrationFaclon tones must be Brand, not "${c}"`);
  // Guide figures: every one named in the guide exists and renders, and none is left out.
  const { architectureFigures, renderArchitectureFigure } = await import("@brand/core/architecture-figures");
  const named = spec.guide.flatMap((t) => t.parts.flatMap((p) => [...(p.figures ?? []), ...(p.terms ?? []).map((x) => ({ id: x.figure }))])).map((f) => f.id);
  for (const id of [...named, ...spec.illustrations.map((i) => `library:${i.id}`)]) try { if (/NaN|undefined/.test(renderArchitectureFigure(spec, id, ctx, { logo: json("logo.json") }))) throw new Error("has empty values"); figures++; } catch (e) { errs.push(`architecture figure ${id}: ${e.message}`); }
  for (const id of Object.keys(architectureFigures)) if (!named.includes(id)) errs.push(`architecture figure "${id}" is not used in the guide`);
  const topics = json("sections.json").find((s) => s.id === "architecture").subsections.map(([id]) => id);
  for (const t of spec.guide) if (!topics.includes(t.id)) errs.push(`architecture guide topic "${t.id}" is not in sections.json`);
  for (const t of spec.guide) for (const p of t.parts) for (const cell of (p.table?.rows ?? []).flat()) for (const [ref] of cell.matchAll(/\b(?:bg|text|border)-(?!width)[a-z-]+\b/g)) ctx.hex(ref);
} catch (e) { errs.push(`architecture: ${e.message}`); }

const layoutsJ = json("layouts.json");
// Deck text sizes: every type style used on a deck slide (master, blocks, templates, charts on slides) is at or above the minimum.
{
  const sizes = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x.size]));
  const deckF = layoutsJ.families.find((f) => f.id === "deck");
  const min = deckF.typography?.minimum?.size ?? 14;
  for (const r of deckF.typography?.roles ?? []) if (sizes[r.style] === undefined) errs.push(`deck text sizes: role "${r.role}" uses unknown style ${r.style}`);
  const bad = [];
  const walk = (o, path) => { if (!o || typeof o !== "object") return; for (const [k, v] of Object.entries(o)) { if (typeof v === "string" && sizes[v] !== undefined) { if (sizes[v] < min) bad.push(`${path.concat(k).join(".")} = ${v} (${sizes[v]} px)`); } else walk(v, path.concat(k)); } };
  walk({ master: deckF.master, blocks: { type: deckF.blocks?.type } }, ["deck"]);
  for (const t of layoutsJ.templates.filter((t) => t.family === "deck")) {
    walk({ ...t, sample: undefined }, [t.id]);
    // Charts placed on slides: reference type styles after the block's overrides.
    const charts = [];
    const find = (o) => { if (!o || typeof o !== "object") return; if (o.type === "chart" && o.reference) charts.push(o); for (const v of Object.values(o)) find(v); };
    find(t.rows); if (t.sample?.chart?.reference) charts.push(t.sample.chart);
    for (const b of charts) { const ref = json(`data-viz/${b.reference}.json`); walk({ typography: { ...ref.typography, ...(b.typography ?? {}) } }, [t.id, `chart:${b.reference}`]); }
  }
  for (const x of bad) errs.push(`deck text sizes: ${x} is below the ${min} px minimum`);
}

// Slides use colour roles only (colour roles on slides): backgrounds, borders and text come from color.usage.
{
  const roles = new Set(Object.values(color.usage ?? {}).flatMap((g) => [...(g.items ?? []), ...(g.light ?? []), ...(g.dark ?? [])]).map((x) => x.token));
  const deckF = layoutsJ.families.find((f) => f.id === "deck");
  const R = deckF.blocks?.roles;
  for (const [surface, tone] of Object.entries(deckF.blocks?.tones ?? {})) {
    for (const k of R?.mustBeRole ?? []) {
      const v = tone[k];
      if (v === undefined) continue;
      if (!roles.has(v) && !(R.pending?.[surface] ?? []).includes(k)) errs.push(`deck ${surface} slides: "${k}" uses ${v}; use a colour role (${[...roles].join(", ")})`);
    }
  }
  for (const s of layoutsJ.general.surfaces) for (const k of ["background"]) if (!roles.has(s[k])) errs.push(`surface ${s.id}: ${k} ${s[k]} is not a colour role`);
  // Every deck template: any "background" or "border" colour (cards, tiles, boxes, chips) must be a role.
  const walk = (o, path, tid) => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (path.includes("photoPlaceholder")) continue;
      if ((k === "background" || k === "border") && typeof v === "string" && !roles.has(v)) errs.push(`deck template ${tid}: ${[...path, k].join(".")} uses ${v}; use a colour role (bg-* / border-*)`);
      walk(v, [...path, k], tid);
    }
  };
  for (const t of layoutsJ.templates.filter((t) => t.family === "deck")) walk({ ...t, sample: undefined, rows: undefined }, [], t.id);
}

// Templates that place their content by hand start where the deck master says: two title lines plus the gap below the title.
{
  const M = resolveTokens(layoutsJ, json("foundations.json")).families.find((f) => f.id === "deck").master;
  const top = M.title.y + typeStyles(typo).find((s) => s.name === M.title.style).lineHeight * M.title.maxLines + M.content.gapBelowTitle;
  for (const t of layoutsJ.templates.filter((t) => t.family === "deck")) for (const y of [t.team?.grid?.y, t.clients?.area?.y]) if (y !== undefined && y !== top) errs.push(`deck template ${t.id}: content starts at ${y}, but the deck master puts it at ${top}`);
}

errs.push(...validateLayouts(layoutsJ, color, logo));
const deckFam = layoutsJ.families.find((f) => f.id === "deck");
for (const id of deckFam?.master?.generic?.layouts ?? [])
  try { renderSlide(layoutsJ, null, null, { color, typo, logo, foundations: json("foundations.json") }, { surface: id }); if (!layoutsJ.general.surfaces.some((s) => s.id === id)) throw new Error("no such layout"); } catch (e) { errs.push(`deck generic layout ${id}: ${e.message}`); }
for (const t of layoutsJ.templates.filter((t) => t.family === "document"))
  try { renderDocPage(layoutsJ, t, null, { color, typo, logo, foundations: json("foundations.json") }); } catch (e) { errs.push(`document template ${t.id}: ${e.message}`); }
const chartsBrand = { dataviz, refs: Object.fromEntries(dataviz.references.map((id) => [id, json(`data-viz/${id}.json`)])) };
for (const t of layoutsJ.templates.filter((t) => t.family === "deck"))
  try { renderSlide(layoutsJ, t, null, { color, typo, logo, foundations: json("foundations.json"), charts: chartsBrand, architecture: architectureSpec(), architectureRefs: Object.fromEntries(json("architecture.json").references.map((id) => [id, json(`architecture/${id}.json`)])), people: json("people.json"), illustrations: { items: json("illustration.json").items, geometry: { globe: json("assets/illustrations/globe-dots.json") } } }); } catch (e) { errs.push(`deck template ${t.id}: ${e.message}`); }

// Product and technology logos: the downloadable file and the artwork in logo.json are the same drawing.
{
  const { productSvg, findProduct } = await import("@brand/core/products");
  const products = json("logo.json").products.items, technologies = json("technologies.json").items, list = [...products, ...technologies];
  for (const p of list) {
    if (!existsSync(join(root, p.file))) errs.push(`logo ${p.id}: ${p.file} is missing`);
    else if (readFileSync(join(root, p.file), "utf8").trim() !== productSvg(p)) errs.push(`logo ${p.id}: ${p.file} differs from its artwork in logo.json`);
    for (const n of [p.id, p.name, ...(p.aliases ?? [])]) if (findProduct(list, n) !== p) errs.push(`logo ${p.id}: the name "${n}" is used by two logos`);
  }
}

// Off-palette check: any hex written into the brand data must be a palette colour.
const paletteHex = new Set((color.groups ?? []).flatMap((g) => Object.values(g.ramp).map((h) => h.toUpperCase())));
const dataFiles = readdirSync(join(root, "brand")).filter((f) => f.endsWith(".json") && f !== "color.json")
  .concat(readdirSync(join(root, "brand/data-viz")).filter((f) => f.endsWith(".json")).map((f) => `data-viz/${f}`))
  .concat(readdirSync(join(root, "brand/architecture")).filter((f) => f.endsWith(".json")).map((f) => `architecture/${f}`));
for (const f of dataFiles) {
  const walkJson = (v, path) => {
    if (typeof v === "string") { if (/^#[0-9a-f]{6}$/i.test(v) && !paletteHex.has(v.toUpperCase())) errs.push(`off-palette colour ${v} in ${f} at ${path}`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walkJson(x, `${path}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walkJson(x, path ? `${path}.${k}` : k);
  };
  walkJson(json(f), "");
}

try { resolveFoundations(json("foundations.json"), color); } catch (e) { errs.push(`foundations: ${e.message}`); }
// Every token name used in templates and charts must exist in foundations.json.
let tokenRefs = 0;
for (const f of dataFiles.filter((x) => x !== "foundations.json")) {
  try { resolveTokens(json(f), json("foundations.json")); tokenRefs += (JSON.stringify(json(f)).match(/"(space|radius|border-width)-[a-z0-9]+"/g) ?? []).length; }
  catch (e) { errs.push(`${f}: ${e.message}`); }
}

// Spacing guard: gaps, margins and padding must come from spacing tokens, never raw numbers.
const SPACING_KEYS = /^(gap|gapX|gapY|textGap|pad|padX|padY|margin|metaPad|metaGap)$/;
for (const f of ["layouts.json", "logo.json", "architecture.json", ...readdirSync(join(root, "brand/data-viz")).map((x) => `data-viz/${x}`)]) {
  const walkSp = (v, path) => {
    if (Array.isArray(v)) v.forEach((x, i) => walkSp(x, `${path}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
      if (SPACING_KEYS.test(k) && typeof x === "number" && x !== 0) errs.push(`raw spacing ${x} in ${f} at ${path ? path + "." : ""}${k} — use a space-* token`);
      walkSp(x, path ? `${path}.${k}` : k);
    }
  };
  walkSp(json(f), "");
}
for (const f of ["packages/core/layouts.js", "packages/core/charts.js"]) {
  const src = readFileSync(join(root, f), "utf8");
  for (const m of src.matchAll(/(?:gap|padding(?:-top|-bottom|-left|-right)?|margin(?:-top|-bottom|-left|-right)?):([1-9][0-9.]*)px/g))
    errs.push(`raw spacing ${m[0]} in ${f} — use sp("space-*")`);
}

const n = typeStyles(typo).length;
if (errs.length) {
  console.error(`✗ Brand check failed (${errs.length}):\n  - ${errs.join("\n  - ")}`);
  process.exit(1);
}
console.log(`✓ Brand check passed: ${n} type styles, ${usedStyles.length} used by site; ${usedColors.length} site colours, ${usedRoles.length} font roles resolve; ${charts} chart reference(s) and ${infos} infographic(s) render; ${diagrams} architecture renders (themes × sizes) and ${figures} guide figures; ${tokenRefs} spacing/radius/border token references resolve.`);
