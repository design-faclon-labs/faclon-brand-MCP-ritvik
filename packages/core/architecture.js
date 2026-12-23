// Architecture diagram renderer shared by the website and the MCP.
// Input is structure only (groups, nodes, connectors); layout, routing and the legend are automatic,
// so every diagram follows brand/architecture.json. Returns an SVG string in Faclon colours and type.
import { resolveTokens } from "./index.js";
import { drawIllustration, validateIllustration } from "./architecture-drawing.js";
import { findProduct, productMark } from "./products.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const G = 8; // routing grid
const BADGE_SHAPES = ["circle", "triangle", "diamond", "square"];
const up = (v, step = G) => Math.ceil(v / step - 1e-6) * step;
const width = (s, f) => String(s).length * f.size * (f.weight >= 600 ? 0.58 : 0.54);

function wrap(s, f, maxW) {
  if (!s) return [];
  return String(s).split("\n").flatMap((part) => {
    const lines = [];
    let line = "";
    for (const w of part.split(" ")) {
      const next = line ? `${line} ${w}` : w;
      if (width(next, f) > maxW && line) { lines.push(line); line = w; } else line = next;
    }
    return [...lines, line];
  });
}

const isGroup = (e) => Array.isArray(e.children);
const isReal = (e) => isGroup(e) && e.kind !== "none";
/** Node format: people are always small, everything else is large unless it says otherwise. */
const formatOf = (e, S) => (e.illustration ? "illustration" : e.format) ?? (S.nodes[e.kind ?? "existing"].shape === "circle" ? "small" : "large");
const shapeOf = (e, S) => e.shape ?? S.nodes[e.kind ?? "existing"].shape ?? "rounded";
const count = (e) => (e.instances > 1 ? `${e.title} (${e.instances})` : e.title);

/** The Faclon product an element stands for: named by `product`, or by a title that is exactly a product name. */
const ownsProduct = (e) => (isGroup(e) ? e.kind === "system" : e.kind === "faclon");
const productOf = (e, products) => (ownsProduct(e) && e.format !== "bullet" && !e.over?.noLogo ? findProduct(products, e.product ?? e.title) : undefined);

/** The third-party technology an element stands for: named by `logo`, or by a title that is exactly its name. `logo: false` keeps the icon. */
const canBrand = (e) => (isGroup(e) ? !["system", "lane", "none"].includes(e.kind) : ["existing", "external"].includes(e.kind ?? "existing"));
const techOf = (e, technologies) => (canBrand(e) && e.logo !== false && e.format !== "bullet" ? findProduct(technologies, e.logo ?? e.title) : undefined);

/** Everything the renderer needs, from the brand files. Every loader of architecture.json uses this. */
export const assembleArchitecture = ({ architecture, illustrations, logo, technologies }) => ({ ...architecture, illustrations: illustrations?.items ?? [], products: logo?.products?.items ?? [], technologies: technologies?.items ?? [] });

/** "belt.a" is point a of the illustration "belt"; anything else is an element id. */
const endOf = (ref, ids) => { const i = String(ref).lastIndexOf("."); return ids.has(ref) || i < 0 || !ids.has(ref.slice(0, i)) ? [ref] : [ref.slice(0, i), ref.slice(i + 1)]; };

/** Parts of an illustration that Faclon can install, such as each camera. */
const partsOf = (art) => [...new Set(art.shapes.map((s) => s.part).filter(Boolean))];

/** The spec with the illustrations described in the diagram drawn and added to the examples. */
function withIllustrations(spec, data) {
  const own = (Array.isArray(data?.illustrations) ? data.illustrations : []).filter((d) => !validateIllustration(d, spec.illustrationDrawing).length);
  return own.length ? { ...spec, illustrations: [...own.map((d) => drawIllustration(d, spec.illustrationDrawing)), ...(spec.illustrations ?? [])] } : spec;
}

/** Problems with diagram data (empty = fine). icons = names that can be drawn. */
export function validateArchitecture(spec, data, icons) {
  const errs = [], ids = new Map(), used = new Set(), views = new Set(), examples = spec.illustrations ?? [];
  if (data?.illustrations !== undefined && !Array.isArray(data.illustrations)) errs.push("illustrations is a list of drawings");
  for (const d of Array.isArray(data?.illustrations) ? data.illustrations : []) {
    errs.push(...validateIllustration(d, spec.illustrationDrawing));
    if (examples.some((x) => x.id === d?.id) || data.illustrations.some((x) => x !== d && x?.id === d?.id)) errs.push(`illustration ${d?.id}: this id is already used; choose another`);
  }
  spec = withIllustrations(spec, data);
  const oneOf = (v, set, what) => { if (!(v in set)) errs.push(`${what} "${v}" is not one of: ${Object.keys(set).join(", ")}`); };
  if (!data?.title) errs.push("title is required: name the diagram type and its scope");
  // Grid cells and lane steps: every child says where it is, and nothing shares a place.
  const cells = (kids, layout, at) => {
    const seen = new Set(), stepped = kids.some((k) => k.step !== undefined);
    if (stepped && layout === "grid") errs.push(`${at}: use step in a row or column, and col and row in a grid`);
    for (const k of kids) {
      const who = k.id ?? "an invisible group", whole = (v) => Number.isInteger(v) && v >= 1 && v <= 24;
      if (layout === "grid") {
        if (!whole(k.col) || !whole(k.row)) { errs.push(`${at}: in a grid, ${who} needs col and row (1, 2, 3 …)`); continue; }
        for (const s of ["colSpan", "rowSpan"]) if (k[s] !== undefined && !whole(k[s])) errs.push(`${who}: ${s} is a whole number`);
        for (let c = 0; c < (k.colSpan ?? 1); c++) for (let r = 0; r < (k.rowSpan ?? 1); r++) { const id = `${k.col + c},${k.row + r}`; if (seen.has(id)) errs.push(`${at}: two elements at col ${k.col + c}, row ${k.row + r}`); seen.add(id); }
      } else if (stepped) {
        if (!whole(k.step)) errs.push(`${at}: every element in this lane needs a step (1, 2, 3 …); ${who} has none`);
        else if (seen.has(k.step)) errs.push(`${at}: two elements at step ${k.step}; put them in one invisible group ({ kind: none, step, children })`);
        seen.add(k.step);
      } else if (k.col !== undefined || k.row !== undefined) errs.push(`${who}: col and row need layout: "grid" on ${at}`);
    }
  };
  const visit = (e, path) => {
    const at = e.id ?? path, plain = isGroup(e) && e.kind === "none";
    if (!e.id && !plain) errs.push(`${path}: every element needs an id`);
    else if (e.id && ids.has(e.id)) errs.push(`duplicate id "${e.id}"`);
    if (e.id) ids.set(e.id, e);
    if (!e.title && !plain) errs.push(`${at}: every element needs a title (an icon never stands alone)`);
    if (e.over) errs.push(`${at}: elements cannot be restyled`);
    if (e.product && !findProduct(spec.products, e.product)) errs.push(`${at}: product "${e.product}" is not one of: ${(spec.products ?? []).map((p) => p.id).join(", ")}`);
    else if (e.product && !ownsProduct(e)) errs.push(`${at}: product belongs on a Faclon component (kind faclon) or a Faclon platform group (kind system)`);
    if (e.logo && !findProduct(spec.technologies, e.logo)) errs.push(`${at}: no technology logo "${e.logo}". Use an id from list_technology_logos, or leave it out and use an icon`);
    else if (e.logo && !canBrand(e)) errs.push(`${at}: logo is for customer systems, third-party services and locations; Faclon components use product`);
    if (e.layout) oneOf(e.layout, { row: 1, column: 1, grid: 1 }, `${at}: layout`);
    if (isGroup(e)) {
      cells(e.children, e.layout, at);
      if (!plain) oneOf(e.kind ?? "location", spec.groups, `${at}: group kind`);
      if (e.height) { oneOf(e.height, spec.heights, `${at}: height`); if (plain) errs.push(`${at}: an invisible group has no height; set it on the group with a border`); }
      if (e.shape && !["rounded", "square"].includes(e.shape)) errs.push(`${at}: a group is rounded or square`);
      if (!e.children.length) errs.push(`${at}: a group needs at least one child`);
      e.children.forEach((c, i) => visit(c, `${at}.children[${i}]`));
    } else if (e.illustration) {
      const art = spec.illustrations?.find((i) => i.id === e.illustration);
      if (!art) errs.push(`${at}: illustration "${e.illustration}" is not drawn yet. Describe it in the top-level illustrations list (see illustrationDrawing), from what the user said about the equipment`);
      if (art) views.add(art.view);
      for (const k of ["kind", "icon", "product", "logo", "fields", "format", "shape", "line", "status", "badge", "instances", "units", "component", "width"]) if (e[k] !== undefined) errs.push(`${at}: an illustration takes only title, detail, points and faclon, not ${k}`);
      const parts = art ? partsOf(art) : [];
      for (const p of e.faclon ?? []) if (art && !parts.includes(p)) errs.push(`${at}: illustration "${art.id}" has no part "${p}" for Faclon; it has ${parts.join(", ") || "none"}`);
      for (const [p, label] of Object.entries(e.points ?? {})) {
        if (art && !art.points.some((x) => x.id === p)) errs.push(`${at}: illustration "${art.id}" has no point "${p}"; it has ${art.points.map((x) => x.id).join(", ")}`);
        if (!label) errs.push(`${at}: point "${p}" needs a label`);
      }
    } else {
      const kind = e.kind ?? "existing", person = spec.nodes[kind]?.shape === "circle";
      oneOf(kind, spec.nodes, `${at}: node kind`);
      if (e.width !== undefined && !(Number.isFinite(e.width) && e.width > 0)) errs.push(`${at}: width is a number of px`);
      if (e.format) oneOf(e.format, spec.formats, `${at}: format`);
      if (person && e.format === "large") errs.push(`${at}: a person is a small or bullet node`);
      if (e.format === "small" && !e.icon && !productOf(e, spec.products) && !techOf(e, spec.technologies)) errs.push(`${at}: a small node always needs an icon`);
      if (e.label) oneOf(e.label, { below: 1, right: 1 }, `${at}: label`);
      if (e.shape && e.format === "bullet") oneOf(e.shape, spec.bulletShapes, `${at}: bullet shape`);
      else if (e.shape) {
        oneOf(e.shape, spec.shapes, `${at}: shape`);
        if (person !== (e.shape === "circle")) errs.push(`${at}: circles are for people, and people are always circles`);
        if (["hexagon", "diamond"].includes(e.shape) && e.format !== "small") errs.push(`${at}: ${e.shape} needs format "small"`);
      }
      if (e.line) {
        oneOf(e.line, spec.nodeLines, `${at}: line`);
        if (e.line === "dashed" && kind !== "faclon") errs.push(`${at}: a dashed line means planned and works only on Faclon components; third-party services are already dashed`);
      }
      if (e.fields) {
        if (e.format && e.format !== "large") errs.push(`${at}: fields need a large node`);
        if (e.units?.length) errs.push(`${at}: use fields or units, not both`);
        for (const f of e.fields) if (!f.name || (f.key && !["PK", "FK"].includes(f.key))) errs.push(`${at}: fields are { name, type?, key?: PK | FK }`);
      }
      for (const u of e.units ?? []) if (!u.name || !spec.deploymentUnits.some((d) => d.id === u.type)) errs.push(`${at}: units are { type: ${spec.deploymentUnits.map((d) => d.id).join(" | ")}, name }`);
      if (e.status) oneOf(e.status, spec.badges, `${at}: status`);
      if (e.badge) {
        if (String(e.badge).length > 4 && !BADGE_SHAPES.includes(e.badge)) errs.push(`${at}: a text badge holds up to 4 characters`);
        if (!data.badgeLegend?.[e.badge] && (BADGE_SHAPES.includes(e.badge) || !data.badgeLegend?.text)) errs.push(`${at}: say what badge "${e.badge}" means in badgeLegend`);
      }
      if (e.status) used.add("status"); if (e.badge) used.add(BADGE_SHAPES.includes(e.badge) ? "shape" : "text");
    }
    if (e.icon && icons && !icons.has(e.icon)) errs.push(`${at}: no icon "${e.icon}". Use a name from the architecture icon set, or search_icons`);
  };
  const sequence = data?.type === "sequence";
  if (data?.type) oneOf(data.type, spec.types, "type");
  if (data?.layout) oneOf(data.layout, { row: 1, column: 1, grid: 1 }, "layout");
  if (sequence) {
    if ((data.children ?? []).some((e) => isGroup(e) || e.illustration || e.format === "bullet")) errs.push("a sequence takes only participants: large or small nodes, no groups, bullets or illustrations");
    if (!data.connectors?.length) errs.push("a sequence needs connectors: the messages, in order from top to bottom");
    if (data.layout && data.layout !== "row") errs.push("a sequence always runs from top to bottom; leave out layout");
  }
  if (!data?.children?.length) errs.push("children is required: at least one group or node");
  (data?.children ?? []).forEach((c, i) => visit(c, `children[${i}]`));
  cells(data?.children ?? [], data?.layout, "the diagram");
  if (views.size > 1) errs.push("use one view for the whole diagram: isometric or 2D, not both");
  if (used.size > 1) errs.push(`badges serve one purpose per diagram; this one mixes ${[...used].join(" and ")} badges`);
  oneOf(data?.theme ?? "light", spec.themes, "theme"); oneOf(data?.size ?? "standard", spec.sizes, "size");
  oneOf(data?.align ?? "center", spec.align, "align");
  oneOf(data?.routing ?? "rounded", spec.routing, "routing");
  if (data?.size === "slide" && (data.artboard || data.ratio)) errs.push("a slide is always 16:9 (1920 × 1080): leave out artboard and ratio");
  if (data?.nodeFill) oneOf(data.nodeFill, { white: 1, subtle: 1 }, "nodeFill");
  if (data?.ratio) { oneOf(data.ratio, spec.artboards.ratios, "ratio"); if (!data.artboard) errs.push("ratio needs an artboard"); }
  if (data?.artboard && data.artboard !== "auto" && !spec.artboards.widths.includes(Number(data.artboard))) errs.push(`artboard is "auto" or one of: ${spec.artboards.widths.join(", ")}`);
  for (const c of data?.connectors ?? []) {
    for (const end of ["start", "end"]) if (c[end]) oneOf(c[end], spec.endings, `connector ${c.from} → ${c.to}: ${end}`);
    for (const end of ["from", "to"]) if (ids.get(c[end])?.kind === "none") errs.push(`connector ${c.from} → ${c.to}: connect to an element, not to an invisible group`);
    for (const end of ["from", "to"]) {
      const [id, point] = endOf(c[end], ids);
      if (!ids.has(id)) errs.push(`connector ${c.from} → ${c.to}: no element "${c[end]}"`);
      else if (point && !ids.get(id).points?.[point]) errs.push(`connector ${c.from} → ${c.to}: name point "${point}" in points of "${id}"`);
    }
    oneOf(c.type ?? "data", spec.connectors, `connector ${c.from} → ${c.to}: type`);
    if (c.direction) oneOf(c.direction, { one: 1, both: 1, none: 1 }, `connector ${c.from} → ${c.to}: direction`);
    for (const side of ["fromSide", "toSide"]) if (c[side]) oneOf(c[side], { left: 1, right: 1, top: 1, bottom: 1 }, `connector ${c.from} → ${c.to}: ${side}`);
    if (c.through !== undefined) {
      const at = `connector ${c.from} → ${c.to}: through`, routed = !["straight", "bezier"].includes(data.routing);
      if (!Array.isArray(c.through)) errs.push(`${at} is a list of group ids`);
      else if (sequence || !routed) errs.push(`${at} needs routing rounded or square`);
      else for (const id of c.through) {
        const g = ids.get(id), holds = (e, x) => e.id === x || (isGroup(e) && e.children.some((k) => holds(k, x)));
        if (!g || !isReal(g)) errs.push(`${at}: "${id}" is not a group with a border`);
        else if ([c.from, c.to].some((end) => holds(g, endOf(end, ids)[0]))) errs.push(`${at}: "${id}" holds one end of the line, so it needs no through`);
      }
    }
    const inside = (a, b) => ids.has(a) && isGroup(ids.get(a)) && (function has(g) { return g.children.some((x) => x.id === b || (isGroup(x) && has(x))); })(ids.get(a));
    if (c.type === "reply" && !sequence) errs.push(`connector ${c.from} → ${c.to}: reply is only for a sequence; use direction: both`);
    if ((!sequence && endOf(c.from, ids)[0] === endOf(c.to, ids)[0]) || inside(c.from, c.to) || inside(c.to, c.from)) errs.push(`connector ${c.from} → ${c.to}: cannot connect an element to itself or to its own group`);
  }
  return errs;
}

