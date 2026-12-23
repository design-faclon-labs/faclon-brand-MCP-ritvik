// Figures for the architecture guide: small specimens, measurements and "don't" examples.
// They use the same pen as real diagrams, so the guide always shows what the renderer draws.
import { drawIllustration } from "./architecture-drawing.js";
import { architecturePen, drawArchitecture, planArchitecture } from "./architecture.js";

const W = 560, H = 320, WIDE = 1152;
const node = (title, o = {}) => ({ title, ...o });
const user = { icon: "user" };
const label = (o = {}) => node("Primary label", { detail: "Secondary text", ...o });

/** Drawing helpers for one figure. */
function board(pen, w, h) {
  const { S, T, hex, out } = pen;
  let n = 0;
  const ids = (list) => list.map((e) => ({ id: `f${n++}`, ...e, ...(e.children ? { children: ids(e.children) } : {}) }));
  const plan = (children, o) => planArchitecture(pen, { ...o, children: ids([].concat(children)) });
  /** Draw elements with the top left at x, y. Returns them in order. */
  const at = (children, x, y, o) => { const p = plan(children, o); drawArchitecture(pen, p, x, y, w, h); return p.flat; };
  /** Draw elements centred on cx, cy. */
  const put = (children, cx, cy, o) => { const p = plan(children, o); drawArchitecture(pen, p, Math.round((cx - p.root.w / 2) / 8) * 8, Math.round((cy - p.root.h / 2) / 8) * 8, w, h); return p.flat; };
  /** One element per cell, row by row. */
  const grid = (cols, items, area = { x: 0, y: 0, w, h }) => { const rows = Math.ceil(items.length / cols); items.forEach((e, i) => e && put(e, area.x + (area.w / cols) * ((i % cols) + 0.5), area.y + (area.h / rows) * (Math.floor(i / cols) + 0.5))); };
  const note = (s, x, y, anchor = "start", color = T.muted) => pen.text(S.label, color, x, y + S.label.size * 0.36, s, ` text-anchor="${anchor}"`);
  const line = (x1, y1, x2, y2, color = T.colors.faclon, extra = "") => out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${hex(color)}" stroke-width="1"${extra}/>`);
  // Measurements in Brand: size with end ticks, and spacing as a tinted area.
  const across = (x1, x2, y, s, below) => { line(x1, y, x2, y); line(x1, y - 4, x1, y + 4); line(x2, y - 4, x2, y + 4); note(s, (x1 + x2) / 2, below ? y + 14 : y - 12, "middle", T.colors.faclon); };
  const down = (x, y1, y2, s) => { line(x, y1, x, y2); line(x - 4, y1, x + 4, y1); line(x - 4, y2, x + 4, y2); note(s, x + 10, (y1 + y2) / 2, "start", T.colors.faclon); };
  const space = (x, y, sw, sh) => out.push(`<rect x="${x}" y="${y}" width="${sw}" height="${sh}" fill="${hex(T.colors.faclon)}" fill-opacity="0.16"/>`);
  const frame = (x, y, sw, sh) => out.push(`<rect x="${x}" y="${y}" width="${sw}" height="${sh}" fill="none" stroke="${hex(T.colors.faclon)}" stroke-width="1" stroke-dasharray="2 2"/>`);
  return { pen, w, h, at, put, grid, note, line, across, down, space, frame };
}

const child = (title = "Child node", o = {}) => node(title, { width: 192, ...o });
const parent = (children, o = {}) => node("Parent node", { children, ...o });

/** Two small nodes joined by one connector. */
const routing = (kind) => (b) => {
  const small = (o) => label({ format: "small", icon: "server", ...o });
  const [a] = b.at(small(), 96, 72), [z] = b.at(small({ kind: "faclon" }), 352, 168);
  const ax = a.x + 80, zx = z.x + 32, ay = a.y + 24, zy = z.y + 24, m = 264;
  const pts = kind === "bezier" ? [[ax, ay], [zx, zy]] : kind === "straight" ? [[ax, ay + 9], [zx, zy - 9]] : [[ax, ay], [m, ay], [m, zy], [zx, zy]];
  b.pen.connector(pts, "data", { routing: kind });
};

const growth = (kind) => (b) => {
  const base = { kind, icon: "server", width: 240 };
  const items = [node("One line", base), node("Two lines", { ...base, detail: "Text is centred" }), node("More than two lines of text", { ...base, detail: "Text starts at the top and the node grows" })];
  items.forEach((e, i) => b.at(e, 40 + i * 272, 64));
  b.at(node("Expanded for nesting", { icon: "server", kind: kind === "faclon" ? "system" : "location", block: kind === "faclon", children: [child("Child node", { kind })] }), 40 + 3 * 272, 64);
};

const nested = (o) => (b) => b.put(parent([child("Child node 1"), child("Child node 2")], o), W / 2, H / 2);

const themeFigure = (b) => b.grid(4, [
  node("Large node", { detail: "Outlined", icon: "server" }), node("Large node", { detail: "Colour block", icon: "server", kind: "faclon" }),
  node("Small node", { detail: "Outlined", icon: "server", format: "small" }), node("Small node", { detail: "Filled", icon: "server", kind: "faclon", format: "small" }),
  node("Large node", { detail: "Outlined, Subtle fill", icon: "server", tint: true }), node("Large node", { detail: "Block, Subtle fill", icon: "server", kind: "faclon", tint: true }),
  node("Small node", { detail: "Third party", icon: "cloud", kind: "external", format: "small" }), node("Person", { detail: "Filled", ...user, kind: "actor" }),
]);

