// Turns a description of equipment (boxes, cylinders, plates and lines) into an illustration for an architecture diagram.
// The angles, light, tones, outline and size follow the guide in brand/architecture.json → illustrationDrawing.

const C = Math.cos(Math.PI / 6);
const num = (v) => typeof v === "number" && Number.isFinite(v);
const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(num);
const r1 = (v) => Math.round(v * 10) / 10;
const KINDS = { isometric: ["box", "cylinder", "circle", "polygon", "line"], "2d": ["rect", "circle", "polygon", "line"] };
const N = 32; // segments of a circle

/** Outline around a set of points. */
function hull(points) {
  const P = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 1e-9) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(P), ...half([...P].reverse())];
}

/** The part of an outline between two positions on an axis (0 = x, 1 = y). */
function band(points, axis, from, to) {
  const cut = (pts, at, keep) => pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length], a = keep * (p[axis] - at) >= 0, b = keep * (q[axis] - at) >= 0, t = (at - p[axis]) / (q[axis] - p[axis]);
    return [...(a ? [p] : []), ...(a !== b ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]] : [])];
  });
  return cut(cut(points, from, 1), to, -1);
}

/** Circle in the plane of one face, as 3D points. */
const ring = ([x, y, z], r, axis) => Array.from({ length: N }, (_, i) => { const a = (i * 2 * Math.PI) / N, c = r * Math.cos(a), s = r * Math.sin(a); return axis === "x" ? [x, y + c, z + s] : axis === "y" ? [x + c, y, z + s] : [x + c, y + s, z]; });