// ---------- layout ----------

/** Smallest size of every element; stores lines, sizes and gaps on a private copy. */
function measure(e, S, links) {
  const product = productOf(e, S.products);
  const tech = product ? undefined : techOf(e, S.technologies);
  if (product ?? tech) { e.own = product; e.tech = tech; e.icon = (product ?? tech).id; }
  if (!isGroup(e)) {
    const n = S.nodes[e.kind ?? "existing"], pad = S.pad, fmt = (e.fmt = formatOf(e, S)), text = () => e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight;
    e.units ??= [];
    if (fmt === "illustration") {
      // Room for the lines that leave its points, the drawing, its name, then the key that explains the letters.
      e.art = S.illustrations.find((i) => i.id === e.illustration);
      e.top = links.some((l) => (l.from === e.id && l.fromPoint) || (l.to === e.id && l.toPoint)) ? S.node + G * 2 : 0;
      e.scale = S.artScale ?? 1; e.artH = e.art.height * e.scale;
      e.w = up(e.art.width * e.scale, 16);
      e.tl = wrap(e.title, S.title, e.w); e.dl = wrap(e.detail, S.detail, e.w);
      let x = 0, row = 0;
      e.key = Object.entries(e.points ?? {}).map(([id, label]) => {
        const w = S.marker + S.smallGap + width(label, S.detail);
        if (x && x + w > e.w) { x = 0; row++; }
        const at = { id, label, x, row }; x += w + S.legendItemGap; return at;
      });
      e.keyRow = Math.max(S.marker, S.detail.lineHeight) + S.smallGap;
      e.h = up(e.top + e.artH + S.smallGap + text() + (e.key.length ? S.smallGap + (row + 1) * e.keyRow : 0), 16);
      return e;
    }
    if (fmt === "large") {
      const aside = e.component ? S.badge + pad / 2 : 0;
      e.w = up(e.width ?? S.nodeWidth, 16);
      e.textX = e.icon ? (n.block && e.shape !== "pill" ? S.node + pad : pad * 2 + S.icon) : pad;
      // On a crowded slide a box is only as wide as its text needs.
      if (S.hug) e.w = Math.min(e.w, up(e.textX + pad + aside + Math.max(width(count(e), S.title), width(e.detail ?? "", S.detail), ...e.units.map((u) => S.unitCode + width(u.name, S.detail))), 16));
      e.tl = wrap(count(e), S.title, e.w - e.textX - pad - aside);
      e.dl = wrap(e.detail, S.detail, e.w - e.textX - pad - aside);
      if (e.fields) {
        // A record: heading, then one row per field with its key on the left and its type on the right.
        const key = e.fields.some((f) => f.key) ? S.unitCode + S.smallGap : 0;
        e.w = Math.max(e.w, up(pad * 2 + key + Math.max(...e.fields.map((f) => width(f.name, S.detail) + (f.type ? S.pad * 2 + width(f.type, S.detail) : 0))), 16));
        e.tl = wrap(count(e), S.title, e.w - e.textX - pad); e.dl = wrap(e.detail, S.detail, e.w - e.textX - pad); e.keyW = key;
        e.top = Math.max(S.node, up(text() + pad)); e.h = up(e.top + e.fields.length * S.detail.lineHeight + pad, 16);
        return e;
      }
      // One or two lines fit the default height; from three lines the node grows.
      e.h = e.tl.length + e.dl.length + e.units.length > 2 ? Math.max(S.node, up(text() + e.units.length * S.detail.lineHeight + pad, 16)) : S.node;
      return e;
    }
    e.label ??= fmt === "bullet" ? "right" : "below";
    const below = e.label === "below", wide = { diamond: 4 / 3, pill: 5 / 3 }[e.shape];
    e.mw = wide && fmt === "small" ? up(S.node * wide, 16) : S.node; e.mh = e.shape === "diamond" ? e.mw : S.node;
    e.textX = fmt === "bullet" ? S.bullet + S.smallGap : e.mw + S.smallGap;
    const room = below ? up(e.width ?? S.actorWidth, 16) : (e.width ?? S.nodeWidth) - e.textX;
    e.tl = wrap(count(e), S.title, room); e.dl = wrap(e.detail, S.detail, room);
    const longest = Math.max(...e.tl.map((t) => width(t, S.title)), ...e.dl.map((t) => width(t, S.detail)));
    if (below) { e.w = room; e.h = up((fmt === "bullet" ? G * 2 : e.mh + S.smallGap) + text(), 16); }
    else { e.w = up(e.textX + longest, 16); e.h = Math.max(fmt === "bullet" ? 32 : e.mh, up(text(), 16)); }
    return e;
  }
  e.children.forEach((c) => measure(c, S, links));
  e.dir = e.layout ?? "column";
  if (e.dir === "grid" || e.children.some((c) => c.step)) measureTracks(e, S, links);
  // Lanes side by side share their steps, so the same step lines up in every lane.
  const lanes = e.children.filter((c) => c.cells?.lane);
  if (lanes.length > 1 && lanes.every((c) => c.dir === lanes[0].dir)) shareSteps(lanes, S, links);
  if (e.cells) return e;
  const row = e.dir === "row", kids = e.children;
  // A gap crossed by a connector gets room for the line, its arrowhead and its label.
  const holds = (k, id) => k.id === id || (isGroup(k) && k.children.some((x) => holds(x, id)));
  const idx = (id) => kids.findIndex((k) => holds(k, id));
  e.gaps = kids.slice(1).map((_, i) => {
    let g = isGroup(kids[i]) && isGroup(kids[i + 1]) ? S.gapGroup : 0;
    const tight = !row && kids[i].fmt === "bullet" && kids[i + 1].fmt === "bullet" && kids[i].label === "right";
    for (const l of links) {
      const a = idx(l.from), b = idx(l.to);
      if (a < 0 || b < 0 || Math.min(a, b) > i || Math.max(a, b) <= i) continue;
      g = Math.max(g, S.gapLinked, ...(Math.abs(a - b) === 1 || !row ? [labelRoom(l, row, S)] : []));
    }
    return tight && !g ? 0 : up(g || S.gap, 16);
  });
  const main = kids.reduce((a, k) => a + (row ? k.w : k.h), 0) + sum(e.gaps);
  const cross = Math.max(...kids.map((k) => (row ? k.h : k.w)));
  frame(e, row ? main : cross, row ? cross : main, S);
  e.main = main;
  return e;
}

/** Room a label needs on a line between neighbours. Dashed, double and tunnel lines get more, so their pattern stays readable next to the label. */
function labelRoom(l, across, S) {
  if (!l.lines?.length) return 0;
  return (across ? Math.max(...l.lines.map((t) => width(t, S.label))) : l.lines.length * S.label.lineHeight) + S.gapLabel + (l.patterned ? S.gapPattern : 0);
}