const CAMERAS = { faclon: ["a", "b", "c"] };
/** An illustration centred on cx, cy. */
const art = (b, id, cx, cy, scale, o) => { const i = b.pen.S.illustrations.find((x) => x.id === id); b.pen.illustration(i, Math.round(cx - (i.width * scale) / 2), Math.round(cy - (i.height * scale) / 2), scale, o); };
/** An illustration built up in four panels: blocks, real shapes, details, then the part Faclon installs. */
const stepsFigure = (id, blocks, cuts, captions) => (b) => {
  const D = b.pen.spec.illustrationDrawing, ex = D.examples.find((x) => x.id === id), all = { ...ex, width: 280, shapes: [...blocks, ...ex.shapes] }, n = blocks.length, cell = b.w / captions.length;
  captions.forEach((caption, i) => {
    const art = drawIllustration(all, D, { only: (_, k) => (i ? k >= n && k < n + cuts[i - 1] : k < n) }), x = Math.round(cell * i + (cell - art.width) / 2), y = Math.round((b.h - 40 - art.height) / 2), last = i === captions.length - 1;
    b.pen.illustration(art, x, y, 1, { faclon: last ? ["a"] : [] });
    if (last) for (const p of art.points) b.pen.marker(p.id, x + p.marker.x, y + p.marker.y, true);
    b.note(`${i + 1}. ${caption}`, cell * (i + 0.5), b.h - 28, "middle", b.pen.T.text);
  });
};
/** One worked example with every point marked. */
const libraryFigure = (id) => (b) => { const i = b.pen.S.illustrations.find((x) => x.id === id), s = Math.min(1, 512 / i.width, 288 / i.height), x = (W - i.width * s) / 2, y = (H - i.height * s) / 2, own = i.shapes.map((q) => q.part); b.pen.illustration(i, x, y, s, { faclon: own.filter(Boolean) }); for (const p of i.points) b.pen.marker(p.id, x + p.marker.x * s, y + p.marker.y * s, own.includes(p.id)); };

const styled = (mk) => ["solid", "dashed", "double"].flatMap((l) => mk(l, `${l[0].toUpperCase()}${l.slice(1)} line`));
const legendRow = (b, x, y, label, draw) => { draw(x, y); b.note(label, x + 44, y + 8); };

