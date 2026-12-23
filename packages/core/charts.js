// Chart renderers shared by the website and the MCP.
// Each takes a reference spec (layout + typography roles), data, and the live brand
// (colour, typography, data-viz rules) and returns an SVG string in Faclon colours only.
import { resolveColor, typeStyles, fontStack, resolveTokens } from "./index.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Context: resolve colour refs and type style names against the live brand. */
export function chartContext({ color, typo, dataviz, foundations }) {
  const hex = (ref) => resolveColor(color, ref).hex;
  /** Solid colour of a role on a background: an alpha step such as bg-brand-subtle is blended, so exported files need no transparency. */
  const solid = (ref, on) => {
    const c = resolveColor(color, ref), b = resolveColor(color, on).rgb;
    return c.opacity === undefined ? c.hex : `#${c.rgb.map((v, i) => Math.round(v * c.opacity + b[i] * (1 - c.opacity)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  };
  const styles = Object.fromEntries(typeStyles(typo).map((s) => [s.name, s]));
  const font = (name) => {
    const s = styles[name];
    if (!s) throw new Error(`Unknown type style "${name}"`);
    return { family: fontStack(typo, s.family), size: s.size, weight: s.weight, lineHeight: s.lineHeight };
  };
  const p = dataviz.principles;
  const roles = Object.fromEntries(p.colorRoles.map((r) => [r.role, hex(r.ref)]));
  return {
    foundations,
    hex, solid, font, roles,
    bandOpacity: p.bandOpacity,
    ink: hex(p.text.ink), muted: hex(p.text.muted), strong: hex(p.text.strong),
    axis: hex(p.axis), background: hex(p.background),
    chip: { bg: hex(p.chip.background), border: hex(p.chip.border), text: hex(p.chip.text) },
  };
}

const textEl = (f, fill, x, y, content, extra = "") =>
  `<text x="${x}" y="${y}" font-family='${f.family}' font-size="${f.size}" font-weight="${f.weight}" fill="${fill}" ${extra}>${esc(content)}</text>`;

/** Rough text width for wrapping/placement without a browser (average glyph ≈ 0.56em). */
const approxWidth = (s, size, k = 0.56) => s.length * size * k;

function wrap(s, size, maxW, k = 0.56) {
  const lines = [];
  let line = "";
  for (const w of s.split(" ")) {
    const next = line ? `${line} ${w}` : w;
    if (approxWidth(next, size, k) > maxW && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Growth flow: two stacked bars (from / to) joined by bands, with legend. */
export function growthFlowSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography;
  const u = data.unit ?? { prefix: "", suffix: "", decimals: 1 };
  const fmt = (v) => `${u.prefix ?? ""}${Number(v).toFixed(u.decimals ?? 1)}${u.suffix ?? ""}`;
  const years = Math.max(1, (data.to.year ?? 1) - (data.from.year ?? 0));
  const cagr = (a, b) => (a > 0 ? Math.pow(b / a, 1 / years) - 1 : Infinity);
  const segs = data.segments; // top -> bottom
  const totFrom = segs.reduce((s, x) => s + x.from, 0);
  const totTo = segs.reduce((s, x) => s + x.to, 0);
  const scale = (L.baseline - L.plotTop) / Math.max(totFrom, totTo);

  // Stack bottom -> top.
  const stack = (key) => {
    let y = L.baseline;
    const out = new Array(segs.length);
    for (let i = segs.length - 1; i >= 0; i--) {
      const h = segs[i][key] * scale;
      const bottom = y, top = y - h;
      const drawTop = top + (i === 0 ? 0 : 0);
      const drawBottom = Math.max(drawTop + 1.5, bottom - (i === segs.length - 1 ? 0 : L.segmentGap));
      out[i] = { top: drawTop, bottom: drawBottom };
      y = top;
    }
    return out;
  };
  const A = stack("from"), B = stack("to");
  const xa = L.barFromX + L.barWidth, xb = L.barToX, xm = (xa + xb) / 2;
  const colorOf = (s) => ctx.roles[s.role] ?? ctx.roles.context;

  const parts = [];
  parts.push(`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`);
  // Bands (behind bars).
  segs.forEach((s, i) => {
    const a = A[i], b = B[i];
    parts.push(
      `<path d="M${xa},${a.top} C${xm},${a.top} ${xm},${b.top} ${xb},${b.top} L${xb},${b.bottom} C${xm},${b.bottom} ${xm},${a.bottom} ${xa},${a.bottom} Z" fill="${colorOf(s)}" fill-opacity="${ctx.bandOpacity[s.role] ?? 0.3}"/>`
    );
  });
  // Bars.
  segs.forEach((s, i) => {
    for (const [x, r] of [[L.barFromX, A[i]], [L.barToX, B[i]]])
      parts.push(`<rect x="${x}" y="${r.top.toFixed(1)}" width="${L.barWidth}" height="${(r.bottom - r.top).toFixed(1)}" rx="${L.radius}" fill="${colorOf(s)}"/>`);
  });
  // Baseline.
  parts.push(`<line x1="${L.axisFrom}" y1="${L.baseline + 1}" x2="${L.axisTo}" y2="${L.baseline + 1}" stroke="${ctx.axis}" stroke-width="${L.axisWidth ?? 1.5}"/>`);
  // Totals.
  const fFrom = ctx.font(T.totalFrom), fTo = ctx.font(T.totalTo);
  parts.push(textEl(fFrom, ctx.strong, L.barFromX - 4, A[0].top - 22, fmt(totFrom)));
  parts.push(textEl(fTo, ctx.roles.focus, L.barToX + L.barWidth / 2, B[0].top - 26, fmt(totTo), 'text-anchor="middle"'));
  // Overall growth note above the top band.
  const g = cagr(totFrom, totTo);
  const fNote = ctx.font(T.growthNote);
  parts.push(textEl(fNote, ctx.ink, xm, (A[0].top + B[0].top) / 2 - 22, `about ${Math.round(g * 100)}% a year`, 'text-anchor="middle"'));
  // Year labels + chip.
  const fyA = ctx.font(T.yearFrom), fyB = ctx.font(T.yearTo), yy = L.baseline + 40;
  parts.push(textEl(fyA, ctx.muted, L.barFromX + L.barWidth / 2, yy, data.from.label, 'text-anchor="middle"'));
  const cxB = L.barToX + L.barWidth / 2;
  parts.push(textEl(fyB, ctx.ink, cxB, yy, data.to.label, 'text-anchor="middle"'));
  if (data.to.tag) {
    const fc = ctx.font(T.chip), label = data.to.tag.toUpperCase();
    const w = approxWidth(label, fc.size, 0.78) + 22, h = 28;
    const x = cxB + approxWidth(data.to.label, fyB.size, 0.6) / 2 + 12, y = yy - 20;
    parts.push(`<rect x="${x}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="${L.chipRadius ?? 5}" fill="${ctx.chip.bg}" stroke="${ctx.chip.border}"/>`);
    parts.push(textEl(fc, ctx.chip.text, x + w / 2, y + h / 2 + fc.size * 0.36, label, 'text-anchor="middle" letter-spacing="1.2"'));
  }
  // Legend, each item centred on its segment in the "to" bar.
  const fName = ctx.font(T.legendName), fDet = ctx.font(T.legendDetail);
  segs.forEach((s, i) => {
    const lines = wrap(s.name, fName.size, L.legendTextWidth);
    const r = cagr(s.from, s.to);
    const growth = s.note ?? (r >= 1 ? "from near zero" : `${Math.round(r * 100)}% a year`);
    const detail = `${fmt(s.from)} → ${fmt(s.to)} · ${growth} · ${Math.round((s.from / totFrom) * 100)}% → ${Math.round((s.to / totTo) * 100)}%${data.shareLabel ? " " + data.shareLabel : ""}`;
    const blockH = lines.length * fName.lineHeight + fDet.lineHeight + 2;
    const c = (B[i].top + B[i].bottom) / 2;
    let y = c - blockH / 2 + fName.size;
    parts.push(`<rect x="${L.legendX}" y="${(y - fName.size * 0.78).toFixed(1)}" width="11" height="11" rx="2" fill="${colorOf(s)}"/>`);
    for (const ln of lines) { parts.push(textEl(fName, ctx.ink, L.legendX + 19, y.toFixed(1), ln)); y += fName.lineHeight; }
    parts.push(textEl(fDet, ctx.muted, L.legendX + 19, (y + 2).toFixed(1), detail));
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}">${parts.join("")}</svg>`;
}

/** Market size: nested boxes sharing the bottom-left corner (category → TAM → … → plan). */
export function marketSizeSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, A = ref.accents;
  const levels = data.levels;
  const n = levels.length;
  const full = L.width - L.chartX;
  // Widths from the reference when the count matches; otherwise shrink evenly.
  const widths = L.boxWidths.length === n ? L.boxWidths : levels.map((_, i) => full * (1 - (0.88 * i) / Math.max(1, n - 1)));
  const bottom = n * L.rowHeight;
  const defs = [], parts = [];
  parts.push(`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`);
  const r = L.radius;
  levels.forEach((lv, i) => {
    const tone = ref.tones[lv.tone] ?? ref.tones.light;
    const x = L.chartX, y = i * L.rowHeight, w = widths[i], h = bottom - y;
    const id = `${ref.id}-g${i}`;
    const diag = tone.direction === "diagonal";
    defs.push(
      `<linearGradient id="${id}" x1="0" y1="0" x2="${diag ? 1 : 0}" y2="1"><stop offset="0" stop-color="${ctx.hex(tone.from)}" stop-opacity="${tone.fromOpacity ?? 1}"/><stop offset="1" stop-color="${ctx.hex(tone.to)}" stop-opacity="${tone.toOpacity ?? 1}"/></linearGradient>`
    );
    // Only the top-right corner is rounded (plus bottom-right on the outermost box).
    const br = i === 0 ? r : 0;
    parts.push(
      `<path d="M${x},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - br} Q${x + w},${y + h} ${x + w - br},${y + h} H${x} Z" fill="url(#${id})"/>`
    );
    const fName = ctx.font(T.name), fVal = ctx.font(T.value);
    const ty = y + L.insetTop;
    if (lv.name) parts.push(textEl(fName, ctx.hex(tone.name), x + L.insetX, ty, lv.name));
    if (lv.value) parts.push(textEl(fVal, ctx.hex(tone.value), x + w - L.valueInsetRight, ty + 4, lv.value, 'text-anchor="end"'));
    if (lv.growth) {
      const fG = ctx.font(T.growth), gx = x + w - L.valueInsetRight, gy = ty + 34;
      parts.push(textEl(fG, ctx.hex(A.growth), gx, gy, `↑ ${lv.growth}`, 'text-anchor="end"'));
    }
    // Left description, right-aligned and centred on the row.
    const fD = ctx.font(T.description);
    const lines = wrap(lv.description ?? "", fD.size, L.descriptionWidth, 0.5);
    const top = y + L.rowHeight / 2 - (lines.length * fD.lineHeight) / 2 + fD.size * 0.8;
    lines.forEach((ln, k) => parts.push(textEl(fD, ctx.hex(A.description), L.descriptionRight, (top + k * fD.lineHeight).toFixed(1), ln, 'text-anchor="end"')));
  });
  // Call-out under the chart with an elbow arrow into the innermost box.
  if (data.callout) {
    const fl = ctx.font(T.calloutLabel), fv = ctx.font(T.calloutValue), g = ctx.hex(A.callout), yb = L.calloutBaseline;
    const lw = approxWidth(data.callout.label, fl.size, 0.55);
    const vw = approxWidth(data.callout.value, fv.size, 0.58);
    parts.push(textEl(fl, g, 0, yb, data.callout.label));
    parts.push(textEl(fv, g, lw + 8, yb, data.callout.value));
    const ax0 = lw + vw + 18, ay = yb - 6;
    const ax1 = L.chartX + Math.min(widths[n - 1] * 0.42, 40), top = bottom + 8;
    parts.push(`<path d="M${ax0},${ay} H${ax1} V${top}" fill="none" stroke="${g}" stroke-width="1.6"/>`);
    parts.push(`<path d="M${ax1 - 5},${top + 6} L${ax1},${top} L${ax1 + 5},${top + 6}" fill="none" stroke="${g}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}"><defs>${defs.join("")}</defs>${parts.join("")}</svg>`;
}


/** Smooth path through points (Catmull-Rom → cubic Bézier). */
function smoothPath(pts) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
const interp = (pts, x) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
  }
  return pts[x < pts[0][0] ? 0 : pts.length - 1][1];
};