/** Heading, padding and outer size of a group around content of w × h. */
function frame(e, w, h, S) {
  const plain = (e.plain = e.root || e.kind === "none");
  if (plain) { e.head = 0; e.p = 0; e.tl = []; e.dl = []; }
  else {
    e.p = S.groupPad;
    const inner = Math.max(w, up(Math.min(S.nodeWidth, width(e.title, S.title) + S.icon + e.p), 16));
    const tx = e.icon ? (e.block ? S.node + S.pad - e.p : S.icon + S.pad / 2) : 0;
    e.tl = wrap(e.title, S.title, inner - tx);
    e.dl = wrap(e.detail, S.detail, inner - tx);
    e.head = Math.max(S.node, up(e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight + e.p, 16));
    e.minInner = inner;
  }
  e.w = up((plain ? w : e.minInner) + e.p * 2, 16);
  e.h = up(h + e.head + e.p);
}

/** Children at fixed places: a grid (col, row) or the steps of a lane. Tracks hug their content; an empty place keeps the size of a node. */
function measureTracks(e, S, links) {
  const lane = e.dir !== "grid", flow = e.dir === "column" ? "row" : "col";
  for (const k of e.children) k.cell = lane ? { col: 1, row: 1, [flow]: k.step, cs: 1, rs: 1 } : { col: k.col, row: k.row, cs: k.colSpan ?? 1, rs: k.rowSpan ?? 1 };
  e.cells = { lane, flow, col: sizeTracks(e.children, "col", S, links), row: sizeTracks(e.children, "row", S, links) };
  settle(e, S);
}
function sizeTracks(kids, axis, S, links) {
  const across = axis === "col", span = across ? "cs" : "rs", dim = across ? "w" : "h", n = Math.max(...kids.map((k) => k.cell[axis] + k.cell[span] - 1));
  const size = Array(n).fill(0), gaps = Array(n - 1).fill(kids.some(isReal) ? S.gapGroup : S.gap);
  const holds = (k, id) => k.id === id || (isGroup(k) && k.children.some((x) => holds(x, id))), at = (id) => kids.find((k) => holds(k, id))?.cell;
  for (const l of links) {
    const a = at(l.from), b = at(l.to);
    if (!a || !b) continue;
    const [p, q] = a[axis] <= b[axis] ? [a, b] : [b, a], end = p[axis] + p[span] - 1;
    for (let i = end; i < q[axis]; i++) gaps[i - 1] = Math.max(gaps[i - 1], S.gapLinked, q[axis] - end === 1 ? labelRoom(l, across, S) : 0);
  }
  for (const k of kids) if (k.cell[span] === 1) size[k.cell[axis] - 1] = Math.max(size[k.cell[axis] - 1], k[dim]);
  // An empty place still takes room, so gaps in the reference stay gaps.
  const usual = Math.min(...size.filter(Boolean), across ? S.nodeWidth : S.node);
  for (let i = 0; i < n; i++) if (!size[i]) size[i] = usual;
  for (const k of kids) if (k.cell[span] > 1) {
    const from = k.cell[axis] - 1, to = from + k.cell[span], have = sum(size.slice(from, to)) + sum(gaps.slice(from, to - 1));
    if (k[dim] > have) size[to - 1] += k[dim] - have;
  }
  return { size: size.map((v) => up(v, 16)), gaps: gaps.map((v) => up(v, 16)) };
}
const sum = (list) => list.reduce((a, b) => a + b, 0);
const extent = (t) => sum(t.size) + sum(t.gaps);
/** Size of the group around its tracks. */
function settle(e, S) {
  const w = extent(e.cells.col), h = extent(e.cells.row);
  e.gaps = []; e.main = e.dir === "column" ? h : w;
  frame(e, w, h, S);
}
/** One set of steps for all lanes: the widest box and the widest gap of each step count for every lane. */
function shareSteps(lanes, S, links) {
  const { flow } = lanes[0].cells, all = lanes.flatMap((e) => e.children), track = sizeTracks(all.map((k) => ({ ...k, cell: { ...k.cell } })), flow, S, links);
  for (const e of lanes) { e.cells[flow] = { size: [...track.size], gaps: [...track.gaps] }; settle(e, S); }
  const side = flow === "col" ? "w" : "h", most = Math.max(...lanes.map((e) => e[side]));
  for (const e of lanes) e[side] = most;
}

/** A group asked to be full height, or an invisible one that holds such a group. */
const isFull = (e) => isGroup(e) && (e.height === "full" || (e.kind === "none" && e.children.some(isFull)));

/**
 * Give every element its position. Every element keeps the size its content needs, whatever room there is;
 * the flow is centred in the height, or starts at the top with align "top". Only height "full" stretches a group.
 */
function place(e, x, y, w, h, depth, S) {
  Object.assign(e, { x, y, w, h, depth });
  if (!isGroup(e)) return;
  const row = e.dir === "row", ix = x + e.p, iy = y + e.head, iw = w - e.p * 2, ih = h - e.head - e.p, middle = (room) => Math.max(0, Math.round(room / 16) * 8), down = (room) => (S.align === "top" ? 0 : middle(room));
  const next = e.kind === "none" ? depth : e.kind === "system" ? 1 : depth + 1; // invisible groups do not count as a level; groups in the Faclon platform start on White
  if (e.cells) {
    const { col, row: rows } = e.cells, x0 = ix + (e.cells.lane && !e.plain ? 0 : middle(iw - extent(col))), y0 = iy + (e.cells.lane && !e.plain ? 0 : down(ih - extent(rows)));
    const at = (t, i, n) => [sum(t.size.slice(0, i - 1)) + sum(t.gaps.slice(0, i - 1)), sum(t.size.slice(i - 1, i - 1 + n)) + sum(t.gaps.slice(i - 1, i - 2 + n))];
    for (const k of e.children) {
      const [cx, cw] = at(col, k.cell.col, k.cell.cs), [cy, ch] = at(rows, k.cell.row, k.cell.rs);
      // A box that spans several places in the reference covers them.
      const kw = k.cell.cs > 1 && (isReal(k) || k.fmt === "large") ? cw : k.w, kh = isFull(k) || (k.cell.rs > 1 && (isReal(k) || k.fmt === "large")) ? ch : k.h;
      place(k, x0 + cx + middle(cw - kw), y0 + cy + middle(ch - kh), kw, kh, next, S);
    }
    return;
  }
  const full = row ? [] : e.children.filter(isFull), free = Math.max(0, (row ? iw : ih) - e.main), extra = full.length ? Math.floor(free / full.length / 16) * 16 : 0;
  let at = row ? ix + middle(free) : iy + (full.length ? 0 : down(free));
  e.children.forEach((k, i) => {
    if (row) {
      const kh = isFull(k) ? ih : k.h;
      place(k, at, iy + (isFull(k) ? 0 : down(ih - kh)), k.w, kh, next, S);
      at += k.w + (e.gaps[i] ?? 0);
    } else {
      // Inside a group with a border, large nodes and groups share the width of the widest one. Everything else is centred; bullets line up on the left.
      const kw = !e.plain && (isReal(k) || k.fmt === "large") ? iw : k.w, kh = k.h + (full.includes(k) ? extra : 0);
      place(k, ix + (k.fmt === "bullet" && k.label === "right" ? 0 : middle(iw - kw)), at, kw, kh, next, S);
      at += kh + (e.gaps[i] ?? 0);
    }
  });
}

// ---------- routing ----------

/** The box a connector attaches to: the mark of a small node, the whole box otherwise. */
const anchor = (e, S) => {
  if (isGroup(e) || e.fmt === "large") return e;
  if (e.fmt === "illustration") return { x: e.x, y: e.y + e.top, w: e.w, h: e.artH, foot: e.y + e.h };
  const below = e.label === "below", cx = e.x + e.w / 2, foot = below ? e.y + e.h : undefined;
  if (e.fmt === "bullet") return below ? { x: cx - G, y: e.y, w: G * 2, h: G * 2, foot } : { x: e.x, y: e.y, w: e.w, h: e.h };
  const shape = shapeOf(e, S);
  return { x: below ? cx - e.mw / 2 : e.x, y: below ? e.y : e.y + (e.h - e.mh) / 2, w: e.mw, h: e.mh, foot, endX: below ? undefined : e.x + e.w, pile: e.pile, shape: ["circle", "diamond", "hexagon"].includes(shape) ? shape : undefined };
};
/** A point on an illustration: lines leave straight up from it and are routed from the top edge of the drawing. */
const pointAt = (e, id) => { const p = e.art.points.find((x) => x.id === id); return [Math.round((e.x + p.x * e.scale) / G) * G, e.y + e.top + p.y * e.scale]; };
/** Where a line meets one side of a box: past the label of a small node, outside the offset outlines of repeated nodes. */
const attach = (box, side, at) => (side === "left" ? [box.x, at] : side === "right" ? [box.endX ?? box.x + box.w + (box.pile ?? 0), at] : side === "top" ? [at, box.y - (box.pile ?? 0)] : [at, box.foot ?? box.y + box.h]);
/** Distance from the bounding box to the outline of a round or pointed mark, off units from the middle of a side. */
const inset = (box, vertical, off) => {
  const half = (vertical ? box.h : box.w) / 2;
  if (box.shape === "circle") return half - Math.sqrt(Math.max(0, half * half - off * off));
  if (box.shape === "diamond") return off;
  return vertical ? (off / half) * (box.w / 4) : 0;
};
/** Straight and bezier connectors go directly from outline to outline. */
function direct(l) {
  const mid = (b, s) => attach(b, s, s === "left" || s === "right" ? b.y + b.h / 2 : b.x + b.w / 2), c = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const apart = l.B.x >= l.A.x + l.A.w ? ["right", "left"] : l.A.x >= l.B.x + l.B.w ? ["left", "right"] : sides(l.A, l.B);
  l.sa = l.fromSide ?? apart[0]; l.sb = l.toSide ?? apart[1];
  l.pts = [mid(l.A, l.sa), mid(l.B, l.sb)];
  if (l.routing !== "straight") return;
  [[l.A, l.B, l.fromSide], [l.B, l.A, l.toSide]].forEach(([me, other, fixed], i) => {
    if (!me.shape || fixed) return;
    const [x, y] = c(me), [ox, oy] = c(other), d = Math.hypot(ox - x, oy - y), r = me.w / 2;
    l.pts[i] = [x + ((ox - x) / d) * r, y + ((oy - y) / d) * r];
  });
}

/** Sides to connect. dir is the direction of the group that holds both ends: lines follow it when there is room between the boxes. */
function sides(a, b, dir) {
  const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  const horizontal = gy < 0 ? true : gx < 0 ? false : dir ? dir === "row" : gx >= gy;
  if (horizontal) return b.x >= a.x ? ["right", "left"] : ["left", "right"];
  return b.y >= a.y ? ["bottom", "top"] : ["top", "bottom"];
}