/** id → { w?, h?, theme?, draw }. The captions live in architecture.json → guide. */
export const architectureFigures = {
  // Nodes
  "bullet-labels": { draw: (b) => b.grid(2, [label({ format: "bullet", label: "below", kind: "actor", width: 128 }), label({ format: "bullet", kind: "actor" })]) },
  "bullet-shapes": { draw: (b) => [["Circle node", "circle", "faclon"], ["Diamond node", "diamond", "existing"], ["Square node", "square", "actor"], ["Triangle node", "triangle", "existing"]].forEach(([t, shape, kind], i) => b.at(node(t, { shape, kind, format: "bullet" }), 216, 72 + i * 48)) },
  "small-labels": { draw: (b) => b.grid(2, [label({ format: "small", icon: "server" }), label({ format: "small", icon: "server", label: "right" })]) },
  "small-shapes": { draw: (b) => b.grid(3, [["Rounded", "rounded", "faclon", "server"], ["Square", "square", "faclon", "database"], ["Circle", "circle", "actor", "user"], ["Hexagon", "hexagon", "existing", "integration"], ["Diamond", "diamond", "existing", "decision"], ["Pill", "pill", "faclon", "platform"]].map(([t, shape, kind, icon]) => node(t, { shape, kind, icon, format: "small" }))) },
  "large-icon": { draw: (b) => b.put([node("Outlined node", { detail: "Secondary text", icon: "server" }), node("Colour block node", { detail: "Secondary text", icon: "server", kind: "faclon" })].map((e) => ({ kind: "none", children: [e] })), W / 2, H / 2, { layout: "column" }) },
  "large-plain": { draw: (b) => b.put([node("Outlined node", { detail: "Customer system" }), node("Outlined node", { detail: "Faclon component", kind: "faclon" })].map((e) => ({ kind: "none", children: [e] })), W / 2, H / 2, { layout: "column" }) },
  "large-white": { draw: (b) => variations(b, false) },
  "large-subtle": { draw: (b) => variations(b, true) },
  "text-outlined": { w: WIDE, h: 280, draw: growth("existing") },
  "text-block": { w: WIDE, h: 280, draw: growth("faclon") },
  "nesting-large": { draw: nested({ icon: "server" }) },
  "nesting-small": { draw: (b) => b.put(parent([node("Child node", { format: "small", icon: "server" }), node("Child node", { format: "small", icon: "database", kind: "faclon" })], { layout: "row" }), W / 2, H / 2) },

  // Connectors
  "connector-lines": { draw: (b) => Object.entries(b.pen.spec.connectors).forEach(([k, c], i) => { const y = 60 + i * 40; b.note(c.label, 112, y); b.pen.connector([[272, y], [448, y]], k, { end: "none" }); }) },
  "connector-endings": { draw: (b) => Object.entries(b.pen.spec.endings).filter(([k]) => k !== "none").forEach(([k, c], i) => { const y = 60 + i * 40; b.note(c.label ?? "Direction", 112, y); b.pen.connector([[272, y], [448, y]], "data", { end: k }); }) },
  "routing-square": { draw: routing("square") },
  "routing-rounded": { draw: routing("rounded") },
  "routing-straight": { draw: routing("straight") },
  "routing-bezier": { draw: routing("bezier") },

  // Iconography
  "icons-fill": { draw: (b) => b.grid(2, [node("White on Brand", { icon: "ml", kind: "faclon" }), node("Dark on White", { icon: "ml" }), node("White on Dark", { icon: "maintenance", kind: "actor" }), node("Dark on Subtle", { icon: "maintenance", tint: true })].map((e) => ({ ...e, format: "small", width: 144 }))) },
  "icons-products": { draw: (b) => b.grid(4, b.pen.S.products.slice(0, 7).map((p) => node(p.name, { kind: "faclon", format: "small", width: 112 }))) },
  "products-large": { draw: (b) => b.grid(2, ["I/O Sense", "I/O Connect", "Bruce AI", "DeepSense"].map((t) => node(t, { kind: "faclon", width: 208 }))) },
  "products-icon": { draw: (b) => b.grid(2, [["I/O Sense", "dashboard"], ["I/O Connect", "integration"], ["Bruce AI", "agent"], ["DeepSense", "ml"]].map(([t, icon]) => node(t, { icon, kind: "faclon", width: 208, over: { noLogo: true } }))) },
  "tech-logos": { w: WIDE, h: 200, draw: (b) => b.grid(4, ["SAP", "AWS", "Siemens", "PostgreSQL", "Azure", "Power BI", "Apache Kafka", "Rockwell"].map((t) => node(t, { width: 240, kind: ["AWS", "Azure", "Power BI"].includes(t) ? "external" : undefined }))) },
  "logo-square": { draw: (b, { logo }) => {
    const [e] = b.put(label({ icon: "logo" }), W / 2, H / 2 + 16), x = e.x + 16, y = e.y + (e.h - 24) / 2, [, , vw, vh] = logo.mark.viewBox.split(/\s+/).map(Number), k = 24 / Math.max(vw, vh);
    b.pen.out.push(`<g transform="translate(${x + (24 - vw * k) / 2},${y + (24 - vh * k) / 2}) scale(${k})" fill="${b.pen.hex("brand")}">${logo.mark.paths.map((d) => `<path d="${d}"/>`).join("")}</g>`);
    b.frame(x, y, 24, 24); b.line(x + 12, y, x + 12, y - 40); b.note("24 px", x + 12, y - 50, "middle", b.pen.T.colors.faclon);
  } },
  "logo-name": { draw: (b) => b.put([node("Company name", { detail: "Secondary text", kind: "external" }), node("Company name", { detail: "Secondary text", kind: "external", icon: "cloud" })].map((e) => ({ kind: "none", children: [e] })), W / 2, H / 2, { layout: "column" }) },

  // Typography
  "type-alignment": { w: WIDE, h: 256, draw: (b) => {
    const long = { title: "Primary label may be longer", detail: "Secondary text may be longer too", icon: "server" };
    b.at(node("Primary label", { icon: "server", width: 208 }), 40, 64); b.at(label({ icon: "server", width: 208 }), 272, 64); b.at(node(long.title, { ...long, width: 208 }), 504, 64);
    b.at(node(long.title, { ...long, format: "small", kind: "faclon", label: "right", width: 192 }), 760, 64); b.at(node(long.title, { ...long, format: "small", kind: "faclon", width: 128 }), 984, 64);
  } },
  "type-dont-color": { draw: (b) => b.put(label({ over: { title: "red-600", detail: "brand-500" } }), W / 2, H / 2) },
  "type-dont-caps": { draw: (b) => b.put(node("PRIMARY LABEL", { detail: "SECONDARY TEXT" }), W / 2, H / 2) },
  "type-dont-size": { draw: (b) => b.put(label({ over: { titleStyle: "heading-medium-semibold", centre: true } }), W / 2, H / 2) },
  "type-dont-long": { draw: (b) => b.put(node("A very long label that describes this element with far too many details", { format: "small", icon: "server", width: 192 }), W / 2, H / 2) },

  // Grid and spacing
  "spec-bullet": { draw: (b) => {
    const [v] = b.at(label({ format: "bullet", label: "below", kind: "actor", width: 128 }), 80, 128), cx = v.x + 64;
    b.space(v.x, v.y + 12, 128, 6); b.line(cx, v.y + 2, cx, v.y - 24); b.note("8 px", cx, v.y - 34, "middle", b.pen.T.colors.faclon); b.note("8 px", v.x + 136, v.y + 14, "start", b.pen.T.colors.faclon);
    const [h] = b.at(label({ format: "bullet", kind: "actor" }), 344, 136);
    b.space(h.x + 8, h.y, 8, h.h); b.across(h.x + 8, h.x + 16, h.y - 12, "8 px"); b.across(h.x, h.x + 8, h.y + h.h + 12, "8 px", true);
  } },
  "spec-small": { draw: (b) => {
    const [v] = b.at(label({ format: "small", icon: "server", width: 128 }), 96, 104), mx = v.x + 40;
    b.frame(mx + 12, v.y + 12, 24, 24); b.line(mx + 24, v.y + 12, mx + 24, v.y - 16); b.note("24 px", mx + 24, v.y - 26, "middle", b.pen.T.colors.faclon);
    b.down(mx + 64, v.y, v.y + 48, "48 px"); b.space(v.x, v.y + 48, 128, 8); b.note("8 px", v.x - 8, v.y + 52, "end", b.pen.T.colors.faclon);
    const [r] = b.at(label({ format: "small", icon: "server", label: "right" }), 336, 128);
    b.space(r.x + 48, r.y, 8, 48); b.across(r.x + 48, r.x + 56, r.y - 12, "8 px"); b.across(r.x, r.x + 48, r.y + 64, "48 px", true);
  } },
  "spec-large-icon": { draw: (b) => {
    const [o] = b.at(label({ icon: "server" }), 160, 72);
    b.space(o.x, o.y, 16, 48); b.space(o.x + 40, o.y, 16, 48); b.space(o.x + 224, o.y, 16, 48); b.frame(o.x + 16, o.y + 12, 24, 24);
    b.across(o.x, o.x + 16, o.y - 12, "16"); b.across(o.x + 16, o.x + 40, o.y - 12, "24"); b.across(o.x + 40, o.x + 56, o.y - 12, "16"); b.across(o.x + 224, o.x + 240, o.y - 12, "16"); b.down(o.x + 256, o.y, o.y + 48, "48 px");
    const [k] = b.at(label({ icon: "server", kind: "faclon" }), 160, 184);
    b.space(k.x + 48, k.y, 16, 48); b.space(k.x + 224, k.y, 16, 48); b.across(k.x, k.x + 48, k.y + 60, "48", true); b.across(k.x + 48, k.x + 64, k.y + 60, "16", true); b.across(k.x + 224, k.x + 240, k.y + 60, "16", true); b.down(k.x + 256, k.y, k.y + 48, "48 px");
  } },
  "spec-large-plain": { draw: (b) => { const [o] = b.at(label(), 160, 136); b.space(o.x, o.y, 16, 48); b.space(o.x + 224, o.y, 16, 48); b.across(o.x, o.x + 16, o.y - 12, "16 px"); b.across(o.x + 224, o.x + 240, o.y - 12, "16 px"); b.down(o.x + 256, o.y, o.y + 48, "48 px"); } },
  "spec-radius": { draw: (b) => {
    const [s] = b.at(label({ format: "small", icon: "server", width: 128 }), 216, 48), [l] = b.at(label({ icon: "server" }), 160, 208);
    for (const [x, y] of [[s.x + 88, s.y], [l.x + 240, l.y]]) { b.pen.out.push(`<path d="M${x - 8},${y - 5}Q${x + 5},${y - 5} ${x + 5},${y + 8}" fill="none" stroke="${b.pen.hex(b.pen.T.colors.faclon)}"/>`); b.note("8 px", x + 12, y - 6, "start", b.pen.T.colors.faclon); }
  } },
  "spec-nesting": { draw: (b) => {
    const [g, a, c] = b.at(parent([child("Child node 1"), child("Child node 2")]), 160, 56);
    b.space(g.x, g.y + 48, 24, g.h - 48); b.space(g.x + g.w - 24, g.y + 48, 24, g.h - 48); b.space(a.x, a.y + a.h, a.w, c.y - a.y - a.h); b.space(a.x, c.y + c.h, a.w, 24);
    b.down(g.x + g.w + 16, g.y, g.y + 48, "48 px"); b.down(g.x + g.w + 16, a.y + a.h, c.y, "16 px"); b.down(g.x + g.w + 16, c.y + c.h, g.y + g.h, "24 px"); b.across(g.x, g.x + 24, g.y + g.h + 12, "24 px", true);
  } },
  grid: { w: WIDE, h: 432, draw: (b) => {
    const rule = (step, o) => { for (let x = 0; x <= b.w; x += step) b.line(x, 0, x, b.h, "brand-500", ` stroke-opacity="${o}"`); for (let y = 0; y <= b.h; y += step) b.line(0, y, b.w, y, "brand-500", ` stroke-opacity="${o}"`); };
    b.at([
      { kind: "none", children: [node("Person", { id: "p", ...user, kind: "actor" }), node("Service", { id: "s", icon: "server", format: "small" })] },
      node("Parent node", { icon: "layers", children: [label({ id: "a", icon: "server", kind: "faclon" }), label({ id: "b", icon: "server" }), label({ id: "c", icon: "database" })] }),
      { kind: "none", children: [node("Storage", { id: "d", icon: "storage", format: "small" }), node("Report", { id: "e", icon: "report", format: "small", kind: "faclon" })] },
    ], 192, 96, { connectors: [{ from: "p", to: "a" }, { from: "s", to: "b" }, { from: "a", to: "d" }, { from: "c", to: "e" }, { from: "p", to: "s", direction: "both" }] });
    rule(8, 0.12); rule(48, 0.35);
  } },
  artboards: { w: WIDE, h: 368, draw: (b) => {
    const { widths, ratios } = b.pen.spec.artboards, k = 0.2, { T } = b.pen; let x = 56;
    [...widths].sort((p, q) => q - p).forEach((w, i) => { const y = 48 + i * 104; b.pen.rect(56, y, w * k, 56, T.fills[0], T.colors.neutral); b.note(`${w} px`, 72, y + 28, "start", T.text); });
    x = 448;
    Object.entries(ratios).forEach(([name, r]) => { const h = 88, w = h * r; b.pen.rect(x, 132, w, h, T.fills[0], T.colors.neutral); b.note(name, x + w / 2, 132 + h / 2, "middle", T.text); x += w + 24; });
  } },

  // Color
  "color-light": { w: WIDE, h: 320, theme: "light", draw: themeFigure },
  "color-dark": { w: WIDE, h: 320, theme: "dark", draw: themeFigure },
  "color-dont-transparent": { draw: (b) => b.put(node("Parent node", { kind: "system", over: { fill: "brand-100" }, children: [child("Child node 1", { over: { fill: "brand-100" } }), child("Child node 2", { over: { fill: "brand-100" } })] }), W / 2, H / 2) },
  "color-dont-mix": { draw: (b) => b.put(label({ icon: "server", kind: "faclon", over: { line: "red-600", fill: "green-100", block: "brand-500" } }), W / 2, H / 2) },
  "color-dont-contrast": { draw: (b) => b.put(parent([child("Child node 1", { over: { line: "grey-0" } }), child("Child node 2", { over: { line: "grey-0" } })], { over: { line: "grey-100", fill: "grey-100" } }), W / 2, H / 2) },
  "color-dont-fill": { draw: (b) => b.put([node("Category A", { detail: "White fill", icon: "server" }), node("Category B", { detail: "Subtle fill", icon: "server", over: { fill: "grey-100" } })].map((e) => ({ kind: "none", children: [e] })), W / 2, H / 2, { layout: "column" }) },

  // Additional elements
  "add-lines": { w: WIDE, h: 400, draw: (b) => b.grid(3, styled((line, t) => [node(t, { line, icon: "server", kind: "faclon", format: "small" }), node(t, { line, icon: "server", kind: "faclon" }), node(line === "dashed" ? "Third party" : t, { line: line === "dashed" ? undefined : line, kind: line === "dashed" ? "external" : "existing", icon: "server" })])) },
  "add-badges": { w: WIDE, h: 400, draw: (b) => b.grid(4, [
    node("Shape badge", { icon: "server", kind: "faclon", format: "small", badge: "triangle" }), node("Shape badge", { icon: "user", kind: "actor", badge: "square" }), node("Shape badge", { icon: "server", badge: "circle" }), node("Shape badge", { icon: "server", kind: "faclon", badge: "diamond" }),
    node("Text badge", { icon: "server", kind: "faclon", format: "small", badge: "+25" }), node("Text badge", { icon: "user", kind: "actor", badge: "1" }), node("Text badge", { icon: "server", badge: "ABC" }), node("Text badge", { icon: "server", kind: "faclon", badge: "v2" }),
    node("Healthy", { icon: "server", kind: "faclon", format: "small", status: "healthy" }), node("At risk", { icon: "server", format: "small", status: "at-risk" }), node("Down", { icon: "server", status: "down" }), node("Healthy", { icon: "server", kind: "faclon", status: "healthy" }),
  ]) },
  "add-multiple": { w: WIDE, h: 288, draw: (b) => b.grid(4, [
    node("Operator", { icon: "operator", kind: "actor", instances: 12 }), node("Gateway", { icon: "gateway", kind: "faclon", format: "small", instances: 4 }), node("PLC", { icon: "plc", instances: 6 }), node("Edge gateway", { icon: "gateway", kind: "faclon", instances: 9 }),
    node("Server", { icon: "server", format: "small", shape: "square", instances: 3 }), node("Site", { icon: "plant", format: "small", instances: 7 }), node("Cloud service", { kind: "external", icon: "cloud", instances: 2 }), node("Historian", { shape: "square", icon: "historian", instances: 5 }),
  ]) },

  // Illustrations
  "ill-views": { w: WIDE, h: 360, draw: (b) => {
    art(b, "conveyor-cameras", W / 2, 168, 0.6, CAMERAS); art(b, "heat-exchanger", W + 32 + W / 2, 168, 0.95);
    b.note("Isometric: a scene, seen from above", W / 2, 340, "middle"); b.note("2D: one machine, seen from the side", W + 32 + W / 2, 340, "middle");
  } },
  // Size and alignment
  "size-hug": { draw: (b) => flowFigure(b) },
  "size-stretched": { draw: (b) => flowFigure(b, { stretched: true }) },
  "size-top": { draw: (b) => flowFigure(b, { align: "top" }) },
  "size-full": { draw: (b) => flowFigure(b, { full: true }) },
  "fit-full": { draw: (b) => fitFigure(b) },
  "fit-small": { draw: (b) => fitFigure(b, 0.5) },
  "ref-same": { draw: (b) => referenceFigure(b, "column") },
  "ref-turned": { draw: (b) => referenceFigure(b, "row") },
  "ref-grid": { w: WIDE, h: 320, draw: (b) => {
    const at = (title, col, row, o) => node(title, { id: title, col, row, ...o });
    const [, , , , last] = b.put([at("Col 1, row 1", 1, 1), at("Col 2, row 1", 2, 1), at("Col 1, row 2", 1, 2), at("Col 3, row 2", 3, 2, { kind: "faclon" }), at("Col 1 to 3, row 3", 1, 3, { colSpan: 3 })], WIDE / 2, 160, { layout: "grid" });
    const [first] = [last], cw = (last.w - 0) / 3, y = 160 - 24;
    b.frame(first.x + cw + 16, y, cw - 32, 48); b.note("Empty place", first.x + first.w / 2, y + 24, "middle", b.pen.T.colors.faclon);
  } },
  "lane-steps": { w: WIDE, h: 360, draw: (b) => {
    const s = (title, step, o) => node(title, { id: title, step, width: 176, ...o }), lane = (title, kind, children) => ({ id: title, title, kind, layout: "row", children });
    b.put([lane("Operations", "lane", [s("Step 2", 2), s("Step 4", 4)]), lane("Faclon platform", "system", [s("Step 1", 1, { kind: "faclon" }), s("Step 3", 3, { kind: "faclon" })])], WIDE / 2, 180, { layout: "column", connectors: [{ from: "Step 1", to: "Step 2" }, { from: "Step 2", to: "Step 3" }, { from: "Step 3", to: "Step 4" }] });
  } },
  "sequence": { w: WIDE, h: 360, draw: (b) => b.put([node("Gateway", { id: "g", kind: "faclon" }), node("I/O Sense", { id: "s", kind: "faclon" }), node("ERP", { id: "e" })], WIDE / 2, 180, { type: "sequence", connectors: [{ from: "g", to: "s", label: "Reading" }, { from: "s", to: "s", label: "Check limits" }, { from: "s", to: "e", label: "Create order" }, { from: "e", to: "s", label: "Order number", type: "reply" }] }) },
  "data-table": { draw: (b) => b.put(node("Asset", { icon: "machine", fields: [{ name: "asset_id", type: "uuid", key: "PK" }, { name: "plant_id", type: "uuid", key: "FK" }, { name: "name", type: "text" }] }), W / 2, H / 2) },
  "data-endings": { draw: (b) => { const { pen } = b, { S, T } = pen; [["one", "Exactly one"], ["many", "One or more"]].forEach(([end, t], i) => { const y = H / 2 - 32 + i * 64; pen.connector([[W / 2 - 160, y], [W / 2 - 24, y]], "data", { end }); pen.rect(W / 2 - 24, y - 16, 8, 32, T.node, T.colors.neutral, null, 0); pen.lines([t], S.detail, T.text, W / 2 + 8, y - S.detail.lineHeight / 2); }); } },
  "ill-iso-steps": { w: WIDE, h: 344, draw: stepsFigure("storage-tank", [{ box: [0, 0, 0], size: [180, 160, 14] }, { box: [30, 20, 14], size: [120, 120, 170] }, { box: [150, 70, 74], size: [68, 20, 20] }], [3, 10, 11], ["Block out the parts", "Give them their real shape", "Add supports and movement", "Add what Faclon installs"]) },
  "ill-2d-steps": { w: WIDE, h: 320, draw: stepsFigure("pressure-vessel", [{ rect: [60, 240, 320, 10] }, { rect: [55, 100, 330, 100] }, { rect: [120, 200, 36, 40] }, { rect: [284, 200, 36, 40] }], [2, 9, 11], ["Block out the parts", "Round the body", "Add supports and a cutaway", "Add what Faclon installs"]) },
  "ill-iso-grid": { draw: (b) => {
    const { pen } = b, c = Math.cos(Math.PI / 6), s = 104, x = 208, y = 168, at = (a, u, z) => `${(x + (a + u) * c).toFixed(1)},${(y + (a - u) / 2 - z).toFixed(1)}`, t = pen.T.illustration;
    const face = (tone, pts) => pen.out.push(`<path d="M${pts.map((p) => at(...p)).join("L")}Z" fill="${pen.hex(t[tone])}" stroke="${pen.hex(t.edge)}" stroke-width="1" stroke-linejoin="round"/>`);
    face("light", [[0, 0, s], [s, 0, s], [s, s, s], [0, s, s]]); face("base", [[0, 0, 0], [s, 0, 0], [s, 0, s], [0, 0, s]]); face("mid", [[s, 0, 0], [s, s, 0], [s, s, s], [s, 0, s]]);
    const [ex, ey] = [x + s * c, y + s / 2];
    b.line(ex - 120, ey, ex + 128, ey, pen.T.colors.faclon, ' stroke-dasharray="2 2"'); b.note("30°", ex + 72, ey - 14, "start", pen.T.colors.faclon); b.note("30°", ex - 72, ey - 14, "end", pen.T.colors.faclon);
    b.note("Top: light", x + 2 * s * c + 24, 48); b.note("Left: base", x - 24, y - 24, "end"); b.note("Right: mid", x + 2 * s * c + 24, y - 24);
  } },
  "ill-2d-tones": { draw: (b) => {
    const { pen } = b, t = pen.T.illustration, bar = (tone, y, h) => pen.out.push(`<rect x="120" y="${y}" width="240" height="${h}" fill="${pen.hex(t[tone])}"/>`);
    bar("base", 88, 144); bar("light", 100, 32); bar("mid", 204, 28); pen.out.push(`<rect x="120" y="88" width="240" height="144" fill="none" stroke="${pen.hex(t.edge)}" stroke-width="1"/>`);
    b.note("Light band near the top", 384, 116); b.note("Base tone", 384, 164); b.note("Mid band at the bottom", 384, 218);
  } },
  "ill-dark": { theme: "dark", draw: (b) => art(b, "conveyor-cameras", W / 2, H / 2, 0.56, CAMERAS) },
  "ill-light": { draw: (b) => art(b, "conveyor-cameras", W / 2, H / 2, 0.56, CAMERAS) },
  "ill-points": { w: WIDE, h: 416, draw: (b) => b.put([
    { kind: "none", children: [node("Heat exchanger", { id: "hx", illustration: "heat-exchanger", points: { 1: "Tube-side inlet", 2: "Shell-side inlet" } })] },
    { kind: "none", children: [node("Flow meter", { id: "m1", icon: "meter" }), node("Temperature sensor", { id: "m2", icon: "sensor" })] },
  ], WIDE / 2, 208, { connectors: [{ from: "hx.1", to: "m1" }, { from: "hx.2", to: "m2" }] }) },
  "ill-colour": { draw: (b) => art(b, "heat-exchanger", W / 2, H / 2, 0.9, { paint: { light: "brand-200", base: "brand-300", mid: "orange-400", shade: "red-500", edge: "grey-1300", deep: "brand-600" } }) },
  "ill-mixed": { draw: (b) => { art(b, "conveyor-cameras", 152, H / 2, 0.4, CAMERAS); art(b, "heat-exchanger", 416, H / 2, 0.52); } },

  // Clarity
  "clarity-legend": { draw: (b) => {
    const { pen } = b, { T } = pen; pen.rect(136, 32, 288, 104, T.fills[0], T.colors.neutral); b.note("Diagram", 280, 84, "middle");
    legendRow(b, 160, 160, "Faclon component", (x, y) => { pen.rect(x, y, 32, 16, T.node, T.colors.faclon, null, 4); pen.strip(x, y, 16, 16, T.colors.faclon, 4); });
    legendRow(b, 160, 188, "Customer system", (x, y) => pen.rect(x, y, 32, 16, T.node, T.colors.neutral, null, 4));
    legendRow(b, 160, 216, "Person", (x, y) => pen.shape("circle", x + 8, y, 16, 16, { fill: T.colors.actor }));
    legendRow(b, 160, 244, "Data flow", (x, y) => pen.connector([[x, y + 8], [x + 32, y + 8]], "data"));
    legendRow(b, 160, 272, "Healthy", (x, y) => pen.badge("healthy", x + 16, y + 8));
  } },
  "clarity-icons": { draw: (b) => {
    const { pen } = b, M = (e, x, y) => pen.mark({ ...e }, x, y, 48, 48, 24);
    M({ kind: "actor", icon: "user" }, 144, 136); M({ kind: "faclon", icon: "ml" }, 368, 64); M({ icon: "maintenance" }, 368, 208);
    pen.connector([[192, 152], [280, 152], [280, 88], [368, 88]], "data"); pen.connector([[192, 168], [280, 168], [280, 232], [368, 232]], "data");
  } },
  "clarity-zoom": { draw: (b) => {
    const { pen } = b, { T } = pen, bars = (y, n) => { for (let i = 0; i < n; i++) pen.rect(136, y + i * 14, i === n - 1 ? 176 : 240, 6, T.divider, null, null, 0); };
    bars(32, 3); pen.rect(136, 88, 288, 144, T.fills[0], T.colors.neutral); b.note("Diagram at 60%", 280, 160, "middle");
    pen.shape("square", 384, 192, 40, 40, { fill: T.colors.faclon }); pen.icon("maximize-2", 394, 202, 20, T.onBlock); bars(252, 3);
  } },
  "clarity-nesting": { draw: (b) => b.put(node("Level 1", { children: [node("Level 2", { children: [child("Level 3", { width: 160 })] })] }), W / 2, H / 2) },
  "clarity-redundant": { draw: (b) => {
    const { pen } = b; b.put(node("Edge gateway", { icon: "gateway", kind: "faclon", format: "small", shape: "square", badge: "circle" }), W / 2, 112);
    legendRow(b, 200, 200, "Edge gateway", (x, y) => pen.rect(x, y, 32, 16, pen.T.colors.faclon, null, null, 4)); legendRow(b, 200, 228, "Edge gateway", (x, y) => pen.badge("circle", x + 16, y + 8)); legendRow(b, 200, 256, "Edge gateway", (x, y) => pen.shape("square", x + 8, y, 16, 16, { fill: pen.T.node, line: pen.T.colors.neutral }));
  } },
  "clarity-mixed": { draw: (b) => b.put(parent([node("Customer server 1", { icon: "server" }), node("Customer server 2", { kind: "external", icon: "server" }), node("Customer server 3", { shape: "square" })]), W / 2, H / 2) },

  // Vocabulary
  "vocab-system": { h: 160, draw: (b) => b.grid(2, [node("System in focus", { icon: "platform", kind: "faclon", format: "small", shape: "pill", width: 144 }), node("System in focus", { kind: "faclon", icon: "platform", shape: "pill" })]) },
  "vocab-actor": { h: 160, draw: (b) => b.grid(2, [node("Plant engineer", { icon: "operator", kind: "actor" }), node("Outside system", { kind: "external", icon: "cloud" })]) },
  "vocab-node": { h: 160, draw: (b) => b.grid(2, [node("Logical node", { icon: "server" }), node("Named product", { icon: "server", shape: "square" })]) },
  "vocab-component": { h: 160, draw: (b) => b.grid(2, [node("Logical", { icon: "api", kind: "faclon", component: true }), node("Named product", { icon: "database", shape: "square", component: true })]) },
  "vocab-units": { h: 192, draw: (b) => {
    const u = b.pen.spec.deploymentUnits;
    b.put(node("Server", { icon: "server", width: 192, units: [{ type: "E", name: "Collector" }, { type: "D", name: "Local buffer" }] }), 112, 96);
    u.forEach((d, i) => { const x = 248 + (i > 3 ? 128 : 0), y = 48 + (i % 4) * 32; b.pen.text({ ...b.pen.S.label, weight: 600 }, b.pen.T.text, x, y + 4, d.id); b.note(d.label.replace("Technical", "Tech."), x + (i > 3 ? 24 : 16), y); });
  } },
  "vocab-location": { h: 192, draw: (b) => b.grid(2, [node("Logical location", { icon: "plant", children: [child("Element", { width: 176 })] }), node("Named location", { icon: "cloud", shape: "square", children: [child("Element", { width: 176 })] })]) },
  "vocab-zone": { h: 192, draw: (b) => b.put(node("OT network", { kind: "zone", icon: "security", children: [child("Element")] }), W / 2, 96) },
  "vocab-subsystem": { h: 192, draw: (b) => b.put(node("Subsystem", { kind: "subsystem", icon: "orchestration", children: [child("Element")] }), W / 2, 104) },
};

