// Architecture diagram renderer shared by the website and the MCP.
// Input is structure only (groups, nodes, connectors); layout, routing and the legend are automatic,
// so every diagram follows brand/architecture.json. Returns an SVG string in Faclon colours and type.
import { resolveTokens } from "./index.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const G = 8; // routing grid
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
const count = (e) => (e.instances > 1 ? `${e.title} (${e.instances})` : e.title);

/** Problems with diagram data (empty = fine). icons = names that can be drawn. */
export function validateArchitecture(spec, data, icons) {
  const errs = [], ids = new Map();
  const oneOf = (v, set, what) => { if (!(v in set)) errs.push(`${what} "${v}" is not one of: ${Object.keys(set).join(", ")}`); };
  if (!data?.title) errs.push("title is required: name the diagram type and its scope");
  const visit = (e, path) => {
    const at = e.id ?? path;
    if (!e.id) errs.push(`${path}: every element needs an id`);
    else if (ids.has(e.id)) errs.push(`duplicate id "${e.id}"`);
    ids.set(e.id, e);
    if (!e.title) errs.push(`${at}: every element needs a title (an icon never stands alone)`);
    if (isGroup(e)) {
      oneOf(e.kind ?? "location", spec.groups, `${at}: group kind`);
      if (!e.children.length) errs.push(`${at}: a group needs at least one child`);
      e.children.forEach((c, i) => visit(c, `${at}.children[${i}]`));
    } else {
      oneOf(e.kind ?? "existing", spec.nodes, `${at}: node kind`);
      if (e.status) oneOf(e.status, spec.badges, `${at}: status`);
    }
    if (e.icon && icons && !icons.has(e.icon)) errs.push(`${at}: no icon "${e.icon}". Use a name from the architecture icon set, or search_icons`);
  };
  if (!data?.children?.length) errs.push("children is required: at least one group or node");
  (data?.children ?? []).forEach((c, i) => visit(c, `children[${i}]`));
  for (const c of data?.connectors ?? []) {
    for (const end of ["from", "to"]) if (!ids.has(c[end])) errs.push(`connector ${c.from} → ${c.to}: no element "${c[end]}"`);
    oneOf(c.type ?? "data", spec.connectors, `connector ${c.from} → ${c.to}: type`);
    if (c.direction) oneOf(c.direction, { one: 1, both: 1, none: 1 }, `connector ${c.from} → ${c.to}: direction`);
    for (const side of ["fromSide", "toSide"]) if (c[side]) oneOf(c[side], { left: 1, right: 1, top: 1, bottom: 1 }, `connector ${c.from} → ${c.to}: ${side}`);
    const inside = (a, b) => ids.has(a) && isGroup(ids.get(a)) && (function has(g) { return g.children.some((x) => x.id === b || (isGroup(x) && has(x))); })(ids.get(a));
    if (c.from === c.to || inside(c.from, c.to) || inside(c.to, c.from)) errs.push(`connector ${c.from} → ${c.to}: cannot connect an element to itself or to its own group`);
  }
  return errs;
}

// ---------- layout ----------