/** Attach points: aim for a straight line, then spread connectors sharing a side. */
function ports(links, S) {
  const use = new Map();
  for (const l of links) {
    const auto = sides(l.A, l.B, l.dir);
    l.sa = l.fromSide ?? auto[0]; l.sb = l.toSide ?? auto[1];
    for (const [me, other, s, k] of [[l.A, l.B, l.sa, "pa"], [l.B, l.A, l.sb, "pb"]]) {
      const v = s === "left" || s === "right", o = v ? "y" : "x", d = v ? "h" : "w";
      const lo = me[o] + G, hi = me[o] + me[d] - G, small = other[d] <= me[d] ? other : me;
      let want = small[o] + small[d] / 2;
      const out = want < lo ? -1 : want > hi ? 1 : 0;
      if (out) want = me[o] + me[d] / 2;
      const key = `${me.x},${me.y},${s}`;
      if (!use.has(key)) use.set(key, []);
      use.get(key).push({ l, k, s, me, want, out, tie: other[o] + other[d] / 2, lo, hi, v });
    }
  }
  for (const list of use.values()) {
    list.sort((a, b) => a.tie - b.tie);
    const { lo, hi } = list[0], apart = list.some((p) => p.l.lines.length) ? 24 : 16;
    const step = Math.max(G, Math.min(apart, Math.floor((hi - lo) / Math.max(1, list.length - 1) / G) * G));
    // Order follows the other ends, so lines do not cross on the way in; those beyond the box go to its near end.
    if (list.length > 1) for (const p of list) if (p.out) p.want = p.out < 0 ? lo : hi;
    // Equal targets are centred around the target.
    list.forEach((p, i) => {
      const same = list.filter((q) => Math.abs(q.want - p.want) < step);
      p.at = Math.round((p.want + (same.indexOf(p) - (same.length - 1) / 2) * step) / G) * G;
      if (i && p.at < list[i - 1].at + step) p.at = list[i - 1].at + step;
    });
    for (let i = list.length - 1, max = Math.floor(hi / G) * G; i >= 0; i--) { list[i].at = Math.max(Math.ceil(lo / G) * G, Math.min(list[i].at, max)); max = list[i].at - step; }
    list.forEach((p, i) => { if (i) p.at = Math.max(p.at, list[i - 1].at + step); });
    for (const p of list) p.l[p.k] = attach(p.me, p.s, p.at);
  }
}

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const OUT = { right: 0, bottom: 1, left: 2, top: 3 };