/** Three levels as the user drew them, or turned. */
function referenceFigure(b, layout) {
  const l = (id, title, o) => node(title, { id, width: layout === "row" ? 144 : 240, ...o });
  b.put([l("a", "Enterprise"), l("b", "Supervision", { kind: "faclon" }), l("c", "Control")], W / 2, H / 2, { layout, connectors: [{ from: "c", to: "b" }, { from: "b", to: "a" }] });
}

/** The same flow in a 16:9 slide, at the given size or fitted to the space. */
function fitFigure(b, scale) {
  const { pen } = b, { T } = pen, w = 480, h = 270, x = (W - w) / 2, y = (H - h) / 2;
  pen.rect(x, y, w, h, T.canvas, T.divider, null, 0);
  pen.rect(x + 16, y + 16, 144, 12, T.text, null, null, 2);
  const small = (id, title, o) => node(title, { id, width: 144, ...o });
  const plan = planArchitecture(pen, { layout: "row", children: [node("Plant", { id: "p", children: [small("a", "Machines"), small("b", "PLCs")] }), node("Edge", { id: "e", children: [small("g", "Gateway", { kind: "faclon" })] })], connectors: [{ from: "a", to: "g" }] });
  const { root } = plan, area = { x: x + 16, y: y + 40, w: w - 32, h: h - 56 }, k = scale ?? Math.min(area.w / root.w, area.h / root.h);
  pen.out.push(`<g transform="translate(${area.x + (area.w - root.w * k) / 2},${area.y + (area.h - root.h * k) / 2}) scale(${k})">`);
  drawArchitecture(pen, plan, 0, 0, root.w, root.h);
  pen.out.push("</g>");
  b.frame(area.x, area.y, area.w, area.h);
}