/** Smallest size of every element; stores lines, sizes and gaps on a private copy. */
function measure(e, S, links) {
  if (!isGroup(e)) {
    const n = S.nodes[e.kind ?? "existing"], pad = S.pad;
    if (n.shape === "circle") {
      e.w = up(e.width ?? S.actorWidth, 16);
      e.tl = wrap(count(e), S.title, e.w);
      e.dl = wrap(e.detail, S.detail, e.w);
      e.h = up(S.node + pad / 2 + e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight, 16);
    } else {
      e.w = up(e.width ?? S.nodeWidth, 16);
      e.textX = e.icon ? (n.block ? S.node + pad : pad * 2 + S.icon) : pad;
      e.tl = wrap(count(e), S.title, e.w - e.textX - pad);
      e.dl = wrap(e.detail, S.detail, e.w - e.textX - pad);
      e.h = Math.max(S.node, up(e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight + pad, 16));
    }
    return e;
  }
  e.children.forEach((c) => measure(c, S, links));
  e.dir = e.layout ?? "column";
  const row = e.dir === "row", kids = e.children;
  // A gap crossed by a connector gets room for the line, its arrowhead and its label.
  const holds = (k, id) => k.id === id || (isGroup(k) && k.children.some((x) => holds(x, id)));
  const idx = (id) => kids.findIndex((k) => holds(k, id));
  e.gaps = kids.slice(1).map((_, i) => {
    let g = isGroup(kids[i]) && isGroup(kids[i + 1]) ? S.gapGroup : 0;
    for (const l of links) {
      const a = idx(l.from), b = idx(l.to);
      if (a < 0 || b < 0 || Math.min(a, b) > i || Math.max(a, b) <= i) continue;
      const wide = l.lines?.length ? Math.max(...l.lines.map((t) => width(t, S.label))) : 0;
      g = Math.max(g, S.gapLinked, row && Math.abs(a - b) === 1 ? wide + S.gapLabel : 0, !row && l.lines?.length ? l.lines.length * S.label.lineHeight + S.gapLabel : 0);
    }
    return up(g || S.gap, 16);
  });
  const sum = e.gaps.reduce((a, b) => a + b, 0);
  const main = kids.reduce((a, k) => a + (row ? k.w : k.h), 0) + sum;
  const cross = Math.max(...kids.map((k) => (row ? k.h : k.w)));
  if (e.root) { e.head = 0; e.p = 0; }
  else {
    e.p = S.groupPad;
    const inner = Math.max(row ? main : cross, up(Math.min(S.nodeWidth, width(e.title, S.title) + S.icon + e.p), 16));
    const tx = e.icon ? S.icon + S.pad / 2 : 0;
    e.tl = wrap(e.title, S.title, inner - tx);
    e.dl = wrap(e.detail, S.detail, inner - tx);
    e.head = Math.max(S.node, up(e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight + e.p, 16));
    e.minInner = inner;
  }
  e.w = up((e.root ? (row ? main : cross) : e.minInner) + e.p * 2, 16);
  e.h = up((row ? cross : main) + e.head + e.p, 16);
  e.main = main;
  return e;
}

/** Give every element its position. Children fill the cross axis; content is centred on the main axis. */
function place(e, x, y, w, h, depth, S) {
  Object.assign(e, { x, y, w, h, depth });
  if (!isGroup(e)) return;
  const row = e.dir === "row", ix = x + e.p, iy = y + e.head, iw = w - e.p * 2, ih = h - e.head - e.p;
  const free = Math.max(0, (row ? iw : ih) - e.main);
  const grow = e.children.filter(isGroup);
  const extra = grow.length ? Math.floor(free / grow.length / 16) * 16 : 0;
  let at = (row ? ix : iy) + (grow.length ? 0 : up(free / 2 - 7, 16));
  e.children.forEach((k, i) => {
    const more = isGroup(k) ? extra : 0;
    if (row) {
      const kh = isGroup(k) ? ih : k.h;
      place(k, at, iy + (isGroup(k) ? 0 : Math.round((ih - kh) / 32) * 16), k.w + more, kh, depth + 1, S);
      at += k.w + (e.gaps[i] ?? 0);
    } else {
      const circle = !isGroup(k) && S.nodes[k.kind ?? "existing"].shape === "circle";
      const kw = circle ? k.w : iw;
      place(k, ix + (circle ? Math.round((iw - kw) / 32) * 16 : 0), at, kw, k.h + more, depth + 1, S);
      at += k.h + (e.gaps[i] ?? 0);
    }
  });
}

// ---------- routing ----------

/** The box a connector attaches to: the circle for actors, the whole box otherwise. */
const anchor = (e, S) => (!isGroup(e) && S.nodes[e.kind ?? "existing"].shape === "circle" ? { x: e.x + (e.w - S.node) / 2, y: e.y, w: S.node, h: S.node, foot: e.y + e.h, pile: e.pile } : e);
/** Where a line meets one side of a box: under the caption of a person, outside the offset outlines of repeated nodes. */
const attach = (box, side, at) => (side === "left" ? [box.x, at] : side === "right" ? [box.x + box.w + (box.pile ?? 0), at] : side === "top" ? [at, box.y - (box.pile ?? 0)] : [at, box.foot ?? box.y + box.h]);