/** Crossover: a falling curve meets a rising curve; the crossing splits two phases. */
export function crossoverSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, C = ref.colors;
  const c = (k) => ctx.hex(C[k]);
  const X = (v) => L.plotLeft + ((v - data.x.min) / (data.x.max - data.x.min)) * (L.plotRight - L.plotLeft);
  const Y = (v) => L.baseline - (v / 100) * (L.baseline - L.plotTop);
  const lineY = (f) => f.lineHeight * 0.75; // baseline offset inside a line box
  const fall = data.falling.points.map(([x, y]) => [X(x), Y(y)]);
  const rise = data.rising.points.map(([x, y]) => [X(x), Y(y)]);
  const cx = X(data.crossing.x), cy = Y(interp(data.falling.points, data.crossing.x));
  const up = (s) => String(s).toUpperCase();
  const parts = [], id = ref.id;
  parts.push(`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`);
  // Phase panels.
  parts.push(`<rect x="${L.plotLeft}" y="${L.plotTop}" width="${cx - L.plotLeft}" height="${L.baseline - L.plotTop}" fill="${c("phaseBefore")}"/>`);
  parts.push(`<rect x="${cx}" y="${L.plotTop}" width="${L.plotRight - cx}" height="${L.baseline - L.plotTop}" fill="${c("phaseAfter")}"/>`);
  // Area under the rising curve.
  const top = Math.min(...rise.map((p) => p[1]));
  const defs = `<linearGradient id="${id}-area" x1="0" y1="${top}" x2="0" y2="${L.baseline}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${c("area")}" stop-opacity="${C.areaFromOpacity}"/><stop offset="1" stop-color="${c("area")}" stop-opacity="${C.areaToOpacity}"/></linearGradient>`;
  const risePath = smoothPath(rise);
  parts.push(`<path d="${risePath} L${rise.at(-1)[0].toFixed(1)},${L.baseline} L${rise[0][0].toFixed(1)},${L.baseline} Z" fill="url(#${id}-area)"/>`);
  // Threshold.
  if (data.threshold) {
    const ty = Y(data.threshold.value);
    parts.push(`<line x1="${L.plotLeft}" y1="${ty}" x2="${L.plotRight}" y2="${ty}" stroke="${c("threshold")}" stroke-width="${L.thresholdWidth}" stroke-dasharray="${L.thresholdDash}"/>`);
    if (data.threshold.label) parts.push(textEl(ctx.font(T.thresholdLabel), c("muted"), L.plotRight - L.labelInsetRight, ty - L.thresholdLabelAbove, up(data.threshold.label), 'text-anchor="end"'));
  }
  // Axes and divider.
  parts.push(`<line x1="${L.plotLeft}" y1="${L.plotTop}" x2="${L.plotLeft}" y2="${L.baseline}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  parts.push(`<line x1="${L.plotLeft}" y1="${L.baseline}" x2="${L.width}" y2="${L.baseline}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  parts.push(`<line x1="${cx}" y1="${L.plotTop}" x2="${cx}" y2="${L.baseline}" stroke="${c("risingText")}" stroke-width="${L.dividerWidth}" stroke-dasharray="${L.dividerDash}"/>`);
  // Curves.
  parts.push(`<path d="${risePath}" fill="none" stroke="${c("rising")}" stroke-width="${L.curveWidth}" stroke-linecap="round"/>`);
  parts.push(`<path d="${smoothPath(fall)}" fill="none" stroke="${c("falling")}" stroke-width="${L.curveWidth}" stroke-linecap="round"/>`);
  // Crossing point.
  parts.push(`<circle cx="${cx}" cy="${cy.toFixed(1)}" r="${L.haloRadius}" fill="none" stroke="${c("halo")}" stroke-opacity="${C.haloOpacity}" stroke-width="${L.haloStroke}"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy.toFixed(1)}" r="${L.crossingRadius}" fill="${c("rising")}" stroke="${c("dotStroke")}" stroke-width="${L.markerStroke}"/>`);
  // Markers on the falling curve: start, and the named milestone.
  const marker = (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${L.markerRadius}" fill="${c("dotStroke")}" stroke="${c("falling")}" stroke-width="${L.markerStroke}"/>`;
  parts.push(marker(fall[0][0], fall[0][1]));
  if (data.milestone) {
    const mx = X(data.milestone.x), my = Y(interp(data.falling.points, data.milestone.x)), f = ctx.font(T.milestone);
    parts.push(marker(mx, my));
    parts.push(textEl(f, c("ink"), (mx - L.markerRadius - L.milestoneGap).toFixed(1), (my + f.size * 0.35).toFixed(1), data.milestone.label, 'text-anchor="end"'));
  }
  // Phase titles above the plot.
  const fT = ctx.font(T.phaseTitle), fS = ctx.font(T.phaseSubtitle);
  (data.phases ?? []).slice(0, 2).forEach((ph, i) => {
    const x = (i === 0 ? L.plotLeft : cx) + L.labelInset, colr = i === 0 ? c("muted") : c("risingText");
    const y1 = L.phaseTitleTop + lineY(fT);
    parts.push(textEl(fT, colr, x, y1, up(ph.title)));
    if (ph.subtitle) parts.push(textEl(fS, colr, x, y1 + fT.lineHeight, ph.subtitle));
  });
  // Crossing note.
  const fCT = ctx.font(T.crossingTitle), fCB = ctx.font(T.crossingBody);
  const ny = L.plotTop + (L.baseline - L.plotTop) * L.crossingTextAt;
  parts.push(textEl(fCT, c("risingText"), cx + L.labelInset, ny, up(data.crossing.title)));
  (data.crossing.lines ?? []).slice(0, 3).forEach((ln, k) => parts.push(textEl(fCB, c("body"), cx + L.labelInset, ny + (k + 1) * fCB.lineHeight, ln)));
  // Direct label for the rising series.
  if (data.rising.label) parts.push(textEl(ctx.font(T.seriesLabel), c("risingText"), L.plotRight - L.labelInsetRight, (rise.at(-1)[1] - L.seriesLabelAbove).toFixed(1), up(data.rising.label), 'text-anchor="end"'));
  if (data.falling.label) parts.push(textEl(ctx.font(T.seriesLabel), c("falling"), L.plotRight - L.labelInsetRight, (fall.at(-1)[1] - L.seriesLabelAbove).toFixed(1), up(data.falling.label), 'text-anchor="end"'));
  // Ticks and axis titles.
  const fK = ctx.font(T.tick), fA = ctx.font(T.axisTitle);
  const tickY = L.baseline + L.tickGap + lineY(fK);
  for (const t of data.x.ticks ?? []) parts.push(textEl(fK, c("muted"), X(t.value).toFixed(1), tickY, t.label, 'text-anchor="middle"'));
  if (data.x.title) parts.push(textEl(fA, c("muted"), ((L.plotLeft + L.plotRight) / 2).toFixed(1), tickY + L.axisTitleGap + fA.lineHeight, up(data.x.title), 'text-anchor="middle"'));
  if (data.yTitle) { const my = (L.plotTop + L.baseline) / 2; parts.push(textEl(fA, c("muted"), L.yTitleX, my, up(data.yTitle), `text-anchor="middle" transform="rotate(-90 ${L.yTitleX} ${my})"`)); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}"><defs>${defs}</defs>${parts.join("")}</svg>`;
}

/** Rect with only the top corners rounded. */
const topRounded = (x, y, w, h, r) => {
  r = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
};
const caps = (s) => String(s).toUpperCase();

/** Phased columns: one column per period, split into two named eras. */
export function phasedColumnsSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, C = ref.colors, c = (k) => ctx.hex(C[k]);
  const P = data.periods ?? [], n = P.length, split = data.split ?? n;
  const step = (L.plotRight - L.plotLeft) / Math.max(1, n), bw = Math.min(L.barWidth, step * 0.8);
  const fE = ctx.font(T.eyebrow), fH = ctx.font(T.headline), fV = ctx.font(T.value), fK = ctx.font(T.tick), fF = ctx.font(T.footnote);
  const base = (f) => f.lineHeight * 0.75, track = (f) => `letter-spacing="${(L.tracking * f.size).toFixed(2)}"`;
  const splitX = L.plotLeft + split * step;
  const parts = [`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`];
  parts.push(`<path d="${topRounded(L.plotLeft, L.panelTop, splitX - L.plotLeft, L.baseline - L.panelTop, L.panelRadius)}" fill="${c("panelBefore")}"/>`);
  if (split < n) parts.push(`<path d="${topRounded(splitX, L.panelTop, L.plotRight - splitX, L.baseline - L.panelTop, L.panelRadius)}" fill="${c("panelAfter")}"/>`);
  // Era titles.
  let headBottom = 0;
  (data.eras ?? []).slice(0, 2).forEach((e, i) => {
    const x = (i === 0 ? L.plotLeft : splitX) + L.textInset;
    let y = L.panelTop + L.eyebrowTop;
    parts.push(textEl(fE, i === 0 ? c("textBefore") : c("textAfter"), x, y + base(fE), caps(e.eyebrow), track(fE)));
    y += fE.lineHeight + L.eyebrowToHeadline;
    for (const ln of String(e.headline ?? "").split("\n")) { parts.push(textEl(fH, c("headline"), x, y + base(fH), ln)); y += fH.lineHeight; }
    headBottom = Math.max(headBottom, y);
  });
  const top = headBottom + L.plotTopFromHeadline + fV.lineHeight + L.valueGap;
  const max = Math.max(1, ...P.map((p) => p.value));
  P.forEach((p, k) => {
    const after = k >= split, h = (p.value / max) * (L.baseline - top), x = L.plotLeft + k * step + (step - bw) / 2, y = L.baseline - h;
    parts.push(`<path d="${topRounded(x, y, bw, h, L.barRadius)}" fill="${after ? c("barAfter") : c("barBefore")}"/>`);
    parts.push(textEl(fV, after ? c("textAfter") : c("textBefore"), (x + bw / 2).toFixed(1), (y - L.valueGap).toFixed(1), p.display ?? p.value, 'text-anchor="middle"'));
  });
  parts.push(`<line x1="${L.plotLeft}" y1="${L.baseline}" x2="${L.plotRight}" y2="${L.baseline}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  const tickY = L.baseline + L.tickGap + base(fK);
  for (const k of data.ticks ?? P.map((_, i) => i)) if (P[k]) parts.push(textEl(fK, c("tick"), (L.plotLeft + k * step + step / 2).toFixed(1), tickY.toFixed(1), P[k].label, 'text-anchor="middle"'));
  if (data.footnote) parts.push(textEl(fF, c("tick"), L.plotLeft + L.textInset, (tickY + L.footnoteGap + fF.lineHeight * 0.5).toFixed(1), caps(data.footnote), track(fF)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}">${parts.join("")}</svg>`;
}

/** Milestone bars: expected → plan → hero target, with legend and optional multiplier chip. */
export function milestoneBarsSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, C = ref.colors, c = (k) => ctx.hex(C[k]);
  const B = data.bars ?? [], n = B.length;
  const fT = ctx.font(T.title), fL = ctx.font(T.legend), fHV = ctx.font(T.heroValue), fV = ctx.font(T.value), fC = ctx.font(T.chip), fB = ctx.font(T.label);
  const base = (f) => f.lineHeight * 0.75;
  const parts = [`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`];
  if (data.title) parts.push(textEl(fT, c("title"), 0, base(fT), caps(data.title), `letter-spacing="${(L.tracking * fT.size).toFixed(2)}"`));
  // Legend, right-aligned: [■ Expected] [▢ Plan]
  if (data.legend) {
    const sw = L.legendSwatch, items = [["expected", data.legend.expected], ["plan", data.legend.plan]].filter(([, t]) => t);
    let x = L.width;
    for (const [kind, label] of items.reverse()) {
      const tw = approxWidth(label, fL.size, 0.52);
      x -= tw;
      parts.push(textEl(fL, c("legend"), x.toFixed(1), base(fL), label));
      x -= L.legendGap + sw;
      const yy = (fL.lineHeight - sw) / 2;
      parts.push(kind === "plan"
        ? `<rect x="${(x + 1).toFixed(1)}" y="${yy + 1}" width="${sw - 2}" height="${sw - 2}" rx="${L.legendSwatchRadius}" fill="${c("planFill")}" stroke="${c("planStroke")}" stroke-width="${L.planStrokeWidth}" stroke-dasharray="${L.planDash}"/>`
        : `<rect x="${x.toFixed(1)}" y="${yy}" width="${sw}" height="${sw}" rx="${L.legendSwatchRadius}" fill="${c("expected")}"/>`);
      x -= L.legendItemGap;
    }
  }
  const step = L.width / Math.max(1, n), bw = Math.min(L.barWidth, step * 0.8);
  const max = Math.max(1, ...B.map((b) => b.value));
  B.forEach((b, k) => {
    const h = (b.value / max) * L.maxBarHeight, x = k * step + (step - bw) / 2, y = L.baseline - h, cx = x + bw / 2;
    if (b.status === "plan") {
      const sw = L.planStrokeWidth;
      parts.push(`<path d="${topRounded(x + sw / 2, y + sw / 2, bw - sw, h - sw / 2, L.barRadius)}" fill="${c("planFill")}" stroke="${c("planStroke")}" stroke-width="${sw}" stroke-dasharray="${L.planDash}"/>`);
    } else parts.push(`<path d="${topRounded(x, y, bw, h, L.barRadius)}" fill="${b.status === "hero" ? c("hero") : c("expected")}"/>`);
    const fv = b.status === "hero" ? fHV : fV;
    const vy = y - L.valueGap;
    parts.push(textEl(fv, b.status === "hero" ? c("heroText") : b.status === "plan" ? c("planText") : c("expectedText"), cx.toFixed(1), vy.toFixed(1), b.display ?? b.value, 'text-anchor="middle"'));
    if (data.chip && data.chip.bar === k) {
      const cw = approxWidth(data.chip.text, fC.size, 0.62) + L.chipPadX * 2, ch = fC.lineHeight + L.chipPadY * 2, cy = vy - fv.size - L.chipGap - ch;
      parts.push(`<rect x="${(cx - cw / 2).toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch}" rx="${L.chipRadius}" fill="${c("chip")}"/>`);
      parts.push(textEl(fC, c("chipText"), cx.toFixed(1), (cy + L.chipPadY + base(fC)).toFixed(1), data.chip.text, 'text-anchor="middle"'));
    }
    parts.push(textEl(fB, b.status === "hero" ? c("heroText") : c("label"), cx.toFixed(1), (L.baseline + L.labelGap + base(fB)).toFixed(1), b.label, 'text-anchor="middle"'));
  });
  parts.push(`<line x1="0" y1="${L.baseline}" x2="${L.width}" y2="${L.baseline}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}">${parts.join("")}</svg>`;
}

/** Bracket columns: a reference column and later columns, with brackets showing the multiple vs the reference. */
export function bracketColumnsSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, C = ref.colors, c = (k) => ctx.hex(C[k]);
  const B = data.bars ?? [], n = B.length;
  const fV = ctx.font(T.value), fI = ctx.font(T.inner), fS = ctx.font(T.innerSub), fL = ctx.font(T.label), fLS = ctx.font(T.labelStrong), fBr = ctx.font(T.bracket);
  const step = L.width / Math.max(1, n), bw = step * L.barRatio;
  const max = Math.max(1, ...B.map((b) => b.value));
  const Y = (v) => L.baseline - (v / max) * (L.baseline - L.plotTop);
  const cx = (i) => i * step + step / 2;
  const parts = [`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`];
  if (B[0]) parts.push(`<line x1="0" y1="${Y(B[0].value)}" x2="${L.width}" y2="${Y(B[0].value)}" stroke="${c("reference")}" stroke-width="${L.referenceWidth}" stroke-dasharray="${L.referenceDash}"/>`);
  B.forEach((b, i) => {
    const y = Y(b.value), x = cx(i) - bw / 2, ref0 = i === 0;
    parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${(L.baseline - y).toFixed(1)}" fill="${ref0 ? c("referenceBar") : c("bar")}"/>`);
    parts.push(textEl(fV, ref0 ? c("referenceText") : c("valueText"), cx(i).toFixed(1), (y - L.valueGap).toFixed(1), b.display ?? b.value, 'text-anchor="middle"'));
    if (b.inner) {
      parts.push(textEl(fI, c("innerText"), cx(i).toFixed(1), (y + L.innerTop + fI.size).toFixed(1), b.inner.value, 'text-anchor="middle"'));
      if (b.inner.sub) parts.push(textEl(fS, c("innerSub"), cx(i).toFixed(1), (y + L.innerTop + fI.size + fS.lineHeight).toFixed(1), b.inner.sub, 'text-anchor="middle"'));
    }
    parts.push(textEl(b.strong ? fLS : fL, b.strong ? c("labelStrong") : c("label"), cx(i).toFixed(1), (L.baseline + L.labelGap + fL.size).toFixed(1), b.label, 'text-anchor="middle"'));
  });
  // Brackets from the reference bar, stacked (nearest target lowest).
  (data.brackets ?? []).forEach((br, k) => {
    const a = cx(br.from), bx = cx(br.to), top = L.bracketTop + k * L.bracketStep;
    const ay = Y(B[br.from].value) - L.valueGap - fV.size - L.valueGap, by = Y(B[br.to].value) - L.valueGap - fV.size - L.valueGap;
    parts.push(`<path d="M${a},${ay.toFixed(1)} V${top} H${bx} V${by.toFixed(1)}" fill="none" stroke="${c("bracket")}" stroke-width="${L.bracketWidth}"/>`);
    const mid = (a + bx) / 2, tw = br.label.length * fBr.size * 0.55 + L.bracketLabelPad * 2;
    parts.push(`<rect x="${(mid - tw / 2).toFixed(1)}" y="${top - fBr.lineHeight / 2}" width="${tw.toFixed(1)}" height="${fBr.lineHeight}" fill="${ctx.background === "transparent" ? "none" : ctx.background}"/>`);
    parts.push(textEl(fBr, c("label"), mid.toFixed(1), (top + fBr.size * 0.35).toFixed(1), br.label, 'text-anchor="middle"'));
  });
  parts.push(`<line x1="0" y1="${L.baseline}" x2="${L.width}" y2="${L.baseline}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}">${parts.join("")}</svg>`;
}

/** Line + area: one rising series, optional dashed comparison line, labelled markers, end callout. */
export function lineAreaSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, C = ref.colors, c = (k) => ctx.hex(C[k]);
  const v = data.series ?? [], n = v.length;
  const max = data.yMax ?? Math.max(1, ...v);
  const X = (i) => L.plotLeft + (i / Math.max(1, n - 1)) * (L.plotRight - L.plotLeft);
  const Y = (y) => L.baseline - (y / max) * (L.baseline - L.plotTop);
  const pts = v.map((y, i) => [X(i), Y(y)]);
  const id = ref.id;
  const parts = [`<rect width="${L.width}" height="${L.height}" fill="${ctx.background}"/>`];
  const defs = `<linearGradient id="${id}-a" x1="0" y1="${L.plotTop}" x2="0" y2="${L.baseline}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${c("area")}" stop-opacity="${C.areaFrom}"/><stop offset="1" stop-color="${c("area")}" stop-opacity="${C.areaTo}"/></linearGradient>`;
  const fT = ctx.font(T.tick);
  for (const t of data.yTicks ?? []) parts.push(textEl(fT, c("tick"), L.plotLeft - L.tickGap, (Y(t) + fT.size * 0.35).toFixed(1), `${t}${data.ySuffix ?? ""}`, 'text-anchor="end"'));
  const line = smoothPath(pts);
  if (pts.length) parts.push(`<path d="${line} L${pts.at(-1)[0].toFixed(1)},${L.baseline} L${pts[0][0].toFixed(1)},${L.baseline} Z" fill="url(#${id}-a)"/>`);
  if (data.comparison) {
    const [a, b] = data.comparison.values;
    parts.push(`<line x1="${X(0)}" y1="${Y(a)}" x2="${X(n - 1)}" y2="${Y(b)}" stroke="${c("comparison")}" stroke-width="${L.comparisonWidth}" stroke-dasharray="${L.comparisonDash}"/>`);
    if (data.comparison.label) {
      const fl = ctx.font(T.endLabel), lab = String(data.comparison.label).toUpperCase();
      const wLab = lab.length * fl.size * (0.62 + L.tracking);
      const x1 = X(0), x2 = X(n - 1), xs = Math.max(x1, L.plotRight - L.tickGap - wLab);
      const yAtStart = Y(a) + ((Y(b) - Y(a)) * (xs - x1)) / (x2 - x1 || 1);
      parts.push(textEl(fl, c("comparison"), L.plotRight - L.tickGap, (yAtStart + L.comparisonLabelBelow).toFixed(1), lab, `text-anchor="end" letter-spacing="${(L.tracking * fl.size).toFixed(2)}"`));
    }
  }
  parts.push(`<line x1="${L.plotLeft}" y1="${L.baseline}" x2="${L.plotRight}" y2="${L.baseline}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  parts.push(`<path d="${line}" fill="none" stroke="${c("line")}" stroke-width="${L.lineWidth}" stroke-linecap="round"/>`);
  const fMT = ctx.font(T.markerTitle), fMB = ctx.font(T.markerBody);
  for (const m of data.markers ?? []) {
    const [mx, my] = pts[m.index] ?? [0, 0];
    parts.push(`<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${L.markerRadius}" fill="${c("markerFill")}" stroke="${c("line")}" stroke-width="${L.markerStroke}"/>`);
    // The line rises to the right, so the label sits above and to the LEFT of the point (right-aligned) and never crosses it.
    const tl = String(m.title).split("\n"), bl = String(m.body ?? "").split("\n").filter(Boolean);
    const wMax = Math.max(...tl.map((t) => t.length * fMT.size * 0.55), ...bl.map((t) => t.length * fMB.size * 0.52), 0);
    const tx = Math.max(mx - L.markerRadius - L.markerGap, L.plotLeft + L.tickGap + wMax);
    let ty = my - L.markerRadius - L.markerGap - bl.length * fMB.lineHeight - (tl.length - 1) * fMT.lineHeight;
    for (const ln of tl) { parts.push(textEl(fMT, c("markerTitle"), tx.toFixed(1), ty.toFixed(1), ln, 'text-anchor="end"')); ty += fMT.lineHeight; }
    ty += fMB.lineHeight - fMT.lineHeight;
    for (const ln of bl) { parts.push(textEl(fMB, c("tick"), tx.toFixed(1), ty.toFixed(1), ln, 'text-anchor="end"')); ty += fMB.lineHeight; }
  }
  if (data.endDot && pts.length) parts.push(`<circle cx="${pts.at(-1)[0].toFixed(1)}" cy="${pts.at(-1)[1].toFixed(1)}" r="${L.markerRadius * 0.75}" fill="${c("line")}"/>`);
  if (data.end && pts.length) {
    const fE = ctx.font(T.endValue), fEL = ctx.font(T.endLabel), [ex, ey] = pts.at(-1);
    parts.push(textEl(fE, c("endValue"), ex.toFixed(1), (ey - L.endGap - fEL.lineHeight).toFixed(1), data.end.value, 'text-anchor="end"'));
    parts.push(textEl(fEL, c("tick"), ex.toFixed(1), (ey - L.endGap).toFixed(1), String(data.end.label).toUpperCase(), `text-anchor="end" letter-spacing="${(L.tracking * fEL.size).toFixed(2)}"`));
  }
  if (data.headline) {
    const fH = ctx.font(T.headValue), fHL = ctx.font(T.headLabel);
    parts.push(textEl(fH, c("headValue"), L.plotLeft, fH.lineHeight * 0.8, data.headline.value));
    String(data.headline.label).split("\n").forEach((ln, k) => parts.push(textEl(fHL, c("tick"), L.plotLeft + String(data.headline.value).length * fH.size * 0.68 + L.endGap, fHL.lineHeight * (k + 1), ln)));
  }
  const fX = ctx.font(T.tick);
  for (const t of data.xTicks ?? []) {
    const anchor = t.index === 0 ? "start" : t.index === n - 1 ? "end" : "middle";
    parts.push(textEl(fX, c("tick"), X(t.index).toFixed(1), (L.baseline + L.tickGap + fX.size).toFixed(1), t.label, `text-anchor="${anchor}"`));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}"><defs>${defs}</defs>${parts.join("")}</svg>`;
}

