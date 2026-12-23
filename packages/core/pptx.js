/**
 * Architecture diagrams as an editable PowerPoint file: real shapes with their text inside, connectors attached to the boxes,
 * a normal slide title and the logo on the slide layout. Reads the slide SVG drawn with `annotate`, so the picture and the
 * PowerPoint slide always match. No filesystem and no DOM: the caller may pass `raster` to turn logos with gradients into pictures.
 */
import { resolveColor } from "./index.js";
import { renderArchitectureSlide } from "./layouts.js";

/** One slide pixel (1920 wide) in EMU, on PowerPoint's 13.333 × 7.5 inch widescreen page. */
const PX = 6350, PT = 0.5, SLIDE = [1920 * PX, 1080 * PX];
const emu = (v) => Math.round(v * PX);
const esc = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s) => s.replace(/&(lt|gt|quot|apos|#39|amp);/g, (_, e) => ({ lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", amp: "&" })[e]);

// ---- Reading the SVG ----

/** The small part of XML that our own renderers write. */
function parse(svg) {
  const root = { tag: "root", a: {}, kids: [] }, stack = [root];
  for (const [, close, tag, attrs, self, text] of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+=(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    if (text !== undefined) { stack.at(-1).kids.push({ text: unesc(text) }); continue; }
    if (close) { stack.pop(); continue; }
    const el = { tag, kids: [], a: Object.fromEntries([...attrs.matchAll(/([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g)].map(([, k, d, q]) => [k, unesc(d ?? q)])) };
    stack.at(-1).kids.push(el);
    if (!self) stack.push(el);
  }
  return root;
}

/** Position and scale only: [sx, sy, dx, dy]. */
const then = ([a, b, c, d], [e, f, g, h]) => [a * e, b * f, a * g + c, b * h + d];
function matrix(el) {
  let m = [1, 1, 0, 0];
  for (const [, fn, args] of (el.a.transform ?? "").matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [p, q] = args.split(/[\s,]+/).map(Number);
    if (fn === "translate") m = then(m, [1, 1, p, q ?? 0]);
    else if (fn === "scale") m = then(m, [p, q ?? p, 0, 0]);
    else throw new Error(`PowerPoint export: transform ${fn} is not supported`);
  }
  if (el.tag === "svg" && el.a.viewBox) { const [x, y, w] = el.a.viewBox.split(/\s+/).map(Number), k = Number(el.a.width) / w; m = then(m, [k, k, Number(el.a.x ?? 0) - x * k, Number(el.a.y ?? 0) - y * k]); }
  return m;
}
const at = (m, [x, y]) => [m[0] * x + m[2], m[1] * y + m[3]];

/** An SVG arc as cubic curves (SVG specification, appendix B.2.4). */
function arc(x1, y1, rx, ry, rot, large, sweep, x2, y2) {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return [["L", [x2, y2]]];
  if (x1 === x2 && y1 === y2) return [];
  const f = (rot * Math.PI) / 180, cos = Math.cos(f), sin = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x = cos * dx + sin * dy, y = cos * dy - sin * dx;
  const grow = Math.sqrt(Math.max(1, (x / rx) ** 2 + (y / ry) ** 2));
  rx *= grow; ry *= grow;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * y) ** 2 + (ry * x) ** 2) - 1)), cx = (k * rx * y) / ry, cy = (-k * ry * x) / rx;
  const a1 = Math.atan2((y - cy) / ry, (x - cx) / rx), a2 = Math.atan2((-y - cy) / ry, (-x - cx) / rx);
  let d = a2 - a1;
  if (sweep && d < 0) d += Math.PI * 2; else if (!sweep && d > 0) d -= Math.PI * 2;
  const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-9)), s = d / n, t = (4 / 3) * Math.tan(s / 4), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const p = (u, v) => [cos * (rx * u + cx) - sin * (ry * v + cy) + mx, sin * (rx * u + cx) + cos * (ry * v + cy) + my];
  return Array.from({ length: n }, (_, i) => {
    const a = a1 + i * s, b = a + s;
    return ["C", p(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)), p(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)), p(Math.cos(b), Math.sin(b))];
  });
}

/** Path data as absolute M, L, C and Z. */
function pathOf(d) {
  const out = [], size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  let x = 0, y = 0, sx = 0, sy = 0, last = "", lx = 0, ly = 0;
  for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*(?:e[-+]?\d+[^a-zA-Z]*)*)/g)) {
    let C = letter.toUpperCase();
    const rel = letter !== C, v = [], n = size[C];
    // The two flags of an arc may be written without a separator.
    for (let s = rest; ;) { const m = s.match(C === "A" && [3, 4].includes(v.length % 7) ? /^[\s,]*([01])/ : /^[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/); if (!m) break; v.push(Number(m[1])); s = s.slice(m[0].length); }
    if (C === "Z") { out.push(["Z"]); [x, y] = [sx, sy]; last = C; continue; }
    for (let i = 0; i + n <= v.length; i += n) {
      const a = v.slice(i, i + n), P = (k) => [a[k] + (rel ? x : 0), a[k + 1] + (rel ? y : 0)];
      let end;
      if (C === "M" || C === "L") { end = P(0); out.push([C, end]); if (C === "M") { [sx, sy] = end; C = "L"; } }
      else if (C === "H") out.push(["L", (end = [a[0] + (rel ? x : 0), y])]);
      else if (C === "V") out.push(["L", (end = [x, a[0] + (rel ? y : 0)])]);
      else if (C === "A") { end = P(5); out.push(...arc(x, y, a[0], a[1], a[2], a[3], a[4], ...end)); }
      else if (C === "C" || C === "S") {
        const c1 = C === "C" ? P(0) : "CS".includes(last || "-") ? [2 * x - lx, 2 * y - ly] : [x, y], c2 = P(C === "C" ? 2 : 0);
        end = P(C === "C" ? 4 : 2); out.push(["C", c1, c2, end]); [lx, ly] = c2;
      } else {
        const q = C === "Q" ? P(0) : "QT".includes(last || "-") ? [2 * x - lx, 2 * y - ly] : [x, y], mid = (p) => [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])];
        end = P(C === "Q" ? 2 : 0); out.push(["C", mid([x, y]), mid(end), end]); [lx, ly] = q;
      }
      [x, y] = end; last = C;
    }
  }
  return out;
}