/** Two groups of different height in the same flow. stretched: the "don't" example, with both taller than their content. */
function flowFigure(b, { align = "center", full, stretched } = {}) {
  b.pen.S.align = align;
  const small = (id, title, o) => node(title, { id, width: 160, ...o }), group = (id, title, tall, children) => node(title, { id, ...(tall && { height: "full" }), children });
  const list = [small("a", "Machines"), small("b", "PLCs"), small("c", "SCADA")].slice(stretched ? 1 : 0);
  const plan = planArchitecture(b.pen, { layout: "row", children: [group("p", "Plant", stretched, list), group("e", "Edge", stretched || full, [small("g", "Edge gateway", { kind: "faclon" })])], connectors: [{ from: align === "top" ? "a" : "b", to: "g" }] });
  if (stretched) plan.root.h = 272;
  drawArchitecture(b.pen, plan, Math.round((W - plan.root.w) / 16) * 8, Math.round((H - plan.root.h) / 16) * 8, W, H);
}

function variations(b, tint) {
  b.put([node("Outlined node", { detail: "Customer system", icon: "server" }), node("Colour block node", { detail: "Faclon component", icon: "server", kind: "faclon" }), node("Dashed node", { detail: "Third-party service", icon: "cloud", kind: "external" })].map((e) => ({ kind: "none", children: [{ ...e, tint }] })), W / 2, H / 2, { layout: "column" });
}

/** One guide figure as SVG. brand: { logo } from logo.json. */
export function renderArchitectureFigure(spec, id, ctx, { logo, theme } = {}) {
  const f = id.startsWith("library:") ? { draw: libraryFigure(id.slice(8)) } : architectureFigures[id];
  if (!f) throw new Error(`No architecture figure "${id}"`);
  const pen = architecturePen(spec, ctx, { theme: f.theme ?? theme ?? "light" }), w = f.w ?? W, h = f.h ?? H;
  f.draw(board(pen, w, h), { logo });
  return pen.svg(w, h, id);
}