/** Chasm: early adoption curve, a gap, then the much larger mainstream curve. Designed for Dark slides. */
export function chasmSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, C = ref.colors, c = (k) => ctx.hex(C[k]);
  const W = L.width, base = L.baseline, gx = W * L.chasmAt, gw = L.chasmWidth;
  const id = ref.id;
  const left = [], right = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40, x = t * (gx - gw / 2); left.push([x, base - L.leftHeight * Math.pow(t, 2.4)]); }
  const r0 = gx + gw / 2, r1 = W;
  for (let i = 0; i <= 60; i++) { const t = i / 60, x = r0 + t * (r1 - r0); const bell = Math.exp(-Math.pow((t - L.peakAt) / L.spread, 2)); right.push([x, base - L.rightStart - (L.rightHeight - L.rightStart) * bell * (t < L.peakAt ? 1 : 1)]); }
  const area = (pts, k) => `<path d="${smoothPath(pts)} L${pts.at(-1)[0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base} Z" fill="${c(k)}" fill-opacity="${C.areaOpacity}"/>`;
  const parts = [`<rect width="${W}" height="${L.height}" fill="${ctx.background}"/>`];
  parts.push(`<rect x="${gx - gw / 2}" y="${L.chasmTop}" width="${gw}" height="${base - L.chasmTop}" fill="${c("chasm")}"/>`);
  parts.push(`<line x1="${gx}" y1="${L.chasmTop}" x2="${gx}" y2="${base}" stroke="${c("warning")}" stroke-width="${L.chasmLine}" stroke-dasharray="${L.chasmDash}"/>`);
  parts.push(area(left, "left"), area(right, "right"));
  parts.push(`<path d="${smoothPath(left)}" fill="none" stroke="${c("left")}" stroke-width="${L.curveWidth}"/>`, `<path d="${smoothPath(right)}" fill="none" stroke="${c("right")}" stroke-width="${L.curveWidth}"/>`);
  parts.push(`<circle cx="${left.at(-1)[0].toFixed(1)}" cy="${left.at(-1)[1].toFixed(1)}" r="${L.dot}" fill="${c("left")}"/>`, `<circle cx="${right[0][0].toFixed(1)}" cy="${right[0][1].toFixed(1)}" r="${L.dot}" fill="${c("right")}"/>`, `<circle cx="${gx}" cy="${base}" r="${L.dot}" fill="${c("warning")}"/>`);
  parts.push(`<line x1="0" y1="${base}" x2="${W}" y2="${base}" stroke="${c("axis")}" stroke-width="${L.axisWidth}"/>`);
  const fV = ctx.font(T.value), fC = ctx.font(T.caption), fT = ctx.font(T.chasmTitle), fS = ctx.font(T.chasmSub);
  const block = (d, x, y, anchor) => {
    if (!d) return;
    parts.push(textEl(fV, c("value"), x, y, d.value, `text-anchor="${anchor}"`));
    String(d.label ?? "").split("\n").forEach((ln, k) => parts.push(textEl(fC, c("caption"), x, y + L.captionGap + fC.lineHeight * (k + 0.5), ln, `text-anchor="${anchor}"`)));
  };
  block(data.left, L.leftLabelX, L.leftLabelY, "start");
  block(data.right, r0 + (r1 - r0) * L.peakAt, L.rightLabelY, "middle");
  if (data.chasm) {
    parts.push(textEl(fT, c("warning"), gx, L.chasmTop - L.chasmLabelGap - fS.lineHeight * 2, String(data.chasm.title).toUpperCase(), `text-anchor="middle" letter-spacing="${(L.tracking * fT.size).toFixed(2)}"`));
    String(data.chasm.sub ?? "").split("\n").forEach((ln, k) => parts.push(textEl(fS, c("caption"), gx, L.chasmTop - L.chasmLabelGap - fS.lineHeight * (1 - k), ln, 'text-anchor="middle"')));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${L.height}" width="${W}" height="${L.height}">${parts.join("")}</svg>`;
}