function sides(a, b) {
  const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  const horizontal = gy < 0 ? true : gx < 0 ? false : gx >= gy;
  if (horizontal) return b.x >= a.x ? ["right", "left"] : ["left", "right"];
  return b.y >= a.y ? ["bottom", "top"] : ["top", "bottom"];
}

/** Attach points: aim for a straight line, then spread connectors sharing a side. */
function ports(links, S) {
  const use = new Map();
  for (const l of links) {
    const auto = sides(l.A, l.B);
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
  return (l) => {
    const ds = OUT[l.sa], de = (OUT[l.sb] + 2) % 4;
    const cell = ([x, y]) => (y / G) * cols + x / G, start = cell(l.pa), goal = cell(l.pb);
    const gc = goal % cols, gr = (goal - gc) / cols;
    const cost = new Float64Array(N * 4).fill(Infinity), prev = new Int32Array(N * 4).fill(-1), heap = [];
    const push = (f, s) => { let i = heap.push([f, s]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    cost[start * 4 + ds] = 0; push(0, start * 4 + ds);
    let end = -1;
    while (heap.length) {
      const [, s] = pop(), d = s % 4, n = (s - d) / 4, c = n % cols, r = (n - c) / cols;
      if (n === goal && d === de) { end = s; break; }
      for (let nd = 0; nd < 4; nd++) {
        if ((nd + 2) % 4 === d || (n === start && nd !== ds)) continue;
        const nc = c + DIRS[nd][0], nr = r + DIRS[nd][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const m = nr * cols + nc, ax = nd % 2;
        if (blocked[m] && m !== goal) continue;
        const g = cost[s] + 1 + (nd !== d ? 6 : 0) + (near[m] ? 1 : 0) + (edge[ax][m] ? 3 : 0) + (used[ax][m] ? 30 : 0) + (used[1 - ax][m] ? 5 : 0);
        const t = m * 4 + nd;
        if (g < cost[t]) { cost[t] = g; prev[t] = s; push(g + Math.abs(nc - gc) + Math.abs(nr - gr), t); }
      }
    }
    if (end < 0) return null;
    const pts = [];
    for (let s = end; s >= 0; s = prev[s]) {
      const d = s % 4, n = (s - d) / 4;
      used[d % 2][n] = 1;
      pts.unshift([(n % cols) * G, Math.floor(n / cols) * G]);
    }
    return pts.filter((p, i) => !i || i === pts.length - 1 || !((pts[i - 1][0] === p[0] && p[0] === pts[i + 1][0]) || (pts[i - 1][1] === p[1] && p[1] === pts[i + 1][1])));
  };
}

const hits = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const segBox = (p, q) => ({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) });

/** Best place for each connector label: on its own line, clear of nodes, headings, borders, other lines and labels. */
function placeLabels(links, solid, borders, S) {
  const done = [];
  for (const l of links) {
    if (!l.lines?.length) continue;
    const w = up(Math.max(...l.lines.map((t) => width(t, S.label))) + G), h = l.lines.length * S.label.lineHeight;
    let best = null;
    l.pts.slice(1).forEach((q, i) => {
      const p = l.pts[i], len = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
      for (let k = 0; k <= len; k += G) {
        const cx = p[0] + ((q[0] - p[0]) * k) / (len || 1), cy = p[1] + ((q[1] - p[1]) * k) / (len || 1), b = { x: cx - w / 2, y: cy - h / 2, w, h };
        let bad = Math.abs(k - len / 2) / 40 - len / 400;
        if (p[1] === q[1] && len < w + 24) bad += 4;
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

/**
 * Render a diagram. data: { title, description?, theme?, size?, layout?, children, connectors? }.
 * icons: Lucide nodes by name (defaults to the set embedded in architecture.json).
 * bare: draw only the elements, without title and legend (for specimens in the guidelines, never for real use).
 */
export function renderArchitecture(spec, data, ctx, { icons, bare = false } = {}) {
  spec = resolveTokens(spec, ctx.foundations);
  const nodesOf = { ...(icons ?? {}), ...spec.icons };
  const alias = Object.fromEntries((spec.iconSet ?? []).map((i) => [i.id, i.icon]));
  const names = new Set([...Object.keys(nodesOf), ...Object.keys(alias)]);
  const errs = validateArchitecture(spec, data, names);
  const themeId = data?.theme ?? "light", sizeId = data?.size ?? "standard";
  if (!spec.themes[themeId]) errs.push(`theme must be one of: ${Object.keys(spec.themes).join(", ")}`);
  if (!spec.sizes[sizeId]) errs.push(`size must be one of: ${Object.keys(spec.sizes).join(", ")}`);
  if (errs.length) throw new Error(`Diagram not valid:\n- ${errs.join("\n- ")}`);

  const T = spec.themes[themeId], Z = spec.sizes[sizeId], hex = ctx.hex, L = spec.layout, st = spec.stroke;
  const font = Object.fromEntries(Object.entries(Z.type).map(([k, v]) => [k, ctx.font(v)]));
  const S = { ...L, ...Z, ...font, nodes: spec.nodes };
  const links = (data.connectors ?? []).map((c) => ({ type: "data", direction: "one", ...c, lines: c.label ? wrap(c.label, S.label, S.labelWidth) : [] }));
  const root = measure({ root: true, id: "", title: "", layout: data.layout ?? "row", children: structuredClone(data.children) }, S, links);

  // Legend entries come from what the diagram actually uses.
  const flat = [];
  (function walk(e) { for (const c of e.children) { flat.push(c); if (isGroup(c)) walk(c); } })(root);
  const usedKeys = (set, pick) => Object.keys(set).filter((k) => flat.some((e) => pick(e) === k));
  const legend = [
    ...usedKeys(spec.nodes, (e) => (isGroup(e) ? null : e.kind ?? "existing")).map((k) => ["node", spec.nodes[k]]),
    ...usedKeys(spec.groups, (e) => (isGroup(e) ? e.kind ?? "location" : null)).map((k) => ["group", spec.groups[k]]),
    ...Object.keys(spec.connectors).filter((k) => links.some((l) => l.type === k)).map((k) => ["line", spec.connectors[k]]),
    ...usedKeys(spec.badges, (e) => e.status).map((k) => ["badge", spec.badges[k]]),
  ];

  const M = bare ? L.pad : L.margin, W = up(Math.max(root.w + M * 2, bare ? 0 : L.minWidth));
  const titleLines = wrap(data.title, S.heading, W - M * 2), descLines = wrap(data.description, S.description, Math.min(W - M * 2, L.descriptionWidth));
  const top = bare ? M : up(M + titleLines.length * S.heading.lineHeight + (descLines.length ? L.descriptionGap + descLines.length * S.description.lineHeight : 0) + L.headerGap, 16);
  place(root, M, top, root.w, root.h, -1, S);
  const all = Object.fromEntries(flat.map((e) => [e.id, e])), groups = flat.filter(isGroup), leaves = flat.filter((e) => !isGroup(e));

  // Things a line must not cross: nodes (with captions) and group headings.
  const heading = (g) => ({ x: g.x + G, y: g.y + G, w: Math.min(g.w - G * 2, g.p + (g.icon ? S.icon + S.pad / 2 : 0) + Math.max(...[...g.tl.map((t) => width(t, S.title)), ...g.dl.map((t) => width(t, S.detail))])), h: g.head - G * 2 });
  // An actor is its circle plus the caption, so lines can reach the circle from the side.
  const parts = (e) => {
    const a = anchor(e, S);
    if (a === e) return [e];
    const cw = Math.max(...e.tl.map((t) => width(t, S.title)), ...e.dl.map((t) => width(t, S.detail)));
    return [a, { x: e.x + (e.w - cw) / 2, y: e.y + S.node, w: cw, h: S.pad / 2 + e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight }];
  };
  const solid = [...leaves.flatMap(parts), ...groups.map(heading)];
  // Repeated elements also take up the space of their offset outlines.
  for (const e of leaves) if (e.instances > 1) { const a = anchor(e, S); e.pile = G; solid.push({ x: a.x, y: a.y - G, w: a.w + G, h: a.h }); }
  for (const l of links) { l.A = anchor(all[l.from], S); l.B = anchor(all[l.to], S); }
  ports(links, S);
  const bodyBottom = root.y + root.h + L.headerGap;
  const route = router(W, up(bodyBottom), solid, groups);
  // The natural sides are boxed in: take the shortest free route between any other pair of sides.
  const detour = (l) => {
    const mid = (b, s) => attach(b, s, Math.round((s === "left" || s === "right" ? b.y + b.h / 2 : b.x + b.w / 2) / G) * G);
    const tries = Object.keys(OUT).flatMap((sa) => Object.keys(OUT).map((sb) => ({ sa, sb, pa: mid(l.A, sa), pb: mid(l.B, sb) })))
      .filter((t) => (!l.fromSide || t.sa === l.fromSide) && (!l.toSide || t.sb === l.toSide)).sort((a, b) => span(a) - span(b));
    for (const t of tries) { const pts = route({ ...l, ...t }); if (pts) { Object.assign(l, t); return pts; } }
    throw new Error(`connector ${l.from} → ${l.to}: no free route; remove fromSide / toSide or simplify the diagram`);
  };
  // Short, direct connectors first; longer ones route around them.
  const span = (l) => Math.abs(l.pa[0] - l.pb[0]) + Math.abs(l.pa[1] - l.pb[1]);
  for (const l of [...links].sort((a, b) => span(a) - span(b))) l.pts = route(l) ?? detour(l);
  for (const l of links) for (const [box, side, i] of [[l.A, l.sa, 0], [l.B, l.sb, l.pts.length - 1]]) {
    // Off-centre lines reach in to the edge of a person's circle.
    if (!box.foot || side === "bottom") continue;
    const v = side === "left" || side === "right", rad = box.w / 2, off = v ? l.pts[i][1] - box.y - rad : l.pts[i][0] - box.x - rad, cut = rad - Math.sqrt(Math.max(0, rad * rad - off * off));
    l.pts[i] = [l.pts[i][0] + (side === "left" ? cut : side === "right" ? -cut : 0), l.pts[i][1] + (side === "top" ? cut : 0)];
  }
  placeLabels(links, solid, groups, S);

  const out = [];
  const text = (f, fill, x, y, s, extra = "") => out.push(`<text x="${x}" y="${y}" font-family='${f.family}' font-size="${f.size}" font-weight="${f.weight}" fill="${hex(fill)}"${extra}>${esc(s)}</text>`);
  const lines = (list, f, fill, x, y, extra) => { list.forEach((s, i) => text(f, fill, x, y + i * f.lineHeight + f.lineHeight / 2 + f.size * 0.36, s, extra)); return y + list.length * f.lineHeight; };
  const icon = (name, x, y, size, color) => {
    const node = nodesOf[alias[name] ?? name];
    if (node) out.push(`<g transform="translate(${x},${y}) scale(${size / 24})" fill="none" stroke="${hex(color)}" stroke-width="${st.icon * (24 / size)}" stroke-linecap="round" stroke-linejoin="round">${node.map(([tag, a]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/>`).join("")}</g>`);
  };
  const dash = (d) => (d ? ` stroke-dasharray="${d}"` : "");
  const rect = (x, y, w, h, fill, line, style, r = L.radius) => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill ? hex(fill) : "none"}"${line ? ` stroke="${hex(line)}" stroke-width="${st.outline}"${dash(style)}` : ""}/>`);
  // Left strips that follow the rounded corners: a short tab (heading only) and a full-height bar.
  const tab = (x, y, w, h, fill, r = L.radius) => out.push(`<path d="M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z" fill="${hex(fill)}"/>`);
  const strip = (x, y, w, h, fill, r = L.radius) => out.push(`<path d="M${x + Math.max(w, r)},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + Math.max(w, r)}${w < r ? `Q${x + w},${y + h} ${x + w},${y + h - r}V${y + r}Q${x + w},${y} ${x + r},${y}` : ""}Z" fill="${hex(fill)}"/>`);
  const badge = (b, x, y) => { const r = L.badge / 2; out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${hex(T.badges[b.id])}" stroke="${hex(T.canvas)}" stroke-width="${st.badge}"/>`); icon(b.icon, x - r * 0.65, y - r * 0.65, r * 1.3, T.onBlock); };

  const fillAt = (x, y) => { let f = T.canvas; for (const g of groups) if (x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h) f = groupFill(g); return f; };
  const groupFill = (g) => T.fills[g.depth % T.fills.length];

  // Title
  if (!bare) {
    const y = lines(titleLines, S.heading, T.text, M, M);
    if (descLines.length) lines(descLines, S.description, T.muted, M, y + L.descriptionGap);
  }

  // Groups, outermost first
  for (const g of groups) {
    const k = spec.groups[g.kind ?? "location"], c = T.colors[k.color];
    rect(g.x, g.y, g.w, g.h, groupFill(g), c, k.dash);
    if (k.bar) (k.bar === "full" ? strip : tab)(g.x, g.y, L.bar, k.bar === "full" ? g.h : S.node, c);
    const tx = g.x + g.p + (g.icon ? S.icon + S.pad / 2 : 0), th = g.tl.length * S.title.lineHeight + g.dl.length * S.detail.lineHeight, ty = g.y + (g.head - th) / 2;
    if (g.icon) icon(g.icon, g.x + g.p, ty + (S.title.lineHeight - S.icon) / 2, S.icon, T.text);
    lines(g.dl, S.detail, T.muted, tx, lines(g.tl, S.title, T.text, tx, ty));
  }

  // Connectors, drawn before nodes and labels
  const head = (p, q, c) => {
    const dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]), a = L.arrow, b = a * 0.5;
    out.push(`<path d="M${q[0]},${q[1]}L${q[0] - dx * a - dy * b},${q[1] - dy * a - dx * b}L${q[0] - dx * a + dy * b},${q[1] - dy * a + dx * b}Z" fill="${hex(c)}"/>`);
  };
  const path = (pts) => pts.map((p, i) => {
    if (!i) return `M${p}`;
    if (i === pts.length - 1) return `L${p}`;
    const a = pts[i - 1], b = pts[i + 1], r = Math.min(L.radius, (Math.abs(p[0] - a[0]) + Math.abs(p[1] - a[1])) / 2, (Math.abs(p[0] - b[0]) + Math.abs(p[1] - b[1])) / 2);
    const to = (q) => [p[0] + Math.sign(q[0] - p[0]) * r, p[1] + Math.sign(q[1] - p[1]) * r];
    return `L${to(a)}Q${p} ${to(b)}`;
  }).join("");
  const connector = (pts, type, direction) => {
    const k = spec.connectors[type], c = T.colors[k.color], shrink = (p, q) => [q[0] - Math.sign(q[0] - p[0]) * (L.arrow - 1), q[1] - Math.sign(q[1] - p[1]) * (L.arrow - 1)];
    const line = pts.map((p) => [...p]), n = pts.length;
    if (direction !== "none") line[n - 1] = shrink(pts[n - 2], pts[n - 1]);
    if (direction === "both") line[0] = shrink(pts[1], pts[0]);
    out.push(`<path d="${path(line)}" fill="none" stroke="${hex(c)}" stroke-width="${st.connector}"${dash(k.dash)}/>`);
    if (direction !== "none") head(pts[n - 2], pts[n - 1], c);
    if (direction === "both") head(pts[1], pts[0], c);
  };
  links.forEach((l) => connector(l.pts, l.type, l.direction));
  for (const l of links) if (l.box) {
    rect(l.box.x, l.box.y, l.box.w, l.box.h, fillAt(l.box.cx, l.box.cy), null, null, 0);
    lines(l.lines, S.label, T.text, l.box.cx, l.box.y, ' text-anchor="middle"');
  }

  // Nodes
  const shape = (k, x, y, w, h, name, size) => {
    const c = T.colors[k.color];
    if (k.shape === "circle") {
      out.push(`<circle cx="${x + h / 2}" cy="${y + h / 2}" r="${h / 2}" fill="${hex(c)}"/>`);
      if (name) icon(name, x + (h - size) / 2, y + (h - size) / 2, size, T.onBlock);
      return;
    }
    rect(x, y, w, h, T.node, c, k.dash);
    if (k.block && name) { strip(x, y, Math.min(S.node, h), h, c); }
    else if (k.bar) strip(x, y, L.bar, h, c, Math.min(L.radius, h / 2));
  };
  for (const e of leaves) {
    const k = spec.nodes[e.kind ?? "existing"], c = T.colors[k.color];
    if (e.instances > 1) for (const o of [8, 4]) {
      if (k.shape === "circle") { const r = S.node / 2, cx = e.x + e.w / 2 + o, cy = e.y + r - o; out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${hex(fillAt(cx, cy))}" stroke="${hex(c)}" stroke-width="${st.outline}"/>`); }
      else rect(e.x + o, e.y - o, e.w, e.h, T.node, c, k.dash);
    }
    if (k.shape === "circle") {
      shape(k, e.x + (e.w - S.node) / 2, e.y, S.node, S.node, e.icon, S.icon);
      const cx = e.x + e.w / 2;
      lines(e.dl, S.detail, T.muted, cx, lines(e.tl, S.title, T.text, cx, e.y + S.node + S.pad / 2, ' text-anchor="middle"'), ' text-anchor="middle"');
    } else {
      shape(k, e.x, e.y, e.w, e.h, e.icon, S.icon);
      const th = e.tl.length * S.title.lineHeight + e.dl.length * S.detail.lineHeight, many = e.tl.length + e.dl.length > 2;
      const ty = e.y + (many ? S.pad / 2 : (e.h - th) / 2);
      if (e.icon) icon(e.icon, e.x + (k.block ? (S.node - S.icon) / 2 : S.pad), e.y + (many ? (S.node - S.icon) / 2 : (e.h - S.icon) / 2), S.icon, k.block ? T.onBlock : T.text);
      lines(e.dl, S.detail, T.muted, e.x + e.textX, lines(e.tl, S.title, T.text, e.x + e.textX, ty));
    }
    if (e.status) { const a = anchor(e, S), cut = k.shape === "circle" ? S.node * 0.146 : 0; badge({ id: e.status, ...spec.badges[e.status] }, a.x + a.w - cut, a.y + cut); }
  }

  const svg = (H) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(data.title)}"><rect width="${W}" height="${H}" fill="${hex(T.canvas)}"/>${out.join("")}</svg>`;
  if (bare) return svg(root.y + root.h + M);

  // Legend
  let lx = M, ly = up(bodyBottom);
  const sw = L.legendSwatch, sh = 16, rowH = Math.max(S.legend.lineHeight, sh) + L.legendRowGap;
  out.push(`<line x1="${M}" y1="${ly}" x2="${W - M}" y2="${ly}" stroke="${hex(T.divider)}" stroke-width="${st.outline}"/>`);
  ly += L.legendTop;
  for (const [type, k] of legend) {
    const w = (type === "badge" ? L.badge : type === "node" && k.shape === "circle" ? sh : sw) + L.legendGap + width(k.label, S.legend);
    if (lx > M && lx + w > W - M) { lx = M; ly += rowH; }
    const mid = ly + S.legend.lineHeight / 2;
    let used = sw;
    if (type === "line") connector([[lx, mid], [lx + sw, mid]], Object.keys(spec.connectors).find((x) => spec.connectors[x] === k), "one");
    else if (type === "badge") { used = L.badge; badge({ id: Object.keys(spec.badges).find((x) => spec.badges[x] === k), ...k }, lx + L.badge / 2, mid); }
    else if (type === "group") { rect(lx, mid - sh / 2, sw, sh, T.fills[0], T.colors[k.color], k.dash, L.legendRadius); if (k.bar) (k.bar === "full" ? strip : tab)(lx, mid - sh / 2, L.bar, k.bar === "full" ? sh : sh / 2, T.colors[k.color], L.legendRadius); }
    else if (k.shape === "circle") { used = sh; shape(k, lx, mid - sh / 2, sh, sh); }
    else { rect(lx, mid - sh / 2, sw, sh, T.node, T.colors[k.color], k.dash, L.legendRadius); if (k.block) strip(lx, mid - sh / 2, sh, sh, T.colors[k.color], L.legendRadius); else if (k.bar) strip(lx, mid - sh / 2, L.bar, sh, T.colors[k.color], L.legendRadius); }
    text(S.legend, T.muted, lx + used + L.legendGap, mid + S.legend.size * 0.36, k.label);
    lx += used + L.legendGap + width(k.label, S.legend) + L.legendItemGap;
  }
  return svg(up(ly + S.legend.lineHeight + M));
}

/** Architecture section without the raw icon geometry (what the MCP returns). */
export function architectureGuidelines({ icons, ...spec }) {
  return spec;
}