/** Pieces of one isometric shape: { pts (3D), fill, edge, open } */
function solid(s, tones) {
  const { top, left, right } = tones;
  if (s.box) {
    const [x, y, z] = s.box, [w, d, h] = s.size, X = x + w, Y = y + d, Z = z + h;
    return [{ pts: [[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], fill: top }, { pts: [[x, y, z], [X, y, z], [X, y, Z], [x, y, Z]], fill: left }, { pts: [[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]], fill: right }];
  }
  const { cylinder: [x, y, z], r, length, axis = "z" } = s;
  const near = axis === "x" ? [x + length, y, z] : axis === "z" ? [x, y, z + length] : [x, y, z], far = axis === "y" ? [x, y + length, z] : [x, y, z];
  const a = ring(near, r, axis), b = ring(far, r, axis), side = [];
  // Each strip of the curved wall takes the tone of the face it points to.
  for (let i = 0; i < N; i++) {
    const t = ((i + 0.5) * 2 * Math.PI) / N, c = Math.cos(t), v = Math.sin(t), n = axis === "x" ? [0, c, v] : axis === "y" ? [c, 0, v] : [c, v, 0];
    if (n[0] - n[1] + n[2] <= 0) continue;
    const j = (i + 1) % N, best = Math.max(n[0], -n[1], n[2]);
    side.push({ pts: [a[i], a[j], b[j], b[i]], fill: best === n[2] ? top : best === n[0] ? right : left, edge: "same" });
  }
  return [...side, { pts: [...a, ...b], hull: true, fill: "none" }, { pts: a, fill: axis === "z" ? top : axis === "x" ? right : left }];
}

/** Draw far parts first. A part is behind another when it ends where the other begins, seen from the front right and above. */
function byDepth(items) {
  const lim = (it) => [0, 1, 2].map((k) => it.pieces.flatMap((p) => p.pts.map((q) => q[k]))).map((v) => [Math.min(...v), Math.max(...v)]);
  const B = items.map(lim), behind = (a, b) => a[0][1] <= b[0][0] + 1e-6 || a[1][0] >= b[1][1] - 1e-6 || a[2][1] <= b[2][0] + 1e-6;
  const left = items.map((_, i) => i), out = [];
  while (left.length) {
    const k = left.findIndex((i) => left.every((j) => j === i || !(behind(B[j], B[i]) && !behind(B[i], B[j]))));
    out.push(items[left.splice(Math.max(k, 0), 1)[0]]);
  }
  return out;
}

/** Problems with an illustration description (empty = fine). D = illustrationDrawing from architecture.json. */
export function validateIllustration(d, D) {
  const at = `illustration ${d?.id ?? "(no id)"}`, errs = [], bad = (m) => errs.push(`${at}: ${m}`);
  if (!/^[a-z0-9-]+$/.test(d?.id ?? "")) bad("needs an id in lower case, such as ball-mill");
  if (!KINDS[d?.view]) { bad("view is isometric or 2d"); return errs; }
  if (d.width !== undefined && !(num(d.width) && d.width >= D.size.minWidth && d.width <= D.size.maxWidth)) bad(`width is ${D.size.minWidth} to ${D.size.maxWidth} px`);
  if (!Array.isArray(d.shapes) || !d.shapes.length) { bad("shapes is required"); return errs; }
  if (d.shapes.length > D.size.maxShapes) bad(`has ${d.shapes.length} shapes; keep to ${D.size.maxShapes} and leave out small details`);
  const dim = d.view === "2d" ? 2 : 3;
  d.shapes.forEach((s, i) => {
    const kind = KINDS[d.view].filter((k) => s?.[k] !== undefined), no = (m) => bad(`shapes[${i}]: ${m}`);
    if (kind.length !== 1) return no(`needs one of ${KINDS[d.view].join(", ")}`);
    const [k] = kind, extra = Object.keys(s).filter((x) => !["part", ...D.shapes[d.view][k].takes].includes(x) && x !== k);
    if (extra.length) no(`${k} does not take ${extra.join(", ")}. Colours come from ${["box", "cylinder"].includes(k) || k === "rect" ? "finish" : "tone"}, never from a colour value`);
    if (k === "box" && (!nums(s.box, 3) || !nums(s.size, 3) || s.size.some((v) => v <= 0))) no("box is { box: [x, y, z], size: [width, depth, height] }");
    if (k === "cylinder" && (!nums(s.cylinder, 3) || !(s.r > 0) || !(s.length > 0) || !num(s.r) || !num(s.length) || !["x", "y", "z", undefined].includes(s.axis))) no("cylinder is { cylinder: [x, y, z], r, length, axis: x | y | z }");
    if (k === "rect" && (!nums(s.rect, 4) || s.rect[2] <= 0 || s.rect[3] <= 0)) no("rect is { rect: [x, y, width, height] }");
    if (k === "rect" && s.round && !["horizontal", "vertical"].includes(s.round)) no("round is horizontal or vertical");
    if (k === "rect" && s.dome && !["left", "right", "top", "bottom", "both"].includes(s.dome)) no("dome is left, right, top, bottom or both");
    if (k === "circle" && (!nums(s.circle, dim) || !num(s.r) || s.r <= 0)) no(`circle is { circle: [${dim === 3 ? "x, y, z" : "x, y"}], r }`);
    if (k === "circle" && s.face && !["top", "left", "right"].includes(s.face)) no("face is top, left or right");
    if ((k === "polygon" || k === "line") && !(Array.isArray(s[k]) && s[k].length >= (k === "line" ? 2 : 3) && s[k].every((p) => nums(p, dim)))) no(`${k} is a list of [${dim === 3 ? "x, y, z" : "x, y"}] points`);
    if (s.arrow && !["end", "both"].includes(s.arrow)) no("arrow is end or both");
    if (s.finish && !D.finishes[s.finish]) no(`finish "${s.finish}" is not one of: ${Object.keys(D.finishes).join(", ")}`);
    if (s.tone && !D.tones.includes(s.tone)) no(`tone "${s.tone}" is not one of: ${D.tones.join(", ")}`);
    if (s.part && typeof s.part !== "string") no("part is a name");
    if (s.part && ((s.finish && !D.finishes[s.finish]?.part) || (s.tone && !D.partTones.includes(s.tone)))) no(`a part Faclon can install uses finish ${Object.keys(D.finishes).filter((f) => D.finishes[f].part).join(" or ")}, or tone ${D.partTones.join(", ")}`);
  });
  const ids = new Set();
  (d.points ?? []).forEach((p) => {
    if (!/^[a-z0-9]{1,2}$/i.test(p?.id ?? "")) bad("a point id is a letter or number, such as a or 1");
    if (ids.has(p?.id)) bad(`two points are called "${p.id}"`);
    ids.add(p?.id);
    if (!nums(p?.at, dim)) bad(`point "${p?.id}" needs at: [${dim === 3 ? "x, y, z" : "x, y"}]`);
    if (p?.marker && !["left", "right"].includes(p.marker)) bad(`point "${p.id}": marker is left or right`);
  });
  return errs;
}

/**
 * Illustration geometry (width, height, points, shapes with tones) from a description.
 * only(shape, index) draws some of the shapes at the scale of the whole drawing; used by the step figures.
 */
export function drawIllustration(d, D, { only } = {}) {
  const errs = validateIllustration(d, D);
  if (errs.length) throw new Error(`Illustration not valid:\n- ${errs.join("\n- ")}`);
  const iso = d.view === "isometric", to2 = iso ? ([x, y, z]) => [(x + y) * C, (x - y) / 2 - z] : (p) => p;
  const items = d.shapes.map((s, i) => {
    const f = D.finishes[s.finish ?? "body"], one = (pts, tone, o) => [{ pts, fill: s.tone ?? tone, ...o }], base = { s, i };
    if (s.box || s.cylinder) return { ...base, pieces: solid(s, f) };
    if (s.circle) return { ...base, pieces: iso ? one(ring(s.circle, s.r, { top: "z", left: "y", right: "x" }[s.face ?? "top"]), f[s.face ?? "top"]) : one(Array.from({ length: N }, (_, k) => [s.circle[0] + s.r * Math.cos((k * 2 * Math.PI) / N), s.circle[1] + s.r * Math.sin((k * 2 * Math.PI) / N)]), "base") };
    if (s.polygon) return { ...base, pieces: one(s.polygon, "base") };
    if (s.line) return { ...base, pieces: one(s.line, "line", { open: true }) };
    // 2D plate or vessel: straight, with domed ends, and with two bands when it is round.
    const [x, y, w, h] = s.rect, dome = s.dome, side = dome === "both" ? (s.round === "vertical" ? ["top", "bottom"] : ["left", "right"]) : [dome];
    const arc = (cx, cy, rx, ry, from) => Array.from({ length: 17 }, (_, k) => { const a = from + (k * Math.PI) / 16; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
    const q = Math.PI / 2, pts = [
      ...(side.includes("top") ? arc(x + w / 2, y, w / 2, w * 0.25, Math.PI) : [[x, y], [x + w, y]]), ...(side.includes("right") ? arc(x + w, y + h / 2, h * 0.25, h / 2, -q) : []),
      ...(side.includes("bottom") ? arc(x + w / 2, y + h, w / 2, w * 0.25, 0) : [[x + w, y + h], [x, y + h]]), ...(side.includes("left") ? arc(x, y + h / 2, h * 0.25, h / 2, q) : []),
    ];
    if (!s.round) return { ...base, pieces: one(pts, f.left) };
    const axis = s.round === "vertical" ? 0 : 1, a0 = axis ? y : x, l = axis ? h : w;
    return { ...base, pieces: [{ pts, fill: f.left, edge: null }, { pts: band(pts, axis, a0 + l * 0.1, a0 + l * 0.32), fill: f.top, edge: null }, { pts: band(pts, axis, a0 + l * 0.8, a0 + l), fill: f.right, edge: null }, { pts, fill: "none" }] };
  });
  // Scale to the width asked for, and never past the height an illustration may have.
  const flat = items.flatMap((it) => it.pieces.flatMap((p) => p.pts.map(to2))), pts = (d.points ?? []).map((p) => ({ ...p, p: to2(p.at) })), all = [...flat, ...pts.map((p) => p.p)];
  const min = [0, 1].map((k) => Math.min(...all.map((p) => p[k]))), max = [0, 1].map((k) => Math.max(...all.map((p) => p[k])));
  const L = D.size, pad = pts.length ? L.markerRoom : 8, k = Math.min(((d.width ?? L.width) - pad * 2) / Math.max(max[0] - min[0], 1e-6), ((d.width ? L.maxHeight : L.height) - pad * 2) / Math.max(max[1] - min[1], 1e-6));
  const width = Math.ceil(((max[0] - min[0]) * k + pad * 2) / 16) * 16, height = Math.ceil(((max[1] - min[1]) * k + pad * 2) / 8) * 8;
  // The first point lands exactly on the 8 px grid, where its connector starts.
  const x0 = pad - min[0] * k, snap = pts[0] ? Math.round((x0 + pts[0].p[0] * k) / 8) * 8 - (x0 + pts[0].p[0] * k) : 0, o = [x0 + snap, pad - min[1] * k];
  const put = (p) => { const [x, y] = to2(p); return [o[0] + x * k, o[1] + y * k]; }, path = (list, open) => `M${list.map(([x, y]) => `${r1(x)},${r1(y)}`).join("L")}${open ? "" : "Z"}`;
  const shapes = [];
  for (const { s, i, pieces } of iso ? byDepth(items) : items) {
    if (only && !only(s, i)) continue;
    const own = { ...(s.part && { part: s.part }), ...(s.opacity ?? (s.tone === "beam" ? L.beamOpacity : 0) ? { opacity: s.opacity ?? L.beamOpacity } : {}) };
    for (const p of pieces) {
      const xy = p.pts.map(put);
      if (!p.open) { shapes.push({ ...own, fill: p.fill, d: path(p.hull ? hull(xy) : xy), ...(p.edge === null || p.fill === "beam" ? {} : { stroke: p.edge === "same" ? p.fill : "edge" }) }); continue; }
      shapes.push({ ...own, fill: "none", d: path(xy, true), stroke: p.fill, width: 1.5 });
      const head = (from, tip) => { const l = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1, u = [(tip[0] - from[0]) / l, (tip[1] - from[1]) / l]; shapes.push({ ...own, fill: p.fill, d: path([[tip[0] + u[0] * 2, tip[1] + u[1] * 2], [tip[0] - u[0] * 7 - u[1] * 4, tip[1] - u[1] * 7 + u[0] * 4], [tip[0] - u[0] * 7 + u[1] * 4, tip[1] - u[1] * 7 - u[0] * 4]]) }); };
      if (s.arrow) head(xy.at(-2), xy.at(-1));
      if (s.arrow === "both") head(xy[1], xy[0]);
    }
  }
  const points = pts.map((p) => { const [x, y] = put(p.at), gx = Math.round(x / 8) * 8; return { id: p.id, x: gx, y: Math.round(y), marker: { x: gx + (p.marker === "right" ? 24 : -24), y: Math.round(y) } }; });
  return { id: d.id, label: d.label ?? d.id, view: d.view, use: d.use ?? "", width, height, points, shapes };
}