export const renderers = { "growth-flow": growthFlowSvg, "market-size": marketSizeSvg, crossover: crossoverSvg, "phased-columns": phasedColumnsSvg, "milestone-bars": milestoneBarsSvg, "bracket-columns": bracketColumnsSvg, "line-area": lineAreaSvg, chasm: chasmSvg };

/** Render any reference type with given data (defaults to the reference's own sample). */
export function renderChart(ref, data, ctx) {
  ref = resolveTokens(ref, ctx.foundations);
  if (ref.background) ctx = { ...ctx, background: ctx.hex(ref.background) };
  const r = renderers[ref.type];
  if (!r) throw new Error(`No renderer for chart type "${ref.type}" yet`);
  return r(ref, data ?? ref.sample, ctx);
}

/** Simple keyword match of a question against references and categories. */
export function suggestCharts(question, refs, categories) {
  const words = question.toLowerCase().split(/[^a-z0-9%]+/).filter((w) => w.length > 2);
  const score = (text) => words.reduce((n, w) => n + (text.toLowerCase().includes(w) ? 1 : 0), 0);
  const references = refs
    .map((r) => ({ id: r.id, title: r.title, category: r.category, whenToUse: r.whenToUse, score: score([r.title, r.whenToUse, ...(r.keywords ?? [])].join(" ")) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const cats = categories
    .map((c) => ({ ...c, score: score([c.title, c.question, ...c.types].join(" ")) }))
    .sort((a, b) => b.score - a.score);
  return { references, categories: cats };
}