/** The outline of any vector element as path data. */
function outline({ tag, a }) {
  const n = (k) => Number(a[k] ?? 0);
  if (tag === "path") return pathOf(a.d);
  if (tag === "line") return pathOf(`M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`);
  if (tag === "polyline" || tag === "polygon") return pathOf(`M${a.points}${tag === "polygon" ? "Z" : ""}`);
  if (tag === "circle" || tag === "ellipse") { const rx = n(tag === "circle" ? "r" : "rx"), ry = n(tag === "circle" ? "r" : "ry"); return pathOf(`M${n("cx") - rx} ${n("cy")}A${rx} ${ry} 0 1 1 ${n("cx") + rx} ${n("cy")}A${rx} ${ry} 0 1 1 ${n("cx") - rx} ${n("cy")}Z`); }
  if (tag === "rect") {
    const [x, y, w, h] = ["x", "y", "width", "height"].map(n), r = Math.min(Number(a.rx ?? a.ry ?? 0), w / 2, h / 2);
    return pathOf(r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`);
  }
}

// ---- Writing DrawingML ----

const hex6 = (c) => { const h = { white: "FFFFFF", black: "000000", currentColor: "000000" }[c] ?? c.replace("#", ""); return (h.length === 3 ? [...h].map((x) => x + x).join("") : h).toUpperCase(); };
const solid = (c, alpha = 1) => `<a:solidFill><a:srgbClr val="${hex6(c)}">${alpha < 1 ? `<a:alpha val="${Math.round(alpha * 1e5)}"/>` : ""}</a:srgbClr></a:solidFill>`;
const painted = (c) => c && c !== "none";
/** Paint of an element with what it inherits. */
const paintOf = (a, p = {}) => ({ fill: a.fill ?? p.fill, stroke: a.stroke ?? p.stroke, width: Number(a["stroke-width"] ?? p.width ?? 1), dash: a["stroke-dasharray"] ?? p.dash, cap: a["stroke-linecap"] ?? p.cap, join: a["stroke-linejoin"] ?? p.join, alpha: (p.alpha ?? 1) * Number(a.opacity ?? 1), fillAlpha: Number(a["fill-opacity"] ?? p.fillAlpha ?? 1) });
const fillXml = (p) => (painted(p.fill ?? "#000000") ? solid(p.fill ?? "#000000", p.alpha * p.fillAlpha) : "<a:noFill/>");
/** Dashes keep their rhythm, in PowerPoint's own named patterns so they stay easy to change. */
const dashXml = (d) => { if (!d) return ""; const [on, off] = d.split(/[\s,]+/).map(Number); return `<a:prstDash val="${on < off ? "sysDot" : on >= off * 2 ? "dash" : "sysDash"}"/>`; };
const lineXml = (p, k, { ends = "", kind = "", width } = {}) => (painted(p.stroke) ? `<a:ln w="${Math.max(1, emu(width ?? p.width * k))}"${p.cap === "round" ? ' cap="rnd"' : ""}${kind}>${solid(p.stroke, p.alpha)}${dashXml(p.dash)}${p.join === "round" ? "<a:round/>" : '<a:miter lim="800000"/>'}${ends}</a:ln>` : "<a:ln><a:noFill/></a:ln>");
const xfrm = (b, attrs = "", tag = "a:xfrm", extra = "") => `<${tag}${attrs}><a:off x="${emu(b.x)}" y="${emu(b.y)}"/><a:ext cx="${Math.max(0, emu(b.w))}" cy="${Math.max(0, emu(b.h))}"/>${extra}</${tag}>`;
const preset = (name, av = "") => `<a:prstGeom prst="${name}"><a:avLst>${av}</a:avLst></a:prstGeom>`;

/** One freeform from path commands in slide pixels. */
function freeform(cmds) {
  const pts = cmds.flatMap((c) => c.slice(1)), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), b = { x: Math.min(...xs), y: Math.min(...ys) };
  b.w = Math.max(...xs) - b.x; b.h = Math.max(...ys) - b.y;
  const p = ([x, y]) => `<a:pt x="${emu(x - b.x)}" y="${emu(y - b.y)}"/>`;
  const body = cmds.map(([c, ...q]) => ({ M: () => `<a:moveTo>${p(q[0])}</a:moveTo>`, L: () => `<a:lnTo>${p(q[0])}</a:lnTo>`, C: () => `<a:cubicBezTo>${q.map(p).join("")}</a:cubicBezTo>`, Z: () => "<a:close/>" })[c]()).join("");
  return { box: b, geom: `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${Math.max(1, emu(b.w))}" h="${Math.max(1, emu(b.h))}">${body}</a:path></a:pathLst></a:custGeom>` };
}

const SIDES = [["top", 0.5, 0, "3cd4"], ["left", 0, 0.5, "cd2"], ["bottom", 0.5, 1, "cd4"], ["right", 1, 0.5, "0"]];
/**
 * Outline of a box with a connection point for every line that reaches it. Lines in the middle of a side use the standard shape;
 * for others the shape gets its own points, so each line keeps its place when the box moves.
 */
function boxGeometry(el, box, radius, ports) {
  const poly = el.tag === "path", round = el.tag === "circle", sites = SIDES.map(([, x, y, ang]) => [x, y, ang]);
  const index = ports.map(({ side, x, y }) => {
    const i = SIDES.findIndex((s) => s[0] === side), found = sites.findIndex((s) => s[2] === SIDES[i][3] && Math.abs((s[0] - x) * box.w) < 1 && Math.abs((s[1] - y) * box.h) < 1);
    return found >= 0 ? found : sites.push([x, y, SIDES[i][3]]) - 1;
  });
  if (sites.length === 4 && !poly) return { index: round ? index.map((i) => i * 2) : index, geom: round ? preset("ellipse") : radius ? preset("roundRect", `<a:gd name="adj" fmla="val ${Math.round((radius / Math.min(box.w, box.h)) * 1e5)}"/>`) : preset("rect") };
  const f = (v) => Math.round(v * 1e5), gd = [], pt = (x, y, tag = "a:pt") => `<${tag} x="${x}" y="${y}"/>`;
  sites.forEach(([x, y], i) => gd.push(["sx" + i, `*/ w ${f(x)} 100000`], ["sy" + i, `*/ h ${f(y)} 100000`]));
  let path;
  if (poly) {
    const points = outline(el).filter((c) => c[1]).map((c) => c[1]), xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    points.forEach(([x, y], i) => gd.push(["px" + i, `*/ w ${f((x - x0) / w)} 100000`], ["py" + i, `*/ h ${f((y - y0) / h)} 100000`]));
    path = points.map((_, i) => (i ? `<a:lnTo>${pt("px" + i, "py" + i)}</a:lnTo>` : `<a:moveTo>${pt("px0", "py0")}</a:moveTo>`)).join("");
  } else if (round) path = `<a:moveTo>${pt("l", "vc")}</a:moveTo><a:arcTo wR="wd2" hR="hd2" stAng="cd2" swAng="21600000"/>`;
  else if (!radius) path = `<a:moveTo>${pt("l", "t")}</a:moveTo><a:lnTo>${pt("r", "t")}</a:lnTo><a:lnTo>${pt("r", "b")}</a:lnTo><a:lnTo>${pt("l", "b")}</a:lnTo>`;
  else {
    gd.push(["rr", `*/ ss ${f(radius / Math.min(box.w, box.h))} 100000`], ["x2", "+- r 0 rr"], ["y2", "+- b 0 rr"]);
    const turn = (st) => `<a:arcTo wR="rr" hR="rr" stAng="${st}" swAng="cd4"/>`;
    path = `<a:moveTo>${pt("l", "rr")}</a:moveTo>${turn("cd2")}<a:lnTo>${pt("x2", "t")}</a:lnTo>${turn("3cd4")}<a:lnTo>${pt("r", "y2")}</a:lnTo>${turn("0")}<a:lnTo>${pt("rr", "b")}</a:lnTo>${turn("cd4")}`;
  }
  return { index, geom: `<a:custGeom><a:avLst/><a:gdLst>${gd.map(([n, v]) => `<a:gd name="${n}" fmla="${v}"/>`).join("")}</a:gdLst><a:ahLst/><a:cxnLst>${sites.map(([, , ang], i) => `<a:cxn ang="${ang}">${pt("sx" + i, "sy" + i, "a:pos")}</a:cxn>`).join("")}</a:cxnLst><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path>${path}<a:close/></a:path></a:pathLst></a:custGeom>` };
}

/** Height of a line of Inter at single spacing, in em; its middle sits 0.36 em above the baseline, as in the SVG. */
const NATURAL = 1.21;
const runXml = ({ text, size, weight, color, family }) => `<a:r><a:rPr lang="en-US" sz="${Math.max(100, Math.round(size * PT * 100))}" b="${weight >= 600 ? 1 : 0}" dirty="0">${solid(color)}<a:latin typeface="${esc(family)}"/><a:cs typeface="${esc(family)}"/></a:rPr><a:t>${esc(text)}</a:t></a:r>`;
/** Paragraphs of a text block. joined: wrapped lines become one paragraph that PowerPoint wraps again while typing. */
const paragraphs = (block, joined) => block.paras.map((p, i) => {
  const algn = { middle: "ctr", end: "r" }[block.anchor] ?? "l", prev = block.paras[i - 1], pt = (v) => Math.max(0, Math.round(v * PT * 100));
  const before = prev ? (prev.lh + p.lh - NATURAL * (prev.size + p.size)) / 2 : 0, body = joined ? runXml({ ...p, text: p.lines.join(" ") }) : p.lines.map((text) => runXml({ ...p, text })).join("<a:br/>");
  return `<a:p><a:pPr algn="${algn}">${p.lines.length > 1 ? `<a:lnSpc><a:spcPct val="${Math.round((p.lh / (NATURAL * p.size)) * 1e5)}"/></a:lnSpc>` : ""}<a:spcBef><a:spcPts val="${pt(before)}"/></a:spcBef><a:buNone/></a:pPr>${body}</a:p>`;
}).join("");
const bodyXml = (inner, { wrap = "none", l = 0, t = 0, r = 0, b = 0, anchor = "ctr" } = {}) => `<p:txBody><a:bodyPr wrap="${wrap}" lIns="${emu(l)}" tIns="${emu(t)}" rIns="${emu(r)}" bIns="${emu(b)}" rtlCol="0" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${inner}</p:txBody>`;
const NO_TEXT = '<p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="en-US" dirty="0"/></a:p></p:txBody>';

/** Text elements in a row gathered into blocks: a title with its wrapped lines and the detail below it. */
function textBlocks(els) {
  const blocks = [];
  for (const { el, m } of els) {
    const a = el.a, k = m[1], size = Number(a["font-size"]) * k, lh = Number(a["data-lh"] ?? a["font-size"] * 1.5) * k, [x, y] = at(m, [Number(a.x), Number(a.y)]), mid = y - size * 0.36;
    const line = { size, lh, weight: Number(a["font-weight"] ?? 400), color: a.fill, family: a["font-family"].split(",")[0].replace(/"/g, "").trim(), text: el.kids.map((c) => c.text ?? c.kids[0]?.text ?? "").join("") };
    const last = blocks.at(-1), near = last && last.x === x && last.anchor === (a["text-anchor"] ?? "start") && Math.abs(last.bottom - (mid - lh / 2)) < 1;
    if (near && a["data-more"]) { last.paras.at(-1).lines.push(line.text); last.bottom += lh; }
    else if (near && last.paras.at(-1).size !== size) { last.paras.push({ ...line, lines: [line.text] }); last.bottom += lh; }
    else blocks.push({ x, anchor: a["text-anchor"] ?? "start", top: mid - lh / 2, bottom: mid + lh / 2, paras: [{ ...line, lines: [line.text] }] });
  }
  for (const b of blocks) b.w = Math.max(...b.paras.flatMap((p) => p.lines.map((t) => (t.length * 0.66 + 1) * p.size)));
  return blocks;
}

/** One slide: all shapes in drawing order. */
class Slide {
  constructor(raster) { this.id = 1; this.raster = raster; this.media = []; this.main = {}; this.ports = {}; }
  next() { return ++this.id; }
  props(tag, id, name, extra = "", inner = "") { return `<p:nv${tag}Pr><p:cNvPr id="${id}" name="${esc(name)}"${extra}/><p:cNv${tag}Pr${inner}/><p:nvPr/></p:nv${tag}Pr>`; }
  shape(name, box, geom, style, text = NO_TEXT, { id = this.next(), textBox } = {}) { return { box, xml: `<p:sp>${this.props("Sp", id, name, "", textBox ? ' txBox="1"' : "")}<p:spPr>${xfrm(box)}${geom}${style}</p:spPr>${text}</p:sp>` }; }
  textBox(block) {
    const x = block.x - (block.anchor === "middle" ? block.w / 2 : block.anchor === "end" ? block.w : 0);
    return this.shape(block.paras[0].lines.join(" "), { x, y: block.top, w: block.w, h: block.bottom - block.top }, preset("rect"), "<a:noFill/>", bodyXml(paragraphs(block)), { textBox: true });
  }
  group(name, items) {
    items = items.filter(Boolean);
    if (items.length < 2) return items[0];
    const id = this.next(), x = Math.min(...items.map((i) => i.box.x)), y = Math.min(...items.map((i) => i.box.y)), box = { x, y, w: Math.max(...items.map((i) => i.box.x + i.box.w)) - x, h: Math.max(...items.map((i) => i.box.y + i.box.h)) - y };
    return { box, xml: `<p:grpSp>${this.props("GrpSp", id, name)}<p:grpSpPr>${xfrm(box, "", "a:xfrm", `<a:chOff x="${emu(x)}" y="${emu(y)}"/><a:chExt cx="${emu(box.w)}" cy="${emu(box.h)}"/>`)}</p:grpSpPr>${items.map((i) => i.xml).join("")}</p:grpSp>` };
  }

  /** Icons, logos and drawings: neighbouring parts with the same paint become one shape. */
  vector(name, el, m, paint) {
    const parts = [];
    const walk = (e, m, p) => {
      m = then(m, matrix(e)); p = paintOf(e.a, p);
      if (e.tag === "defs" || p.alpha === 0) return;
      const path = outline(e);
      if (!path) return e.kids.forEach((k) => k.tag && walk(k, m, p));
      const cmds = path.map(([c, ...q]) => [c, ...q.map((v) => at(m, v))]), style = `${fillXml(p)}${lineXml(p, m[0])}`, last = parts.at(-1);
      if (last?.style === style && !painted(p.fill ?? "#000000")) last.cmds.push(...cmds); else parts.push({ style, cmds });
    };
    walk(el, m, paint);
    return this.group(name, parts.map((p) => { const { box, geom } = freeform(p.cmds); return this.shape(name, box, geom, p.style); }));
  }
  async logo(name, el, m) {
    const g = el.kids[0], source = write(g);
    if (g.tag === "image") {
      if (!this.raster) return undefined;
      const [x, y] = at(m, [Number(g.a.x), Number(g.a.y)]), s = Number(g.a.width) * m[0];
      return this.picture(name, { x, y, w: s, h: s }, `<image href="${g.a.href}" width="42" height="42"/>`);
    }
    if (!source.includes("url(#") || !this.raster) return this.vector(name, el, m);
    const k = then(m, matrix(g)), box = { x: k[2], y: k[3], w: 42 * k[0], h: 42 * k[1] };
    return this.picture(name, box, g.kids.map(write).join(""));
  }
  async picture(name, box, art) {
    const id = this.next(), png = await this.raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="512" height="512" viewBox="0 0 42 42">${art}</svg>`);
    this.media.push(png);
    return { box, xml: `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${esc(name)}" descr="${esc(name)} logo"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdM${this.media.length}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(box)}${preset("rect")}</p:spPr></p:pic>` };
  }

  /** A line attached to the boxes at both ends, as PowerPoint's own straight, elbow or curved connector. */
  connector(el, m) {
    const d = JSON.parse(el.a["data-line"]), strokes = el.kids.filter((k) => k.tag === "path"), out = [], own = { arrow: "triangle", reply: "arrow", circle: "oval", diamond: "diamond" };
    let pts = d.pts.map((p) => at(m, p));
    if (d.routing === "bezier") {
      const [a, b] = pts, h = (s) => s === "left" || s === "right", mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      pts = h(d.sa) ? (h(d.sb) ? [a, [mx, a[1]], [mx, b[1]], b] : [a, [b[0], a[1]], b]) : h(d.sb) ? [a, [a[0], b[1]], b] : [a, [a[0], my], [b[0], my], b];
    }
    // Only corners count as points. A step smaller than half a pixel is not a corner.
    const flat = (p, q) => Math.abs(p - q) < 0.5;
    pts = pts.filter((p, i) => !i || i === pts.length - 1 || !((flat(p[0], pts[i - 1][0]) && flat(p[0], pts[i + 1][0])) || (flat(p[1], pts[i - 1][1]) && flat(p[1], pts[i + 1][1]))));
    const [a, b] = [pts[0], pts.at(-1)], n = pts.length - 1, box = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }, name = d.title || (d.from ? `${d.from} to ${d.to}` : "Connector");
    const glue = ["from", "to"].map((k) => { const p = this.glue?.get(d)?.[k] ?? el.glue?.[k]; return p && this.main[p.id] ? `<a:${k === "from" ? "st" : "end"}Cxn id="${this.main[p.id]}" idx="${p.idx}"/>` : ""; }).join("");
    const ends = ["start", "end"].map((k) => (own[d[k]] ? `<a:${k === "start" ? "head" : "tail"}End type="${own[d[k]]}" w="med" len="med"/>` : "")).join("");
    let place, geom;
    if (n === 1) { place = xfrm(box, `${b[0] < a[0] ? ' flipH="1"' : ""}${b[1] < a[1] ? ' flipV="1"' : ""}`); geom = preset("straightConnector1"); }
    else if (n <= 5) {
      // PowerPoint describes an elbow from a horizontal start; one that starts vertically is the same shape turned by 90°.
      const turned = flat(pts[0][0], pts[1][0]), dx = b[0] - a[0], dy = b[1] - a[1], [u, v] = turned ? [dy, -dx] : [dx, dy], w = Math.max(1, Math.abs(u)), h = Math.max(1, Math.abs(v)), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      const su = u < 0 ? -1 : 1, sv = v < 0 ? -1 : 1, local = pts.map(([x, y]) => (turned ? [(y - a[1]) * su, (a[0] - x) * sv] : [(x - a[0]) * su, (y - a[1]) * sv]));
      const adj = Array.from({ length: n - 2 }, (_, i) => Math.round((i % 2 ? local[i + 1][1] / h : local[i + 1][0] / w) * 1e5));
      place = xfrm({ x: cx - w / 2, y: cy - h / 2, w, h }, `${turned ? ' rot="5400000"' : ""}${u < 0 ? ' flipH="1"' : ""}${v < 0 ? ' flipV="1"' : ""}`);
      geom = preset(`${d.routing === "bezier" ? "curved" : "bent"}Connector${n}`, adj.map((v, i) => `<a:gd name="adj${n === 3 ? "1" : i + 1}" fmla="val ${v}"/>`).join(""));
    }
    const line = (p, options, joined) => {
      const style = lineXml(p, m[0], options);
      if (!place) { const f = freeform(pts.map((q, i) => [i ? "L" : "M", q])); return this.shape(name, f.box, f.geom, `<a:noFill/>${style}`); }
      return { box, xml: `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${this.next()}" name="${esc(name)}"/><p:cNvCxnSpPr>${joined}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr>${place}${geom}${style}</p:spPr></p:cxnSp>` };
    };
    // A redundant link is one double line; a tunnel is a wide band behind the line.
    const paints = strokes.map((s) => paintOf(s.a)), double = strokes.length > 1 && paints[0].width === paints[1].width * 3;
    if (double) out.push(line(paints[0], { ends, kind: ' cmpd="dbl"' }, glue));
    else paints.forEach((p, i) => out.push(line(p, { ends: i === paints.length - 1 ? ends : "" }, glue)));
    // Endings PowerPoint does not have (bar, one, many, open circle and diamond) are small shapes on top.
    for (const e of el.kids.filter((k) => k.a?.["data-ending"] && !own[k.a["data-ending"]])) out.push(this.vector(`Ending: ${e.a["data-ending"]}`, e, m));
    return out;
  }

  /** A box or zone: one shape that holds its text, with icon, logo and badge grouped on top. */
  async element(el, m, info) {
    const items = [], texts = [], [x, y] = at(m, [info.box.x, info.box.y]), box = { x, y, w: info.box.w * m[0], h: info.box.h * m[1] }, id = this.main[info.id] ?? this.next();
    let main;
    const same = (b) => ["x", "y", "w", "h"].every((k) => Math.abs(b[k] - box[k]) < 0.6);
    for (const k of el.kids) {
      if (k.tag === "text") { texts.push({ el: k, m }); continue; }
      if (k.a?.["data-logo"]) { items.push(await this.logo(k.a["data-logo"], k, m)); continue; }
      if (k.tag === "g") { items.push(k.a["data-badge"] ? await this.many("Badge", k, m) : this.vector(info.art ? `${info.title} drawing` : "Icon", k, m)); continue; }
      const f = freeform(outline(k).map(([c, ...q]) => [c, ...q.map((v) => at(m, v))])), p = paintOf(k.a), style = `${fillXml(p)}${lineXml(p, m[0])}`, radius = Number(k.a.rx ?? 0) * m[0];
      if (!main && !info.art && k.tag !== "line" && same(f.box)) { main = { el: k, radius, style, at: items.length }; items.push(null); }
      else items.push(this.shape(info.title, f.box, k.tag === "path" || k.tag === "line" ? f.geom : boxGeometry(k, f.box, Math.min(radius, f.box.w / 2, f.box.h / 2), []).geom, style));
    }
    // Drawings and product logos have no outline: a transparent box holds the lines.
    if (!main && this.main[info.id]) { main = { el: { tag: "rect" }, radius: 0, style: "<a:noFill/><a:ln><a:noFill/></a:ln>", at: 0 }; items.unshift(null); }
    const blocks = textBlocks(texts);
    let text;
    if (main && !info.art) {
      const b = blocks[0], inside = b && b.top >= box.y - 1 && b.bottom <= box.y + box.h + 1 && b.x >= box.x && b.x < box.x + box.w && b.anchor !== "end";
      if (inside) {
        const centred = Math.abs((b.top + b.bottom) / 2 - box.y - box.h / 2) < 1 && blocks.length === 1;
        text = bodyXml(paragraphs(b, true), { wrap: "square", l: b.anchor === "start" ? b.x - box.x : 0, t: centred ? 0 : b.top - box.y, anchor: centred ? "ctr" : "t" });
        blocks.shift();
      }
    }
    if (main) items[main.at] = this.shape(info.title ?? info.id, box, boxGeometry(main.el, box, Math.min(main.radius, box.w / 2, box.h / 2), this.ports[info.id] ?? []).geom, main.style, text, { id });
    return this.group(info.title ?? info.id, [...items, ...blocks.map((b) => this.textBox(b))]);
  }

  /** Anything else, part by part. */
  async many(name, el, m) {
    const items = [];
    let texts = [];
    const flush = () => { items.push(...textBlocks(texts).map((b) => this.textBox(b))); texts = []; };
    for (const k of el.kids) {
      if (k.tag === "text") { texts.push({ el: k, m }); continue; }
      flush();
      if (k.a?.["data-logo"]) items.push(await this.logo(k.a["data-logo"], k, m)); else if (k.tag) items.push(this.vector(name, k, m));
    }
    flush();
    return this.group(name, items);
  }

  /** First pass: which element each line touches, and where. Shapes need their ids and connection points before anything is written. */
  survey(el, m) {
    const boxes = {}, lines = [];
    const walk = (e, m) => {
      if (!e.tag) return;
      m = then(m, matrix(e));
      const info = e.a["data-node"] ?? e.a["data-group"];
      if (info) { const d = JSON.parse(info), [x, y] = at(m, [d.box.x, d.box.y]); boxes[d.id] = { x, y, w: d.box.w * m[0], h: d.box.h * m[1], tag: e.kids.find((k) => k.tag !== "g" && k.tag !== "text")?.tag }; }
      else if (e.a["data-line"]) lines.push([e, m]);
      else e.kids.forEach((k) => walk(k, m));
    };
    walk(el, m);
    for (const [e, m] of lines) {
      const d = JSON.parse(e.a["data-line"]);
      e.glue = {};
      for (const [k, side, p] of [["from", d.sa, d.pts[0]], ["to", d.sb, d.pts.at(-1)]]) {
        const id = d[k], b = boxes[id];
        if (!b || !side) continue;
        const [x, y] = at(m, p), list = (this.ports[id] ??= []);
        this.main[id] ??= this.next();
        list.push({ side, x: (x - b.x) / b.w, y: (y - b.y) / b.h, set: (idx) => { e.glue[k] = { id, idx }; } });
      }
    }
    // The same calculation as when the shape is written, so both agree on the numbers.
    for (const [id, list] of Object.entries(this.ports)) boxGeometry({ tag: boxes[id].tag === "circle" ? "circle" : "rect" }, boxes[id], 1, list).index.forEach((idx, i) => list[i].set(idx));
  }

  async walk(el, m, out) {
    for (const k of el.kids) {
      if (!k.tag) continue;
      const a = k.a, km = then(m, matrix(k));
      if (a["data-title"]) this.title = { box: JSON.parse(a["data-title"]), lines: k.kids };
      else if (a["data-lockup"]) this.lockup = k;
      else if (a["data-node"] || a["data-group"]) out.push(await this.element(k, km, JSON.parse(a["data-node"] ?? a["data-group"])));
      else if (a["data-line"]) out.push(...this.connector(k, km));
      else if (a["data-label"]) { const [rect, ...t] = k.kids, f = freeform(outline(rect).map(([c, ...q]) => [c, ...q.map((v) => at(km, v))])), [b] = textBlocks(t.map((e) => ({ el: e, m: km }))); out.push(this.shape(`Label: ${a["data-label"]}`, f.box, preset("rect"), fillXml(paintOf(rect.a)), bodyXml(paragraphs(b)), { textBox: true })); }
      else if (a["data-legend"]) out.push(await this.legend(k, km));
      else if (k.tag === "g" || k.tag === "svg") await this.walk(k, km, out);
      else if (k.tag === "rect" && a.width === "1920") this.background = a.fill;
      else out.push(this.vector("Line", k, m));
    }
  }
  /** The legend: one group, with plain shapes for the samples. */
  async legend(el, m) {
    const flat = { kids: el.kids.flatMap((k) => (k.a?.["data-ending"] ? k.kids : [k])) };
    return this.many("Legend", flat, m);
  }
}
/** An element back as SVG, for a logo that becomes a picture. */
const write = (e) => (e.tag ? `<${e.tag}${Object.entries(e.a).map(([k, v]) => ` ${k}="${esc(v)}"`).join("")}>${e.kids.map(write).join("")}</${e.tag}>` : esc(e.text));

// ---- The file ----

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", OOX = "application/vnd.openxmlformats-officedocument";
const rels = (list) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith("http") ? type : `${REL}/${type}`}" Target="${target}"/>`).join("")}</Relationships>`;
const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const background = (c) => `<p:bg><p:bgPr>${solid(c)}<a:effectLst/></p:bgPr></p:bg>`;

function themeXml({ color, typo }) {
  const c = (ref) => `<a:srgbClr val="${hex6(resolveColor(color, ref).hex)}"/>`, face = (id) => typo.families[id].name, font = (id) => `<a:latin typeface="${esc(face(id))}"/><a:ea typeface=""/><a:cs typeface=""/>`;
  const slots = { dk1: "text-grey-normal", lt1: "bg-white", dk2: "grey-700", lt2: "grey-100", accent1: "brand", accent2: "accent", accent3: "green", accent4: "orange", accent5: "red", accent6: "grey-500", hlink: "brand", folHlink: "grey-700" };
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', ln = (w) => `<a:ln w="${w}">${fill}</a:ln>`, fx = "<a:effectStyle><a:effectLst/></a:effectStyle>";
  return `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Faclon Labs"><a:themeElements><a:clrScheme name="Faclon Labs">${Object.entries(slots).map(([k, ref]) => `<a:${k}>${c(ref)}</a:${k}>`).join("")}</a:clrScheme><a:fontScheme name="Faclon Labs"><a:majorFont>${font("orbiter")}</a:majorFont><a:minorFont>${font("inter")}</a:minorFont></a:fontScheme><a:fmtScheme name="Faclon Labs"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${ln(6350)}${ln(12700)}${ln(19050)}</a:lnStyleLst><a:effectStyleLst>${fx.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

/** Title as the slide's real title, so it shows in the outline and follows the layout. */
function titleParts({ box, lines }) {
  const a = lines[0].a, family = a["font-family"].split(",")[0].replace(/"/g, "").trim(), style = { size: Number(a["font-size"]), weight: Number(a["font-weight"]), family }, spacing = `<a:lnSpc><a:spcPct val="${Math.round((box.lh / (NATURAL * style.size)) * 1e5)}"/></a:lnSpc>`;
  const runs = lines.map((l) => l.kids.map((k) => runXml({ ...style, color: k.a?.fill ?? a.fill, text: k.text ?? k.kids[0].text })).join("")).join("<a:br/>");
  const props = (def) => `<a:lvl1pPr algn="l">${spacing}<a:spcBef><a:spcPts val="0"/></a:spcBef><a:buNone/><a:defRPr sz="${Math.round(style.size * PT * 100)}" b="1">${solid(a.fill)}${def}</a:defRPr></a:lvl1pPr>`;
  const sp = (text, spPr, list) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${spPr}</p:spPr><p:txBody><a:bodyPr${spPr ? ' wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"' : ""}>${spPr ? "<a:normAutofit/>" : ""}</a:bodyPr><a:lstStyle>${list}</a:lstStyle><a:p>${text}</a:p></p:txBody></p:sp>`;
  return { slide: sp(runs, "", ""), layout: sp('<a:r><a:rPr lang="en-US"/><a:t>Slide title</a:t></a:r>', `${xfrm(box)}${preset("rect")}`, props(`<a:latin typeface="${esc(family)}"/>`)) };
}

/**
 * Diagrams as an editable PowerPoint file, one slide each. Diagram data as for renderArchitectureSlide.
 * raster: async (svg) => PNG bytes, for logos whose gradients PowerPoint shapes cannot show; without it they are drawn plainly.
 */
export async function architecturePptx(layouts, diagrams, brand, { icons, raster } = {}) {
  const files = {}, themes = [], slides = [], title = diagrams[0].title.replace(/[{}]/g, "").replace(/\\n|\n/g, " ");
  for (const diagram of diagrams) {
    const svg = parse(renderArchitectureSlide(layouts, diagram, brand, { icons, annotate: true })).kids[0], s = new Slide(raster), out = [], unit = [1, 1, 0, 0];
    s.id = 2;
    s.survey(svg, unit);
    await s.walk(svg, unit, out);
    const heading = titleParts(s.title), id = diagram.theme ?? "light", n = slides.length + 1;
    let layout = themes.findIndex((t) => t.id === id);
    if (layout < 0) {
      const logo = new Slide();
      logo.id = 2;
      layout = themes.push({ id, background: s.background, xml: `${XML}<p:sldLayout ${NS} type="titleOnly" preserve="1"><p:cSld name="Diagram, ${id}">${background(s.background)}<p:spTree>${TREE}${heading.layout}${logo.vector("Faclon Labs logo", s.lockup, unit).xml}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` }) - 1;
    }
    files[`ppt/slides/slide${n}.xml`] = `${XML}<p:sld ${NS}><p:cSld><p:spTree>${TREE}${heading.slide}${out.filter(Boolean).map((i) => i.xml).join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    files[`ppt/slides/_rels/slide${n}.xml.rels`] = rels([["rId1", "slideLayout", `../slideLayouts/slideLayout${layout + 1}.xml`], ...s.media.map((png, i) => { files[`ppt/media/logo${n}-${i + 1}.png`] = png; return [`rIdM${i + 1}`, "image", `../media/logo${n}-${i + 1}.png`]; })]);
    slides.push(n);
  }
  themes.forEach((t, i) => { files[`ppt/slideLayouts/slideLayout${i + 1}.xml`] = t.xml; files[`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`] = rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]); });
  const level = (n) => `<a:lvl${n}pPr><a:defRPr sz="1400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl${n}pPr>`;
  files["ppt/slideMasters/slideMaster1.xml"] = `${XML}<p:sldMaster ${NS}><p:cSld>${background(themes[0].background)}<p:spTree>${TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${themes.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join("")}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="2400" b="1"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${level(1)}</p:bodyStyle><p:otherStyle>${level(1)}</p:otherStyle></p:txStyles></p:sldMaster>`;
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = rels([...themes.map((_, i) => [`rId${i + 1}`, "slideLayout", `../slideLayouts/slideLayout${i + 1}.xml`]), [`rId${themes.length + 1}`, "theme", "../theme/theme1.xml"]]);
  files["ppt/theme/theme1.xml"] = themeXml(brand);
  files["ppt/presentation.xml"] = `${XML}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((n) => `<p:sldId id="${255 + n}" r:id="rId${n + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${SLIDE[0]}" cy="${SLIDE[1]}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  files["ppt/_rels/presentation.xml.rels"] = rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ...slides.map((n) => [`rId${n + 2}`, "slide", `slides/slide${n}.xml`])]);
  files["docProps/core.xml"] = `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title><dc:creator>Faclon Labs</dc:creator></cp:coreProperties>`;
  files["docProps/app.xml"] = `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office PowerPoint</Application></Properties>`;
  files["_rels/.rels"] = rels([["rId1", "officeDocument", "ppt/presentation.xml"], ["rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"], ["rId3", "extended-properties", "docProps/app.xml"]]);
  const type = (f) => (/slides\//.test(f) ? "slide" : /slideLayouts\//.test(f) ? "slideLayout" : /slideMasters\//.test(f) ? "slideMaster" : "presentation.main");
  const over = Object.keys(files).filter((f) => /^ppt\/.*\.xml$/.test(f)).map((f) => [f, f.includes("theme/") ? `${OOX}.theme+xml` : `${OOX}.presentationml.${type(f)}+xml`]);
  over.push(["docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"], ["docProps/app.xml", `${OOX}.extended-properties+xml`]);
  return zip({ "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${over.map(([f, t]) => `<Override PartName="/${f}" ContentType="${t}"/>`).join("")}</Types>`, ...files });
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/** A plain ZIP without compression: the files are small and this needs no library. */
function zip(files) {
  const enc = new TextEncoder(), parts = [], index = [];
  let offset = 0;
  const bytes = (size, values) => { const v = new DataView(new ArrayBuffer(size)); let p = 0; for (const [n, x] of values) { n === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += n; } return new Uint8Array(v.buffer); };
  const push = (list, b) => { list.push(b); return b.length; };
  for (const [name, content] of Object.entries(files)) {
    const data = typeof content === "string" ? enc.encode(content) : content, path = enc.encode(name);
    let crc = 0xffffffff;
    for (const b of data) crc = CRC[(crc ^ b) & 255] ^ (crc >>> 8);
    // Version, UTF-8 names, stored, a fixed date (1 January 2024), checksum, sizes.
    const common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5821], [4, (crc ^ 0xffffffff) >>> 0], [4, data.length], [4, data.length], [2, path.length], [2, 0]];
    index.push(bytes(46, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), path);
    offset += push(parts, bytes(30, [[4, 0x04034b50], ...common])) + push(parts, path) + push(parts, data);
  }
  const size = index.reduce((n, b) => n + b.length, 0), count = index.length / 2, all = [...parts, ...index, bytes(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, offset], [2, 0]])], out = new Uint8Array(offset + size + 22);
  let p = 0;
  for (const b of all) { out.set(b, p); p += b.length; }
  return out;
}