/** Orthogonal A* on the 8 px grid: short, few bends, never through a node or a heading, rarely across or along another line. */
function router(W, H, boxes, borders) {
  const cols = W / G + 1, rows = H / G + 1, N = cols * rows;
  const blocked = new Uint8Array(N), near = new Uint8Array(N), edge = [new Uint8Array(N), new Uint8Array(N)], used = [new Uint8Array(N), new Uint8Array(N)];
  const mark = (arr, x0, y0, x1, y1) => { for (let r = Math.max(0, Math.ceil(y0 / G)); r <= Math.min(rows - 1, Math.floor(y1 / G)); r++) for (let c = Math.max(0, Math.ceil(x0 / G)); c <= Math.min(cols - 1, Math.floor(x1 / G)); c++) arr[r * cols + c] = 1; };
  for (const b of boxes) { mark(blocked, b.x, b.y, b.x + b.w, b.y + b.h); mark(near, b.x - G, b.y - G, b.x + b.w + G, b.y + b.h + G); }
  for (const b of borders) for (const o of [-G, 0, G]) {
    mark(edge[0], b.x, b.y + o, b.x + b.w, b.y + o); mark(edge[0], b.x, b.y + b.h + o, b.x + b.w, b.y + b.h + o);
    mark(edge[1], b.x + o, b.y, b.x + o, b.y + b.h); mark(edge[1], b.x + b.w + o, b.y, b.x + b.w + o, b.y + b.h);
  }
  // A line that goes through zones is searched in stages: up to the near side of a zone, then inside it to the far side, and so on.
  const search = (l, via) => {
    const L4 = N * 4, K = via.length * 2, area = (x0, y0, x1, y1) => { const m = new Uint8Array(N); mark(m, x0, y0, x1, y1); return m; };
    const inside = via.map((z) => area(z.x, z.y, z.x + z.w, z.y + z.h));
    const reach = via.flatMap((z) => {
      const edges = z.across ? [z.x, z.x + z.w].map((x) => area(x, z.y + G, x, z.y + z.h - G)) : [z.y, z.y + z.h].map((y) => area(z.x + G, y, z.x + z.w - G, y));
      return z.back ? edges.reverse() : edges;
    });
    const ds = OUT[l.sa], de = (OUT[l.sb] + 2) % 4;
    const cell = ([x, y]) => (y / G) * cols + x / G, start = cell(l.pa), goal = cell(l.pb);
    const gc = goal % cols, gr = (goal - gc) / cols;
    // Running through a group suggests a connection to it, so lines go around groups that hold neither end.
    const foreign = new Uint8Array(N);
    for (const b of l.avoid ?? []) mark(foreign, b.x, b.y, b.x + b.w, b.y + b.h);
    const cost = new Float64Array(L4 * (K + 1)).fill(Infinity), prev = new Int32Array(L4 * (K + 1)).fill(-1), heap = [];
    const push = (f, s) => { let i = heap.push([f, s]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    cost[start * 4 + ds] = 0; push(0, start * 4 + ds);
    let end = -1;
    while (heap.length) {
      const [, s] = pop(), d = s % 4, k = Math.floor(s / L4), n = (s - k * L4 - d) / 4, c = n % cols, r = (n - c) / cols;
      if (n === goal && d === de && k === K) { end = s; break; }
      for (let nd = 0; nd < 4; nd++) {
        if ((nd + 2) % 4 === d || (n === start && nd !== ds)) continue;
        const nc = c + DIRS[nd][0], nr = r + DIRS[nd][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const m = nr * cols + nc, ax = nd % 2;
        if (blocked[m] && m !== goal) continue;
        if (k % 2 && !inside[(k - 1) / 2][m]) continue;
        const g = cost[s] + 1 + (nd !== d ? 6 : 0) + (near[m] ? 1 : 0) + (foreign[m] ? 3 : 0) + (edge[ax][m] ? 3 : 0) + (used[ax][m] ? 30 : 0) + (used[1 - ax][m] ? 5 : 0);
        const t = (k < K && reach[k][m] ? k + 1 : k) * L4 + m * 4 + nd;
        if (g < cost[t]) { cost[t] = g; prev[t] = s; push(g + Math.abs(nc - gc) + Math.abs(nr - gr), t); }
      }
    }
    if (end < 0) return null;
    const pts = [];
    for (let s = end; s >= 0; s = prev[s]) {
      const d = s % 4, n = ((s % L4) - d) / 4;
      used[d % 2][n] = 1;
      pts.unshift([(n % cols) * G, Math.floor(n / cols) * G]);
    }
    return pts.filter((p, i) => !i || i === pts.length - 1 || !((pts[i - 1][0] === p[0] && p[0] === pts[i + 1][0]) || (pts[i - 1][1] === p[1] && p[1] === pts[i + 1][1])));
  };
  // Without room inside a zone, the line may still cross it but does not have to.
  return (l) => (l.via?.length && search(l, l.via)) || search(l, []);
}

const hits = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const segBox = (p, q) => ({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) });

/** Best place for each connector label: on its own line, clear of nodes, headings, borders, other lines and labels. */
function placeLabels(links, solid, borders, S) {
  const done = [];
  for (const l of links) {
    if (!l.lines?.length) continue;
    const clear = l.patterned ? 56 : 24;
    const w = up(Math.max(...l.lines.map((t) => width(t, S.label))) + G), h = l.lines.length * S.label.lineHeight;
    let best = null;
    l.pts.slice(1).forEach((q, i) => {
      const p = l.pts[i], len = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
      for (let k = l.routing === "bezier" ? len / 2 : 0; k <= len; k += l.routing === "bezier" ? len : G) {
        const cx = p[0] + ((q[0] - p[0]) * k) / (len || 1), cy = p[1] + ((q[1] - p[1]) * k) / (len || 1), b = { x: cx - w / 2, y: cy - h / 2, w, h };
        let bad = Math.abs(k - len / 2) / 40 - len / 400;
        if (p[1] === q[1] && len < w + clear) bad += 4;
        for (const s of solid) if (hits(b, s, 2)) bad += 60;
        for (const d of done) if (hits(b, d, 4)) bad += 80;
        for (const g of borders) for (const s of [[[g.x, g.y], [g.x + g.w, g.y]], [[g.x, g.y + g.h], [g.x + g.w, g.y + g.h]], [[g.x, g.y], [g.x, g.y + g.h]], [[g.x + g.w, g.y], [g.x + g.w, g.y + g.h]]]) if (hits(b, segBox(...s), 2)) bad += 25;
        for (const o of links) if (o !== l) o.pts.slice(1).forEach((z, j) => { if (hits(b, segBox(o.pts[j], z))) bad += 20; });
        if (!best || bad < best.bad) best = { ...b, bad, cx, cy };
      }
    });
    l.box = best;
    done.push(best);
  }
}

// ---------- drawing ----------

/** Draws single elements at given positions in one theme and size. Real diagrams and the guide's figures share it. */
export function architecturePen(spec, ctx, { icons, theme = "light", size = "standard", step, align = "center", zoom = 1, annotate = false } = {}) {
  spec = resolveTokens(spec, ctx.foundations);
  if (step) step = resolveTokens(step, ctx.foundations);
  const T = spec.themes[theme], Z = step ? { ...spec.sizes.slide, ...step, type: { ...spec.sizes.slide.type, ...step.type } } : spec.sizes[size], hex = (ref) => ctx.solid(ref, T.canvas), L = spec.layout, lineWidth = step ? spec.slide.stroke : spec.stroke, st = { ...lineWidth, outline: lineWidth.outline / zoom, connector: lineWidth.connector / zoom, badge: lineWidth.badge / zoom }, out = [];
  const nodesOf = { ...(icons ?? {}), ...spec.icons }, alias = Object.fromEntries((spec.iconSet ?? []).map((i) => [i.id, i.icon]));
  const font = Object.fromEntries(Object.entries(Z.type).map(([k, v]) => [k, ctx.font(v)]));
  const S = { ...L, ...Z, ...font, nodes: spec.nodes, illustrations: spec.illustrations ?? [], products: spec.products ?? [], technologies: spec.technologies ?? [], align };

  /** Only for an export (pptx.js): names the parts of the drawing with data attributes. The picture itself stays the same. */
  const tag = (name, value, draw) => { if (annotate) out.push(`<g data-${name}="${esc(typeof value === "string" ? value : JSON.stringify(value))}">`); draw(); if (annotate) out.push("</g>"); };
  const text = (f, fill, x, y, s, extra = "") => out.push(`<text x="${x}" y="${y}" font-family='${f.family}' font-size="${f.size}" font-weight="${f.weight}" fill="${hex(fill)}"${extra}>${esc(s)}</text>`);
  const lines = (list, f, fill, x, y, extra) => { list.forEach((s, i) => text(f, fill, x, y + i * f.lineHeight + f.lineHeight / 2 + f.size * 0.36, s, annotate ? `${extra ?? ""} data-lh="${f.lineHeight}"${i ? ' data-more="1"' : ""}` : extra)); return y + list.length * f.lineHeight; };
  const icon = (name, x, y, px, color) => {
    const node = nodesOf[alias[name] ?? name];
    if (node) out.push(`<g transform="translate(${x},${y}) scale(${px / 24})" fill="none" stroke="${hex(color)}" stroke-width="${st.icon * (24 / px)}" stroke-linecap="round" stroke-linejoin="round">${node.map(([tag, a]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/>`).join("")}</g>`);
  };
  /** The logo of a Faclon product: always its own colours, on every theme. */
  const logo = (p, x, y, px) => tag("logo", p.name, () => out.push(productMark(p, x, y, px)));
  /** The icon of an element, or the logo of a third-party technology. On Dark a logo sits on a White tile. */
  const glyph = (e, x, y, px, color, out = 4) => {
    if (!e.tech) return icon(e.icon, x, y, px, color);
    if (theme === "dark") rect(x - out, y - out, px + out * 2, px + out * 2, "bg-white", null, null, L.legendRadius);
    const inset = theme === "dark" ? 4 - out : 0;
    logo(e.tech, x + inset, y + inset, px - inset * 2);
  };
  /** One outline: rounded, square, pill, circle, hexagon, diamond or triangle. */
  const shape = (kind, x, y, w, h, { fill, line, dash, r = L.radius } = {}) => {
    const paint = `fill="${fill ? hex(fill) : "none"}"${line ? ` stroke="${hex(line)}" stroke-width="${st.outline}"${dash ? ` stroke-dasharray="${dash}"` : ""}` : ""}`;
    const poly = { hexagon: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]], diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], triangle: [[0.5, 0.04], [1, 0.96], [0, 0.96]] }[kind];
    if (poly) out.push(`<path d="M${poly.map(([a, b]) => `${x + a * w},${y + b * h}`).join("L")}Z" ${paint}/>`);
    else if (kind === "circle") out.push(`<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h / 2}" ${paint}/>`);
    else out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${kind === "square" ? 0 : kind === "pill" ? h / 2 : r}" ${paint}/>`);
  };
  const rect = (x, y, w, h, fill, line, dash, r) => shape(r === 0 ? "square" : "rounded", x, y, w, h, { fill, line, dash, r });
  // Icon block: a filled left part that follows the corners.
  const strip = (x, y, w, h, fill, r = L.radius) => out.push(`<path d="M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z" fill="${hex(fill)}"/>`);

  /** Indicator badge, centred on x, y: a status, a small shape, or up to four characters. */
  const badge = (b, x, y) => {
    const r = L.badge / 2;
    if (spec.badges[b]) {
      out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${hex(T.badges[b])}" stroke="${hex(T.canvas)}" stroke-width="${st.badge}"/>`);
      icon(spec.badges[b].icon, x - r * 0.65, y - r * 0.65, r * 1.3, T.onBlock);
    } else if (BADGE_SHAPES.includes(b)) {
      out.push(`<g stroke="${hex(T.canvas)}" stroke-width="${st.badge}" stroke-linejoin="round" paint-order="stroke">`); shape(b, x - r, y - r, r * 2, r * 2, { fill: T.colors.actor }); out.push("</g>");
    } else {
      const f = S.badgeText, w = badgeWidth(b), h = Math.max(L.badge, f.lineHeight);
      out.push(`<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${hex(T.colors.actor)}" stroke="${hex(T.canvas)}" stroke-width="${st.badge}"/>`);
      text(f, T.onBlock, x, y + f.size * 0.36, b, ' text-anchor="middle"');
    }
  };
  const badgeWidth = (b) => (spec.badges[b] || BADGE_SHAPES.includes(b) ? L.badge : Math.max(L.badge, width(b, S.badgeText) + L.badge * 0.75));

  /** Ending at q for a line leaving in direction (ux, uy); returns how far the line itself stops short. */
  const ENDS = { arrow: 7, bar: 0, circle: 8, "circle-open": 8, diamond: 10, "diamond-open": 10, one: 0, many: 0, reply: 0, none: 0 };
  const ending = (id, [x, y], [ux, uy], c) => {
    const at = (a, b) => `${x - ux * a - uy * b},${y - uy * a + ux * b}`, a = L.arrow, open = id.endsWith("-open");
    const paint = `fill="${hex(open ? T.canvas : c)}"${open ? ` stroke="${hex(c)}" stroke-width="${st.connector}"` : ""}`;
    if (id === "reply") out.push(`<path d="M${at(a, a / 1.6)}L${at(0, 0)}L${at(a, -a / 1.6)}" fill="none" stroke="${hex(c)}" stroke-width="${st.connector}"/>`);
    else if (id === "arrow") out.push(`<path d="M${x},${y}L${at(a, a / 2)}L${at(a, -a / 2)}Z" fill="${hex(c)}"/>`);
    else if (id === "bar") out.push(`<path d="M${at(1, a / 2 + 1)}L${at(1, -a / 2 - 1)}" fill="none" stroke="${hex(c)}" stroke-width="${st.connector}"/>`);
    else if (id === "one") out.push(`<path d="M${at(6, 6)}L${at(6, -6)}M${at(10, 6)}L${at(10, -6)}" fill="none" stroke="${hex(c)}" stroke-width="${st.connector}"/>`);
    else if (id === "many") out.push(`<path d="M${at(0, 6)}L${at(11, 0)}L${at(0, -6)}M${at(15, 6)}L${at(15, -6)}" fill="none" stroke="${hex(c)}" stroke-width="${st.connector}"/>`);
    else if (id.startsWith("circle")) out.push(`<circle cx="${x - ux * 4}" cy="${y - uy * 4}" r="${open ? 3.25 : 4}" ${paint}/>`);
    else if (id.startsWith("diamond")) out.push(`<path d="M${at(0.5, 0)}L${at(5, 4)}L${at(9.5, 0)}L${at(5, -4)}Z" ${paint}/>`);
  };
  const unit = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
  /** pts: corner points, or the two ends of a bezier with the sides (sa, sb) it leaves from. */
  const connector = (pts, type, { start = "none", end = "arrow", routing = "rounded", sa = "right", sb = "left" } = {}) => {
    // An answer has an open arrowhead, so it never looks like a command.
    if (type === "reply" && end === "arrow") end = "reply";
    const k = spec.connectors[type], c = T.colors[k.color], n = pts.length, curve = routing === "bezier";
    const back = (s) => DIRS[OUT[s]].map((v) => -v);
    const da = curve ? back(sa) : unit(pts[1], pts[0]), db = curve ? back(sb) : unit(pts[n - 2], pts[n - 1]);
    const line = pts.map((p) => [...p]);
    line[0] = [pts[0][0] - da[0] * ENDS[start], pts[0][1] - da[1] * ENDS[start]];
    line[n - 1] = [pts[n - 1][0] - db[0] * ENDS[end], pts[n - 1][1] - db[1] * ENDS[end]];
    let d;
    if (curve) {
      const [p, q] = line, reach = Math.max(24, (OUT[sa] % 2 ? Math.abs(q[1] - p[1]) : Math.abs(q[0] - p[0])) / 2);
      d = `M${p}C${p[0] - da[0] * reach},${p[1] - da[1] * reach} ${q[0] - db[0] * reach},${q[1] - db[1] * reach} ${q}`;
    } else d = line.map((p, i) => {
      if (!i) return `M${p}`;
      if (i === n - 1 || routing !== "rounded") return `L${p}`;
      const a = pts[i - 1], b = pts[i + 1], r = Math.min(L.radius, Math.hypot(p[0] - a[0], p[1] - a[1]) / 2, Math.hypot(p[0] - b[0], p[1] - b[1]) / 2);
      const to = (q) => { const u = unit(p, q); return [p[0] + u[0] * r, p[1] + u[1] * r]; };
      return `L${to(a)}Q${p} ${to(b)}`;
    }).join("");
    const draw = (color, w, dash) => out.push(`<path d="${d}" fill="none" stroke="${hex(color)}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
    if (k.style === "tunnel") draw(T.tunnel, L.arrow);
    if (k.style === "double") { draw(c, st.connector * 3); draw(T.canvas, st.connector); } else draw(c, st.connector, k.dash);
    if (start !== "none") tag("ending", start, () => ending(start, pts[0], da, c));
    if (end !== "none") tag("ending", end, () => ending(end, pts[n - 1], db, c));
  };

  /** How one node is painted. `over` exists only for the "don't" figures in the guide. */
  const look = (e) => {
    const k = spec.nodes[e.kind ?? "existing"], o = e.over ?? {}, c = o.line ?? T.colors[k.color], solid = e.shape === "pill" && e.fmt === "large" && !!k.block;
    const fill = o.fill ?? (e.tint ? T.tints[k.color] : T.node);
    return { k, c, fill, solid, block: o.block ?? c, dash: spec.nodeLines[e.line]?.dash ?? k.dash, title: o.title ?? (solid ? T.onBlock : T.text), detail: o.detail ?? (solid ? T.onBlock : T.muted) };
  };
  /** The mark of a small node: filled for Faclon and people, outlined for the rest. */
  const mark = (e, x, y, w, h, px) => {
    if (e.own) return logo(e.own, x, y, h);
    const v = look(e), filled = v.k.block || v.k.shape === "circle", kind = shapeOf(e, S), styled = e.line === "dashed" || e.line === "double";
    if (filled && styled) { shape(kind, x, y, w, h, { fill: v.fill, line: v.c, dash: v.dash }); shape(kind, x + 4, y + 4, w - 8, h - 8, { fill: v.block, r: L.legendRadius }); }
    else {
      shape(kind, x, y, w, h, filled ? { fill: v.block } : { fill: v.fill, line: v.c, dash: v.dash });
      if (e.line === "double") shape(kind, x + 4, y + 4, w - 8, h - 8, { line: v.c, r: L.legendRadius });
    }
    if (e.icon && px) glyph(e, x + (w - px) / 2, y + (h - px) / 2, px, filled ? T.onBlock : T.text);
  };
  const bullet = (e, cx, cy) => { const b = L.bullet, tri = e.shape === "triangle" ? 1 : 0; shape(e.shape ?? "circle", cx - b / 2 - tri, cy - b / 2 - tri, b + tri * 2, b + tri * 2, { fill: look(e).block }); };

  /** A drawing. Shapes name a tone; the theme gives it a grey, or a Brand step for the parts Faclon installs. `paint` exists only for the "don't" figures. */
  const illustration = (art, x, y, scale = 1, { faclon = [], paint } = {}) => {
    const tone = (t, s) => hex(paint?.[t] ?? (faclon.includes(s.part) ? T.illustrationFaclon : T.illustration)[t]);
    out.push(`<g transform="translate(${x},${y})${scale === 1 ? "" : ` scale(${scale})`}" stroke-linejoin="round">${art.shapes.map((s) => `<path d="${s.d}" fill="${s.fill === "none" ? "none" : tone(s.fill, s)}"${s.stroke ? ` stroke="${tone(s.stroke, s)}" stroke-width="${s.width ?? st.illustration}"` : ""}${s.opacity ? ` opacity="${s.opacity}"` : ""}/>`).join("")}</g>`);
  };
  /** Letter that ties a point on an illustration to its entry in the key. */
  const marker = (id, x, y, own) => { shape("circle", x - L.marker / 2, y - L.marker / 2, L.marker, L.marker, { fill: own ? T.colors.faclon : T.colors.actor }); text({ ...S.label, weight: S.title.weight }, T.onBlock, x, y + S.label.size * 0.36, id.toUpperCase(), ' text-anchor="middle"'); };
  const illustrated = (e) => {
    const top = e.y + e.top, own = (id) => e.faclon?.includes(id);
    illustration(e.art, e.x, top, e.scale, { faclon: e.faclon });
    for (const k of e.key) { const { marker: m } = e.art.points.find((p) => p.id === k.id); marker(k.id, e.x + m.x * e.scale, top + m.y * e.scale, own(k.id)); }
    const y = lines(e.dl, S.detail, T.muted, e.x, lines(e.tl, S.title, T.text, e.x, top + e.artH + L.smallGap)) + L.smallGap;
    for (const k of e.key) { const cy = y + k.row * e.keyRow + e.keyRow / 2; marker(k.id, e.x + k.x + L.marker / 2, cy, own(k.id)); text(S.detail, T.muted, e.x + k.x + L.marker + L.smallGap, cy + S.detail.size * 0.36, k.label); }
  };

  const node = (e) => { const { x, y, w, h } = anchor(e, S); tag("node", { id: e.id, title: e.title, box: { x, y, w, h }, art: !!e.art }, () => drawNode(e)); };
  const drawNode = (e) => {
    if (e.art) return illustrated(e);
    const v = look(e), a = anchor(e, S), kind = shapeOf(e, S), mid = ' text-anchor="middle"';
    if (e.instances > 1) for (const o of [8, 4]) shape(kind, a.x + o, a.y - o, a.w, a.h, { fill: e.bg ?? T.canvas, line: v.c, dash: v.dash });
    if (e.fmt !== "large") {
      const below = e.label === "below", cx = e.x + e.w / 2;
      if (e.fmt === "bullet") bullet(e, below ? cx : e.x + L.bullet / 2, below ? e.y + G : e.y + e.h / 2);
      else mark(e, a.x, a.y, a.w, a.h, S.icon);
      const tx = below ? cx : e.x + e.textX, th = e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight;
      const ty = below ? e.y + (e.fmt === "bullet" ? G * 2 : a.h + L.smallGap) : e.y + (e.h - th) / 2;
      lines(e.dl, S.detail, v.detail, tx, lines(e.tl, S.title, v.title, tx, ty, below ? mid : ""), below ? mid : "");
    } else {
      shape(kind, e.x, e.y, e.w, e.h, { fill: v.solid ? v.block : v.fill, line: v.c, dash: v.dash });
      if (e.line === "double") shape(kind, e.x + 4, e.y + 4, e.w - 8, e.h - 8, { line: v.solid ? T.onBlock : v.c, r: L.legendRadius });
      const block = v.k.block && !v.solid && e.icon && !e.own, rows = e.tl.length + e.dl.length + e.units.length, many = !e.fields && rows > 2, headH = e.fields ? e.top : e.h;
      if (block) strip(e.x, e.y, S.node, headH, v.block, kind === "square" ? 0 : L.radius);
      const th = e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight + e.units.length * S.detail.lineHeight, ty = e.y + (many ? S.pad / 2 : (headH - th) / 2);
      if (e.own) logo(e.own, e.x + (S.node - L.productLogo) / 2, e.y + (many ? (S.node - L.productLogo) / 2 : (headH - L.productLogo) / 2), L.productLogo);
      else if (e.icon) glyph(e, e.x + (block ? (S.node - S.icon) / 2 : S.pad), e.y + (many ? (S.node - S.icon) / 2 : (headH - S.icon) / 2), S.icon, block || v.solid ? T.onBlock : T.text);
      const centre = e.over?.centre, tx = centre ? e.x + e.w / 2 : e.x + e.textX, extra = centre ? mid : "", tf = e.over?.titleStyle ? ctx.font(e.over.titleStyle) : S.title;
      let y = lines(e.dl, S.detail, v.detail, tx, lines(e.tl, tf, v.title, tx, ty, extra), extra);
      for (const u of e.units) { lines([u.type], S.title, v.title, tx, y); y = lines([u.name], S.detail, v.detail, tx + S.unitCode, y); }
      if (e.fields) {
        out.push(`<line x1="${e.x}" y1="${e.y + e.top}" x2="${e.x + e.w}" y2="${e.y + e.top}" stroke="${hex(v.c)}" stroke-width="${st.outline}"/>`);
        e.fields.forEach((f, i) => {
          const fy = e.y + e.top + S.pad / 2 + i * S.detail.lineHeight;
          if (f.key) lines([f.key], { ...S.detail, weight: S.title.weight }, v.title, e.x + S.pad, fy);
          lines([f.name], S.detail, v.title, e.x + S.pad + e.keyW, fy);
          if (f.type) lines([f.type], S.detail, v.detail, e.x + e.w - S.pad, fy, ' text-anchor="end"');
        });
      }
      if (e.component) icon(spec.component.icon, e.x + e.w - S.pad - L.badge, e.y + (S.node - L.badge) / 2, L.badge, v.solid ? T.onBlock : T.text);
    }
    const b = e.status ?? e.badge;
    if (b) { const cut = kind === "circle" ? a.w * 0.146 : kind === "diamond" ? a.w / 4 : kind === "hexagon" ? a.w / 8 : 0; badge(b, a.x + a.w - cut, a.y + cut); }
  };

  const groupFill = (g) => (g.over && "fill" in g.over ? g.over.fill : T.groupFills[spec.groups[g.kind ?? "location"].color] ?? T.fills[g.depth % T.fills.length]);
  const group = (g) => tag("group", { id: g.id, title: g.title, box: { x: g.x, y: g.y, w: g.w, h: g.h } }, () => drawGroup(g));
  const drawGroup = (g) => {
    const k = spec.groups[g.kind ?? "location"], c = g.over && "line" in g.over ? g.over.line : T.colors[k.color], r = g.shape === "square" ? 0 : L.radius;
    if (k.tab) rect(g.x, g.y - G, S.node, G, groupFill(g), c, k.dash, 0);
    rect(g.x, g.y, g.w, g.h, groupFill(g), c, k.dash, k.tab ? 0 : r);
    const block = g.block && g.icon && !g.own, tx = g.x + (block ? S.node + S.pad : g.p + (g.icon ? S.icon + S.pad / 2 : 0)), th = g.tl.length * S.title.lineHeight + g.dl.length * S.detail.lineHeight, ty = g.y + (block && g.tl.length + g.dl.length > 2 ? S.pad / 2 : (g.head - th) / 2);
    if (block) { strip(g.x, g.y, S.node, S.node, c, r); glyph(g, g.x + (S.node - S.icon) / 2, g.y + (S.node - S.icon) / 2, S.icon, T.onBlock); }
    else if (g.own) logo(g.own, g.x + g.p, ty + (S.title.lineHeight - S.icon) / 2, S.icon);
    else if (g.icon) glyph(g, g.x + g.p, ty + (S.title.lineHeight - S.icon) / 2, S.icon, T.text, 1);
    lines(g.dl, S.detail, T.muted, tx, lines(g.tl, S.title, T.text, tx, ty));
  };
  const svg = (W, H, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}"><rect width="${W}" height="${H}" fill="${hex(T.canvas)}"/>${out.join("")}</svg>`;
  return { spec, S, T, L, st, hex, out, tag, text, lines, icon, logo, shape, rect, strip, badge, badgeWidth, connector, mark, bullet, illustration, marker, node, group, groupFill, svg };
}

/** Measure a diagram body and keep everything needed to draw it. */
export function planArchitecture(pen, data) {
  const { S } = pen, ids = new Set(), collect = (list) => list.forEach((e) => { if (e.id) ids.add(e.id); if (isGroup(e)) collect(e.children); }), routing = data.routing ?? "rounded", ends = { one: ["none", "arrow"], both: ["arrow", "arrow"], none: ["none", "none"] };
  collect(data.children);
  const patterned = (type) => !!(pen.spec.connectors[type]?.dash || pen.spec.connectors[type]?.style);
  const links = (data.connectors ?? []).map((c) => { const [start, end] = ends[c.direction ?? "one"]; const [from, fromPoint] = endOf(c.from, ids), [to, toPoint] = endOf(c.to, ids); return { type: "data", start, end, ...c, from, to, ...(fromPoint && { fromPoint, fromSide: "top" }), ...(toPoint && { toPoint, toSide: "top" }), routing, patterned: patterned(c.type ?? "data"), lines: c.label ? wrap(c.label, S.label, S.labelWidth) : [] }; });
  if (data.type === "sequence") return planSequence(pen, data, links);
  const root = measure({ root: true, id: "", title: "", layout: data.layout ?? "row", children: structuredClone(data.children) }, { ...S, gapLinked: S.gapLinked * (routing === "bezier" ? 2 : 1) }, links);
  const flat = [];
  (function walk(e) { for (const c of e.children) { flat.push(c); if (isGroup(c)) walk(c); } })(root);
  return { root, links, flat, routing, tint: data.nodeFill === "subtle", groups: flat.filter((e) => isGroup(e) && e.kind !== "none"), leaves: flat.filter((e) => !isGroup(e)) };
}

/** A sequence: participants in a row, their lifelines, and one message per row in the order given. */
function planSequence(pen, data, links) {
  const { S } = pen, kids = structuredClone(data.children).map((e) => measure(e, S, [])), at = (id) => kids.findIndex((k) => k.id === id);
  const label = (l) => (l.lines.length ? Math.max(...l.lines.map((t) => width(t, S.label))) : 0);
  // Labels sit above their line, on one line where they fit, so the distance between lifelines follows the longest one.
  const mid = [0];
  for (let i = 1; i < kids.length; i++) {
    let d = kids[i - 1].w / 2 + kids[i].w / 2 + S.gap;
    for (const l of links) {
      const a = Math.min(at(l.from), at(l.to)), b = Math.max(at(l.from), at(l.to));
      if (b === i && a < b) d = Math.max(d, label(l) + S.gapLinked - (mid[i - 1] - mid[a]));
      if (a === b && a === i - 1) d = Math.max(d, label(l) + S.gapLinked * 2);
    }
    mid.push(up(mid[i - 1] + d));
  }
  const left = kids[0].w / 2, last = kids.length - 1, own = links.filter((l) => at(l.from) === last && at(l.to) === last).map((l) => label(l) + S.gapLinked * 1.5);
  const head = Math.max(...kids.map((k) => k.h));
  let y = head + S.gap;
  for (const l of links) { const self = l.from === l.to; y += l.lines.length * S.label.lineHeight + S.smallGap * 2; l.y = up(y); y = l.y + (self ? S.gap : 0) + S.smallGap; }
  const root = { root: true, id: "", dir: "sequence", children: kids, gaps: [], w: up(left + mid[last] + Math.max(kids[last].w / 2, ...own), 16), h: up(y + S.gap, 16) };
  return { root, links, flat: kids, routing: "square", tint: data.nodeFill === "subtle", groups: [], leaves: kids, sequence: { mid: mid.map((m) => m + left), head, w: root.w, bottom: root.h } };
}
function drawSequence(pen, { root, links, leaves, sequence, tint }, x, y) {
  const { S, T, st } = pen, ox = x + Math.max(0, Math.floor((root.w - sequence.w) / 2 / G) * G), at = (id) => ox + sequence.mid[leaves.findIndex((k) => k.id === id)];
  if (S.align !== "top") y += Math.max(0, Math.floor((root.h - sequence.bottom) / 2 / G) * G);
  leaves.forEach((e, i) => { e.x = ox + sequence.mid[i] - e.w / 2; e.y = y + sequence.head - e.h; });
  for (const e of leaves) pen.out.push(`<line x1="${at(e.id)}" y1="${e.y + e.h}" x2="${at(e.id)}" y2="${y + sequence.bottom}" stroke="${pen.hex(T.lifeline)}" stroke-width="${st.outline}" stroke-dasharray="4 4"/>`);
  for (const l of links) {
    const a = at(l.from), b = at(l.to), ly = y + l.y, self = l.from === l.to, w = l.lines.length ? up(Math.max(...l.lines.map((t) => width(t, S.label)))) : 0, th = l.lines.length * S.label.lineHeight;
    pen.tag("line", { pts: self ? [[a, ly], [a + S.gapLinked, ly], [a + S.gapLinked, ly + S.gap], [a, ly + S.gap]] : [[a, ly], [b, ly]], start: l.start, end: l.end, title: l.label }, () => pen.connector(self ? [[a, ly], [a + S.gapLinked, ly], [a + S.gapLinked, ly + S.gap], [a, ly + S.gap]] : [[a, ly], [b, ly]], l.type, { ...l, routing: "square" }));
    if (!w) continue;
    const cx = self ? a + S.smallGap + w / 2 : (a + b) / 2, ty = ly - th - S.smallGap / 2;
    pen.tag("label", l.label, () => {
      pen.rect(cx - w / 2 - 2, ty, w + 4, th, T.canvas, null, null, 0);
      pen.lines(l.lines, S.label, T.text, cx, ty, ' text-anchor="middle"');
    });
  }
  for (const e of leaves) pen.node(Object.assign(e, { bg: T.canvas, tint }));
  return Object.fromEntries(leaves.map((e) => [e.id, e]));
}

/** Place a planned body at x, y, route its connectors inside W × H and draw it. Returns the elements by id. */
export function drawArchitecture(pen, body, x, y, W, H) {
  if (body.sequence) return drawSequence(pen, body, x, y);
  const { root, links, flat, groups, leaves, routing, tint } = body;
  const { S, T } = pen, G2 = G * 2;
  place(root, x, y, root.w, root.h, -1, S);
  const all = Object.fromEntries(flat.map((e) => [e.id, e]));
  // Things a line must not cross: nodes (with captions) and group headings.
  const heading = (g) => ({ x: g.x + G, y: g.y + G, w: Math.min(g.w - G2, g.p + (g.icon ? S.icon + S.pad / 2 : 0) + Math.max(...[...g.tl.map((t) => width(t, S.title)), ...g.dl.map((t) => width(t, S.detail))])), h: g.head - G2 });
  // A small node is its mark plus its label, so lines can reach the mark from the side.
  const parts = (e) => {
    if (e.art) return [{ x: e.x, y: e.y + e.top, w: e.w, h: e.h - e.top }];
    if (e.fmt !== "small") return [e];
    const a = anchor(e, S), cw = Math.max(...e.tl.map((t) => width(t, S.title)), ...e.dl.map((t) => width(t, S.detail)));
    return [a, e.label === "below" ? { x: e.x + (e.w - cw) / 2, y: a.y + a.h, w: cw, h: e.y + e.h - a.y - a.h } : { x: a.x + a.w, y: a.y, w: e.x + e.w - a.x - a.w, h: a.h }];
  };
  const solid = [...leaves.flatMap(parts), ...groups.map(heading)];
  // Repeated elements also take up the space of their offset outlines.
  for (const e of leaves) if (e.instances > 1) { const a = anchor(e, S); e.pile = G; solid.push({ x: a.x, y: a.y - G, w: a.w + G, h: a.h }); }
  const boxOf = (e, p) => { if (!p) return anchor(e, S); const [px] = pointAt(e, p); return { x: px - G, y: e.y + e.top, w: G2, h: e.artH }; };
  for (const l of links) { l.A = boxOf(all[l.from], l.fromPoint); l.B = boxOf(all[l.to], l.toPoint); }
  const within = (g, id) => g.id === id || g.children.some((c) => c.id === id || (isGroup(c) && within(c, id)));
  const shared = (g, l) => { const c = g.children.find((k) => isGroup(k) && within(k, l.from) && within(k, l.to)); return c ? shared(c, l) : g.dir === "grid" ? undefined : g.dir; };
  for (const l of links) l.dir = shared(root, l);
  // Zones a line may pass through, with the zones around them, are not avoided. Nodes and headings always are.
  for (const l of links) l.avoid = groups.filter((g) => !within(g, l.from) && !within(g, l.to) && !(l.through ?? []).some((id) => within(g, id)));
  for (const l of links) if (l.through?.length) {
    // From the nearest zone to the farthest. A zone between the two ends in the width is crossed from side to side, otherwise from top to bottom.
    const cx = (b) => b.x + b.w / 2, cy = (b) => b.y + b.h / 2, far = (z) => Math.abs(cx(z) - cx(l.A)) + Math.abs(cy(z) - cy(l.A));
    l.via = l.through.map((id) => all[id]).sort((a, b) => far(a) - far(b)).map((z) => {
      const across = (cx(z) - cx(l.A)) * (cx(z) - cx(l.B)) < 0;
      return { x: z.x, y: z.y, w: z.w, h: z.h, across, back: across ? cx(l.A) > cx(z) : cy(l.A) > cy(z) };
    });
  }
  if (routing === "straight" || routing === "bezier") for (const l of links) direct(l);
  else {
    ports(links, S);
    const route = router(up(W), up(H), solid, groups);
    // Short, direct connectors first; longer ones route around them.
    const span = (l) => Math.abs(l.pa[0] - l.pb[0]) + Math.abs(l.pa[1] - l.pb[1]);
    // The natural sides are boxed in: take the shortest free route between any other pair of sides.
    const detour = (l) => {
      const mid = (b, s) => attach(b, s, Math.round((s === "left" || s === "right" ? b.y + b.h / 2 : b.x + b.w / 2) / G) * G);
      const tries = Object.keys(OUT).flatMap((sa) => Object.keys(OUT).map((sb) => ({ sa, sb, pa: mid(l.A, sa), pb: mid(l.B, sb) })))
        .filter((t) => (!l.fromSide || t.sa === l.fromSide) && (!l.toSide || t.sb === l.toSide)).sort((a, b) => span(a) - span(b));
      for (const t of tries) { const pts = route({ ...l, ...t }); if (pts) { Object.assign(l, t); return pts; } }
      throw new Error(`connector ${l.from} → ${l.to}: no free route; remove fromSide / toSide or simplify the diagram`);
    };
    for (const l of [...links].sort((a, b) => span(a) - span(b))) l.pts = route(l) ?? detour(l);
    for (const l of links) for (const [box, side, i] of [[l.A, l.sa, 0], [l.B, l.sb, l.pts.length - 1]]) {
      // Off-centre lines reach in to the edge of a circle, diamond or hexagon.
      if (!box.shape || (side === "bottom" && box.foot)) continue;
      const v = side === "left" || side === "right", cut = inset(box, v, Math.abs(v ? l.pts[i][1] - box.y - box.h / 2 : l.pts[i][0] - box.x - box.w / 2));
      l.pts[i] = [l.pts[i][0] + (side === "left" ? cut : side === "right" && !box.endX ? -cut : 0), l.pts[i][1] + (side === "top" ? cut : side === "bottom" ? -cut : 0)];
    }
  }
  placeLabels(links, solid, groups, S);
  // From the top edge of the drawing down to the point itself.
  for (const l of links) { if (l.fromPoint) l.pts[0] = pointAt(all[l.from], l.fromPoint); if (l.toPoint) l.pts[l.pts.length - 1] = pointAt(all[l.to], l.toPoint); }

  const fillAt = (px, py) => { let f = T.canvas; for (const g of groups) if (px >= g.x && px <= g.x + g.w && py >= g.y && py <= g.y + g.h) f = pen.groupFill(g) ?? f; return f; };
  groups.forEach(pen.group);
  // Drawings first, so lines end on top of them.
  for (const e of leaves) if (e.art) pen.node(e);
  for (const l of links) pen.tag("line", { pts: l.pts, start: l.start, end: l.end, title: l.label, from: l.from, to: l.to, sa: l.sa, sb: l.sb, routing }, () => pen.connector(l.pts, l.type, l));
  for (const l of links) if (l.box) pen.tag("label", l.label, () => {
    pen.rect(l.box.x, l.box.y, l.box.w, l.box.h, fillAt(l.box.cx, l.box.cy), null, null, 0);
    pen.lines(l.lines, S.label, T.text, l.box.cx, l.box.y, ' text-anchor="middle"');
  });
  for (const e of leaves) if (!e.art) pen.node(Object.assign(e, { bg: fillAt(e.x, e.y), tint: tint || e.tint }));
  return all;
}

/** Legend entries: everything the diagram uses that carries meaning. `data.legend` can reword a label, never remove it. */
function legendOf(pen, data, { leaves, groups, links }) {
  const { spec, S, T, L } = pen, name = (id, label) => data.legend?.[id] ?? label, items = [], sw = L.legendSwatch, sh = 16;
  const add = (w, label, draw) => items.push({ w, label, draw });
  const used = (set, list, pick) => Object.keys(set).filter((k) => list.some((e) => pick(e) === k));
  const boxes = leaves.filter((e) => e.fmt !== "bullet" && !e.art), kindOf = (e) => e.kind ?? "existing";
  for (const k of used(spec.nodes, [...boxes, ...leaves.filter((e) => e.faclon?.length).map(() => ({ kind: "faclon" }))], kindOf)) {
    const n = spec.nodes[k], c = T.colors[n.color], own = boxes.filter((e) => kindOf(e) === k), small = n.shape === "circle" || (own.length > 0 && own.every((e) => e.fmt === "small"));
    if (small) add(sh, name(k, n.label), (x, y) => pen.mark({ kind: k }, x, y, sh, sh));
    else add(sw, name(k, n.label), (x, y) => { pen.rect(x, y, sw, sh, T.node, c, n.dash, L.legendRadius); if (n.block) pen.strip(x, y, sh, sh, c, L.legendRadius); });
  }
  const seen = new Set();
  for (const e of leaves.filter((x) => x.fmt === "bullet")) {
    const label = e.category ?? name(kindOf(e), spec.nodes[kindOf(e)].label);
    if (!seen.has(label)) { seen.add(label); add(L.bullet, label, (x, y) => pen.bullet(e, x + L.bullet / 2, y + sh / 2)); }
  }
  for (const k of used(spec.shapes, [...boxes, ...groups], (e) => e.shape)) if (spec.shapes[k].label) { const w = k === "pill" ? sw : sh; add(w, name(k, spec.shapes[k].label), (x, y) => pen.shape(k, x, y, w, sh, { fill: T.node, line: T.colors.neutral })); }
  for (const k of used(spec.nodeLines, boxes, (e) => e.line)) if (spec.nodeLines[k].label) add(sw, name(k, spec.nodeLines[k].label), (x, y) => { pen.rect(x, y, sw, sh, T.node, T.colors.faclon, spec.nodeLines[k].dash, L.legendRadius); if (k === "double") pen.rect(x + 3, y + 3, sw - 6, sh - 6, null, T.colors.faclon, null, 2); });
  if (boxes.some((e) => e.component)) add(sh, name("component", spec.component.label), (x, y) => pen.icon(spec.component.icon, x, y, sh, T.text));
  for (const k of used(spec.groups, groups, (g) => g.kind ?? "location")) add(sw, name(k, spec.groups[k].label), (x, y) => { const g = spec.groups[k], c = T.colors[g.color]; if (g.tab) pen.rect(x, y, 12, 4, pen.groupFill({ kind: k, depth: 0 }), c, null, 0); pen.rect(x, y + (g.tab ? 4 : 0), sw, sh - (g.tab ? 4 : 0), pen.groupFill({ kind: k, depth: 0 }), c, g.dash, g.tab ? 0 : L.legendRadius); });
  for (const k of used(spec.connectors, links, (l) => l.type)) { const plain = links.filter((l) => l.type === k).every((l) => l.end !== "arrow" && l.start !== "arrow"); add(sw, name(k, spec.connectors[k].label), (x, y) => pen.connector([[x, y + sh / 2], [x + sw, y + sh / 2]], k, { end: plain ? "none" : "arrow" })); }
  for (const k of Object.keys(spec.endings)) if (spec.endings[k].label && links.some((l) => l.start === k || l.end === k)) add(sw, name(k, spec.endings[k].label), (x, y) => pen.connector([[x, y + sh / 2], [x + sw, y + sh / 2]], "data", { end: k }));
  for (const k of used(spec.badges, boxes, (e) => e.status)) add(L.badge, name(k, spec.badges[k].label), (x, y) => pen.badge(k, x + L.badge / 2, y + sh / 2));
  for (const [k, label] of Object.entries(data.badgeLegend ?? {})) {
    const sample = k === "text" ? boxes.find((e) => e.badge && !BADGE_SHAPES.includes(e.badge))?.badge : k;
    if (sample && boxes.some((e) => e.badge === sample)) { const w = pen.badgeWidth(sample); add(w, label, (x, y) => pen.badge(sample, x + w / 2, y + sh / 2)); }
  }
  for (const u of spec.deploymentUnits) if (boxes.some((e) => e.units?.some((x) => x.type === u.id))) add(sh, u.label, (x, y) => pen.text({ ...S.legend, weight: S.title.weight }, T.text, x, y + sh / 2 + S.legend.size * 0.36, u.id));
  return items;
}

/** Data checked against the spec and the icons that can be drawn. */
function checked(spec, data, icons) {
  const errs = validateArchitecture(spec, data, new Set([...Object.keys(icons ?? {}), ...Object.keys(spec.icons), ...(spec.iconSet ?? []).map((i) => i.id)]));
  if (errs.length) throw new Error(`Diagram not valid:\n- ${errs.join("\n- ")}`);
}

/** Legend positions from x = M to W - M: [x, row] for each entry. */
function legendSpots(legend, { S, L }, W, M) {
  let x = M, row = 0;
  return legend.map((i) => { const w = i.w + L.legendGap + width(i.label, S.legend); if (x > M && x + w > W - M) { x = M; row++; } const at = [x, row]; x += w + L.legendItemGap; return at; });
}
function drawLegend(pen, legend, spots, y, x1, x2) {
  const { S, T, L, st } = pen, rowH = Math.max(S.legend.lineHeight, 16) + L.legendRowGap;
  pen.out.push(`<line x1="${x1}" y1="${y - L.legendTop}" x2="${x2}" y2="${y - L.legendTop}" stroke="${pen.hex(T.divider)}" stroke-width="${st.outline}"/>`);
  legend.forEach((i, n) => {
    const [lx, row] = spots[n], mid = y + row * rowH + S.legend.lineHeight / 2;
    i.draw(lx, mid - 8);
    pen.text(S.legend, T.muted, lx + i.w + L.legendGap, mid + S.legend.size * 0.36, i.label);
  });
}

/** Give a measured diagram the full w × h of a slide: only the gaps between the top-level parts open, up to maxGap. Elements keep their size. */
function fill(root, w, h, maxGap) {
  const row = root.dir === "row", n = root.gaps.length;
  let extra = row ? w - root.w : h - root.h;
  for (let more = n > 0; more && extra >= G * n; ) { more = false; for (let i = 0; i < n; i++) if (root.gaps[i] < maxGap && extra >= G) { root.gaps[i] += G; root.main += G; extra -= G; more = true; } }
  root.w = Math.max(w, root.w); root.h = Math.max(h, root.h);
}

/** Size of what is really drawn: boxes with their offset outlines, lines and labels. A sequence includes its lifelines. */
function drawnSize({ flat, links, sequence }) {
  if (sequence) return [sequence.w, sequence.bottom];
  const xs = [], ys = [], add = (x, y) => { xs.push(x); ys.push(y); };
  for (const e of flat) if (e.kind !== "none") { add(e.x, e.y - (e.pile ?? 0)); add(e.x + e.w + (e.pile ?? 0), e.y + e.h); }
  for (const l of links) { l.pts.forEach(([x, y]) => add(x, y)); if (l.box) { add(l.box.x, l.box.y); add(l.box.x + l.box.w, l.box.y + l.box.h); } }
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

/** How much of the slide area a diagram of dw × dh fills, and what to change when a target in spec.slide.fill is missed. */
function fillReport({ fill: F }, dw, dh, w, h) {
  const part = (v) => Math.min(1, Math.round(v * 100) / 100), fw = part(dw / w), fh = part(dh / h);
  const hint = fw >= F.width && fh >= F.height ? "" : ` data-layout-hint="${dw / dh > w / h ? F.hints.wide : F.hints.tall}"`;
  return ` data-fill-width="${fw.toFixed(2)}" data-fill-height="${fh.toFixed(2)}"${hint}`;
}

/**
 * Draw a planned diagram as large as the area allows: scaled as a whole, up or down, until it meets the full width or the full height,
 * then centred. Boxes keep hugging their content; only the gaps between the main parts open up in the direction that has room left.
 */
function drawToFit(pen, data, body, { spec, ctx, icons, step, annotate }, x, y, w, h) {
  const { root } = body, zoom = Math.min(spec.slide.maxScale, w / root.w, h / root.h), snap = (v) => Math.floor(v / zoom / G + 1e-6) * G, W = snap(w), H = snap(h);
  // Outlines and connectors keep their width at every scale.
  const big = architecturePen(spec, ctx, { icons, theme: data.theme, size: data.size, step, align: data.align, zoom, annotate });
  fill(root, W, H, spec.slide.maxGap);
  drawArchitecture(big, body, 0, 0, W, H);
  const report = data.size === "slide" ? fillReport(spec.slide, ...drawnSize(body).map((v) => v * zoom), w, h) : "";
  const n = (v) => Math.round(v * 1e4) / 1e4;
  pen.out.push(`<g transform="translate(${n(x + (w - W * zoom) / 2)},${n(y + (data.align === "top" ? 0 : (h - H * zoom) / 2))})${zoom === 1 ? "" : ` scale(${n(zoom)})`}" data-smallest-text="${n(Math.min(...Object.entries(big.S).filter(([k]) => ["title", "detail", "label"].includes(k)).map(([, f]) => f.size)) * zoom)}"${report}>${big.out.join("")}</g>`);
}

/**
 * The diagram and its legend for one deck slide, exactly w × h, without title: { svg (inner markup) }.
 * Uses the first step in spec.slide, from roomy to compact, that fits at full size. A diagram too large for all of them is
 * scaled down as a whole, from the step that keeps the text largest. The arrangement given in the data never changes.
 */
export function fitArchitecture(spec, data, ctx, w, h, { icons, annotate } = {}) {
  data = { ...data, size: "slide" };
  checked(spec, data, icons);
  spec = withIllustrations(spec, data);
  let best;
  for (const step of spec.slide.steps) {
    const pen = architecturePen(spec, ctx, { icons, theme: data.theme, step, align: data.align, annotate }), { S, L } = pen, edge = pen.st.outline / 2;
    const body = planArchitecture(pen, data), legend = legendOf(pen, data, body), spots = legendSpots(legend, pen, w, 0);
    const ly = h - S.legend.lineHeight - (spots.at(-1)?.[1] ?? 0) * (Math.max(S.legend.lineHeight, 16) + L.legendRowGap);
    const H = Math.floor((ly - L.legendTop - L.headerGap - edge) / G) * G, scale = Math.min(1, (w - edge * 2) / body.root.w, H / body.root.h), text = scale * S.title.size;
    if (!best || text > best.text) best = { pen, body, legend, spots, ly, H, edge, step, text };
    if (scale === 1) { best = { pen, body, legend, spots, ly, H, edge, step, text }; break; }
  }
  const { pen, body, legend, spots, ly, H, edge, step } = best;
  drawToFit(pen, data, body, { spec, ctx, icons, step, annotate }, edge, edge, w - edge * 2, H);
  pen.tag("legend", "Legend", () => drawLegend(pen, legend, spots, ly, 0, w));
  return { svg: pen.out.join(""), step: step.id };
}

/**
 * Render a diagram. data: see dataShape in architecture.json.
 * icons: Lucide nodes by name (defaults to the set embedded in architecture.json).
 */
export function renderArchitecture(spec, data, ctx, { icons } = {}) {
  if (data?.size === "slide") throw new Error("A slide needs the deck master: use renderArchitectureSlide in layouts.js");
  checked(spec, data, icons);
  spec = withIllustrations(spec, data);
  const pen = architecturePen(spec, ctx, { icons, theme: data.theme, size: data.size, align: data.align }), { S, T, L } = pen;
  const body = planArchitecture(pen, data), { root } = body, M = L.margin, legend = legendOf(pen, data, body), rowH = Math.max(S.legend.lineHeight, 16) + L.legendRowGap;

  const layoutAt = (W) => {
    const titleLines = wrap(data.title, S.heading, W - M * 2), descLines = wrap(data.description, S.description, Math.min(W - M * 2, L.descriptionWidth));
    const top = up(M + titleLines.length * S.heading.lineHeight + (descLines.length ? L.descriptionGap + descLines.length * S.description.lineHeight : 0) + L.headerGap, 16);
    const spots = legendSpots(legend, pen, W, M), row = spots.at(-1)?.[1] ?? 0;
    return { W, titleLines, descLines, top, spots, H: up(up(top + root.h + L.headerGap) + L.legendTop + row * rowH + S.legend.lineHeight + M) };
  };
  // Without an artboard the canvas fits the diagram; with one, use the smallest standard size that holds it.
  let fit = layoutAt(up(Math.max(root.w + M * 2, L.minWidth)));
  if (data.artboard) {
    const ratio = data.ratio ? spec.artboards.ratios[data.ratio] : 0, widths = data.artboard === "auto" ? spec.artboards.widths : [Number(data.artboard)];
    const ok = widths.filter((w) => w >= root.w + M * 2).sort((a, b) => a - b).map(layoutAt).find((f) => !ratio || f.H <= f.W / ratio) ?? (ratio ? layoutAt(Math.max(...widths)) : undefined);
    if (!ok) throw new Error(`Diagram does not fit: it needs ${fit.W} × ${fit.H} px, more than artboard ${data.artboard}${data.ratio ? ` at ${data.ratio}` : ""}. Use a larger artboard, another ratio, or split the diagram.`);
    fit = ok;
    if (ratio) fit.H = Math.round(fit.W / ratio);
  }
  const { W, H, titleLines, descLines, top, spots } = fit;
  const y = pen.lines(titleLines, S.heading, T.text, M, M);
  if (descLines.length) pen.lines(descLines, S.description, T.muted, M, y + L.descriptionGap);
  const bottom = up(top + root.h + L.headerGap);
  const ly = data.artboard ? H - M - S.legend.lineHeight - (spots.at(-1)?.[1] ?? 0) * rowH : bottom + L.legendTop;
  // An artboard with a fixed ratio is filled like a slide; any other canvas follows the diagram.
  if (data.ratio) drawToFit(pen, data, body, { spec, ctx, icons }, M, top, W - M * 2, ly - L.legendTop - L.headerGap - top);
  else drawArchitecture(pen, body, data.artboard ? Math.floor((W - root.w) / 2 / G) * G : M, top, W, bottom);
  drawLegend(pen, legend, spots, ly, M, W - M);
  return pen.svg(W, H, data.title);
}

/** One illustration on its own as SVG, from a description or the id of an example. points: { a: label } shows those letters; faclon: parts drawn in Brand. */
export function renderArchitectureIllustration(spec, drawing, ctx, { theme = "light", faclon = [], background = true } = {}) {
  const art = typeof drawing === "string" ? spec.illustrations.find((i) => i.id === drawing) : drawIllustration(drawing, spec.illustrationDrawing);
  if (!art) throw new Error(`No example illustration "${drawing}"`);
  if (!spec.themes[theme]) throw new Error(`theme is ${Object.keys(spec.themes).join(" or ")}`);
  const parts = partsOf(art), wrong = faclon.filter((p) => !parts.includes(p));
  if (wrong.length) throw new Error(`No part "${wrong.join('", "')}" in this illustration; it has ${parts.join(", ") || "none"}`);
  const pen = architecturePen(spec, ctx, { theme });
  pen.illustration(art, 0, 0, 1, { faclon });
  for (const p of art.points) pen.marker(p.id, p.marker.x, p.marker.y, faclon.includes(p.id));
  const svg = pen.svg(art.width, art.height, art.label);
  return background ? svg : svg.replace(/<rect [^>]*\/>/, "");
}

/** Architecture section without the raw icon and illustration geometry (what the MCP returns). */
export function architectureGuidelines({ icons, illustrations = [], products = [], technologies = [], ...spec }) {
  return { ...spec, products: products.map(({ id, name }) => ({ id, name })), technologies: technologies.map(({ id, name }) => ({ id, name })), illustrations: illustrations.map(({ shapes, points, ...i }) => ({ ...i, points: points.map((p) => p.id), parts: partsOf({ shapes }) })) };
}
