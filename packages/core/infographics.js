// Infographic renderers shared by the website and the MCP.
// Same contract as charts: a reference spec (layout + type roles + colour refs), data,
// and the live brand context. Returns an SVG string in Faclon colours and type only.
import { resolveTokens } from "./index.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const approxWidth = (s, size, k = 0.55) => String(s).length * size * k;

function wrap(s, size, maxW, k = 0.55) {
  const lines = [];
  let line = "";
  for (const w of String(s).split(" ")) {
    const next = line ? `${line} ${w}` : w;
    if (approxWidth(next, size, k) > maxW && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const text = (f, fill, x, y, content, extra = "") =>
  `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" font-family='${f.family}' font-size="${f.size}" font-weight="${f.weight}" fill="${fill}" ${extra}>${esc(content)}</text>`;

/** Polygon with rounded corners (quadratic at each vertex). */
function roundedPolygon(pts, r) {
  const n = pts.length;
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const toward = (q) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, k = Math.min(r, len / 2) / len;
      return [p[0] + dx * k, p[1] + dy * k];
    };
    const p1 = toward(a), p2 = toward(b);
    d += `${i === 0 ? "M" : "L"}${p1[0].toFixed(1)},${p1[1].toFixed(1)} Q${p[0]},${p[1]} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} `;
  }
  return d + "Z";
}

/** Phase roadmap: chevrons growing left to right (done → now → next). */
export function phaseRoadmapSvg(ref, data, ctx, { assetUrl = (f) => f } = {}) {
  const L = ref.layout, T = ref.typography, G = ref.partnerGrid;
  const phases = data.phases ?? [];
  if (phases.length !== L.panels.length) throw new Error(`phase-roadmap needs exactly ${L.panels.length} phases (got ${phases.length})`);
  const hex = ctx.hex, font = ctx.font;
  const lineBase = (f) => f.lineHeight * 0.75;
  const defs = [
    `<filter id="${ref.id}-tint" color-interpolation-filters="sRGB"><feFlood flood-color="${hex(G.logo)}"/><feComposite in2="SourceAlpha" operator="in"/></filter>`,
  ];
  const parts = [];
  const img = (file, x, y, w, h, extra = "") =>
    `<image href="${esc(assetUrl(file))}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet" ${extra}/>`;

  // Draw back to front so each chevron tip sits over the next panel (as in the reference).
  const order = phases.map((_, i) => i).reverse();
  for (const i of order) {
    const ph = phases[i], P = L.panels[i], tone = ref.tones[ph.tone] ?? Object.values(ref.tones)[i];
    const hero = i === phases.length - 1;
    const pts = [[P.x, P.y], [P.x + P.flat, P.y], [P.x + P.w, P.y + P.h / 2], [P.x + P.flat, P.y + P.h], [P.x, P.y + P.h]];
    parts.push(`<path d="${roundedPolygon(pts, L.radius)}" fill="${hex(tone.panel)}"/>`);

    const x = P.x + L.inset, W = P.text;
    let y = P.y + L.inset;
    // Chip + status.
    const fc = font(T.chip), fs = font(T.status);
    const ls = L.chipLetterSpacing * fc.size;
    const label = String(ph.label).toUpperCase();
    const cw = approxWidth(label, fc.size, 0.62) + ls * label.length + L.chipPadX * 2, ch = fc.lineHeight + L.chipPadY * 2;
    parts.push(`<rect x="${x}" y="${y}" width="${cw.toFixed(1)}" height="${ch}" rx="${L.chipRadius}" fill="${hex(tone.chip)}"/>`);
    parts.push(text(fc, hex(tone.chipText), x + L.chipPadX, y + L.chipPadY + lineBase(fc), label, `letter-spacing="${ls.toFixed(2)}"`));
    if (ph.status) parts.push(text(fs, hex(tone.status), x + cw + L.statusGap, y + L.chipPadY + lineBase(fs), ph.status));
    y += ch + L.chipToTitle;
    // Title + subtitle.
    const ft = font(hero ? T.heroTitle : T.title);
    parts.push(text(ft, hex(tone.title), x, y + lineBase(ft), ph.title));
    y += ft.lineHeight + L.titleToSubtitle;
    const fsub = font(hero ? T.heroSubtitle : T.subtitle);
    for (const ln of wrap(ph.subtitle ?? "", fsub.size, W, 0.53)) { parts.push(text(fsub, hex(tone.subtitle), x, y + lineBase(fsub), ln)); y += fsub.lineHeight; }
    y += L.subtitleToDivider;
    parts.push(`<line x1="${x}" y1="${y}" x2="${x + W}" y2="${y}" stroke="${hex(tone.divider)}" stroke-opacity="${tone.dividerOpacity}" stroke-width="${L.dividerWidth}"/>`);
    y += L.dividerToBullets;
    // Bullets.
    const fb = font(T.bullet);
    for (const b of (ph.bullets ?? []).slice(0, 3)) {
      const lines = wrap(b, fb.size, W - L.bulletIndent, 0.53);
      parts.push(text(fb, hex(tone.body), x + L.bulletIndent / 4, y + lineBase(fb), "•"));
      for (const ln of lines) { parts.push(text(fb, hex(tone.body), x + L.bulletIndent, y + lineBase(fb), ln)); y += fb.lineHeight; }
      y += L.bulletGap;
    }

    // Proof, anchored to the bottom of the panel.
    const bottom = P.y + P.h - L.bottomInset;
    const proof = ph.proof ?? {};
    if (proof.kind === "logos") {
      const cols = Math.max(1, proof.columns ?? 6);
      const logos = proof.logos ?? [];
      const rows = Math.ceil(logos.length / cols);
      // Fit the rows between the bullets and the bottom inset (never overlap the text).
      const fse0 = ph.sectors ? font(T.sectors) : null;
      const reserved = (rows > 1 ? L.bulletsToProof * 2 : L.bulletsToProof) + (fse0 ? fse0.lineHeight + L.sectorsToLogos : 0);
      const avail = bottom - y - reserved;
      const want = rows === 1 ? L.heroLogoHeight : L.logoCellHeight;
      const cellH = Math.max(L.minLogoCellHeight, Math.min(want, avail / rows)), cellW = W / cols;
      let top = bottom - rows * cellH;
      if (rows > 1) {
        // Second divider above a logo wall.
        const ly = top - L.bulletsToProof;
        parts.push(`<line x1="${x}" y1="${ly}" x2="${x + W}" y2="${ly}" stroke="${hex(tone.divider)}" stroke-opacity="${tone.dividerOpacity}" stroke-width="${L.dividerWidth}"/>`);
      }
      if (ph.sectors) {
        const fse = font(T.sectors);
        parts.push(text(fse, hex(tone.body), x, top - L.sectorsToLogos - fse.lineHeight + lineBase(fse), ph.sectors));
      }
      logos.forEach((lg, k) => {
        const c = k % cols, r = Math.floor(k / cols);
        parts.push(img(lg.file, x + c * cellW + L.logoInset, top + r * cellH + L.logoInset, cellW - L.logoInset * 2, cellH - L.logoInset * 2, `aria-label="${esc(lg.name)}"`));
      });
    } else if (proof.kind === "partner-grid") {
      const cx = x - L.cardInsetX + L.cardInsetX, cw2 = W - L.cardInsetX * 2, top = y + L.bulletsToProof - L.bulletGap;
      const cardX = x + L.cardInsetX, cardH = bottom - top;
      parts.push(`<rect x="${cardX}" y="${top.toFixed(1)}" width="${cw2}" height="${cardH.toFixed(1)}" rx="${L.cardRadius}" fill="${hex(G.background)}"/>`);
      const midX = cardX + cw2 / 2, midY = top + cardH / 2;
      parts.push(`<line x1="${midX}" y1="${top + L.cellPad}" x2="${midX}" y2="${top + cardH - L.cellPad}" stroke="${hex(G.line)}" stroke-width="${L.cellLineWidth}"/>`);
      parts.push(`<line x1="${cardX + L.cellPad}" y1="${midY}" x2="${cardX + cw2 - L.cellPad}" y2="${midY}" stroke="${hex(G.line)}" stroke-width="${L.cellLineWidth}"/>`);
      const fct = font(T.cellTitle), fp = font(T.pill);
      (proof.cells ?? []).slice(0, 4).forEach((cell, k) => {
        const colX = cardX + (k % 2) * (cw2 / 2), rowY = top + Math.floor(k / 2) * (cardH / 2);
        const cellW = cw2 / 2, cellH = cardH / 2, center = colX + cellW / 2;
        const tl = wrap(cell.title, fct.size, cellW - L.cellPad * 2, 0.55);
        const hasRow = (cell.logos ?? []).length > 0 || cell.pill;
        const rowH = cell.pill ? fp.lineHeight + L.chipPadY : L.cellLogoHeight;
        const blockH = tl.length * fct.lineHeight + (hasRow ? L.cellTitleToLogos + rowH : 0);
        let ty = rowY + (cellH - blockH) / 2;
        for (const ln of tl) { parts.push(text(fct, hex(G.title), center, ty + lineBase(fct), ln, 'text-anchor="middle"')); ty += fct.lineHeight; }
        ty += L.cellTitleToLogos;
        if (cell.pill) {
          const pw = approxWidth(cell.pill, fp.size, 0.6) + L.chipPadX * 2;
          parts.push(`<rect x="${(center - pw / 2).toFixed(1)}" y="${ty.toFixed(1)}" width="${pw.toFixed(1)}" height="${rowH}" rx="${Math.min(L.pillRadius, rowH / 2)}" fill="${hex(G.pill)}"/>`);
          parts.push(text(fp, hex(G.pillText), center, ty + rowH / 2 + fp.size * 0.35, cell.pill, 'text-anchor="middle"'));
        } else if (cell.logos?.length) {
          const n = cell.logos.length, maxW = (cellW - L.cellPad * 2 - L.cellLogoGap * (n - 1)) / n, lw = Math.min(maxW, L.cellLogoHeight * 3.2);
          const total = n * lw + (n - 1) * L.cellLogoGap;
          cell.logos.forEach((lg, j) => parts.push(img(lg.file, center - total / 2 + j * (lw + L.cellLogoGap), ty, lw, L.cellLogoHeight, `filter="url(#${ref.id}-tint)" aria-label="${esc(lg.name)}"`)));
        }
      });
      void cx;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}"><defs>${defs.join("")}</defs>${parts.join("")}</svg>`;
}

export const infographicRenderers = { "phase-roadmap": phaseRoadmapSvg };

/** Render an infographic reference with data (defaults to its sample). ctx = chartContext(...). */
export function renderInfographic(ref, data, ctx, options = {}) {
  ref = resolveTokens(ref, ctx.foundations);
  const r = infographicRenderers[ref.type];
  if (!r) throw new Error(`No renderer for infographic type "${ref.type}" yet`);
  return r(ref, data ?? ref.sample, ctx, options);
}

/** Every file referenced by an infographic's data (for asset checks). */
export function infographicFiles(data) {
  const out = [];
  for (const ph of data?.phases ?? []) {
    for (const l of ph.proof?.logos ?? []) out.push(l.file);
    for (const c of ph.proof?.cells ?? []) for (const l of c.logos ?? []) out.push(l.file);
  }
  return out;
}

// ---------- shared helpers for the newer infographics ----------
const textEl = text;
const ROUND = (n) => (+n).toFixed(1);
/** Word-wrap text with **bold** runs into lines of segments [{ t, b }]. */
function wrapRich(s, size, maxW, k = 0.53) {
  const words = [];
  String(s ?? "").split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
    const b = /^\*\*/.test(part);
    part.replace(/\*\*/g, "").split(/\s+/).filter(Boolean).forEach((w) => words.push({ t: w, b }));
  });
  const lines = [];
  let line = [], wLine = 0;
  for (const w of words) {
    const ww = (w.t.length + 1) * size * (w.b ? k + 0.03 : k);
    if (wLine + ww > maxW && line.length) { lines.push(line); line = []; wLine = 0; }
    line.push(w); wLine += ww;
  }
  if (line.length) lines.push(line);
  return lines;
}
function richLines(f, fill, x, y, s, maxW, { anchor = "start", boldWeight = 700, lh } = {}) {
  const lines = wrapRich(s, f.size, maxW);
  const step = lh ?? f.lineHeight;
  return lines.map((ln, i) => `<text x="${ROUND(x)}" y="${ROUND(y + i * step)}" font-family='${f.family}' font-size="${f.size}" font-weight="${f.weight}" fill="${fill}" text-anchor="${anchor}">${ln.map((w, j) => `<tspan${w.b ? ` font-weight="${boldWeight}"` : ""}>${esc(w.t)}${j < ln.length - 1 ? " " : ""}</tspan>`).join("")}</text>`).join("");
}
const lineCount = (s, f, maxW) => wrapRich(s, f.size, maxW).length;
function iconAt(spec, name, x, y, size, color, stroke = 1.75) {
  const node = spec.icons?.[name];
  if (!node) return "";
  const k = size / 24;
  return `<g transform="translate(${ROUND(x)},${ROUND(y)}) scale(${k})" fill="none" stroke="${color}" stroke-width="${(stroke / k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${node.map(([tag, a]) => `<${tag} ${Object.entries(a).map(([kk, v]) => `${kk}="${esc(v)}"`).join(" ")}/>`).join("")}</g>`;
}
const svgWrap = (W, H, bg, body, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs ? `<defs>${defs}</defs>` : ""}${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ""}${body}</svg>`;

/** Market size: nested TAM / SAM / SOM circles with a callout card per tier. */
export function marketCirclesSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, hex = ctx.hex, f = ctx.font;
  const parts = [];
  const tiers = data.tiers ?? [];
  // Circles (largest first).
  L.circles.forEach((c, i) => {
    const tone = ref.tones[tiers[i]?.tone ?? c.tone];
    const fill = tone.fillTo ? `url(#${ref.id}-g${i})` : hex(tone.fill);
    parts.push(`<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" fill="${fill}" stroke="${hex(tone.stroke)}" stroke-width="${L.circleStroke}"${tone.dashed ? ` stroke-dasharray="${L.dash}"` : ""}/>`);
  });
  const defs = L.circles.map((c, i) => { const tone = ref.tones[tiers[i]?.tone ?? c.tone]; return tone.fillTo ? `<radialGradient id="${ref.id}-g${i}" cx="0.5" cy="0.35" r="0.7"><stop offset="0" stop-color="${hex(tone.fill)}"/><stop offset="1" stop-color="${hex(tone.fillTo)}"/></radialGradient>` : ""; }).join("");
  // Text inside circles.
  tiers.forEach((t, i) => {
    const c = L.circles[i], tone = ref.tones[t.tone], I = L.inner[i];
    const fl = f(T[`label${i}`]), fv = f(T[`value${i}`]), fs = f(T[`sub${i}`]);
    let y = I.y;
    if (t.circle?.label && I.labelFirst !== false) { parts.push(textEl(fl, hex(tone.label), c.cx, y, String(t.circle.label).toUpperCase(), `text-anchor="middle" letter-spacing="${(L.tracking * fl.size).toFixed(2)}"`)); y += fl.lineHeight + I.gap; }
    parts.push(textEl(fv, hex(tone.value), c.cx, y + fv.size * 0.2, t.circle?.value ?? "", 'text-anchor="middle"')); y += fv.lineHeight;
    if (t.circle?.sub) parts.push(textEl(fs, hex(tone.sub), c.cx, y, t.circle.sub, 'text-anchor="middle"'));
    if (t.circle?.label && I.labelFirst === false) parts.push(textEl(fl, hex(tone.label), c.cx, y, String(t.circle.label).toUpperCase(), `text-anchor="middle" letter-spacing="${(L.tracking * fl.size).toFixed(2)}"`));
  });
  // Callout cards + connectors.
  const C = ref.card;
  tiers.forEach((t, i) => {
    const P = L.cards[i], tone = ref.tones[t.tone];
    const fh = f(T.cardLabel), fc = f(T.chip), fb = f(T.cardBody);
    const innerX = P.x + C.pad + C.barWidth + C.barGap, innerW = P.w - (innerX - P.x) - C.pad;
    const bodyLines = lineCount(t.body, fb, innerW);
    const h = C.pad * 2 + Math.max(fh.lineHeight, fc.lineHeight + C.chipPadY * 2) + C.headGap + bodyLines * fb.lineHeight;
    parts.push(`<path d="${L.connectors[i]}" fill="none" stroke="${hex(tone.stroke)}" stroke-width="${C.connectorWidth}"/>`);
    const [px, py] = L.pins[i];
    parts.push(`<circle cx="${px}" cy="${py}" r="${C.pinRadius}" fill="${hex(C.pinFill)}" stroke="${hex(tone.stroke)}" stroke-width="${C.connectorWidth}"/>`);
    parts.push(`<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${h}" rx="${C.radius}" fill="${hex(C.background)}" stroke="${hex(C.border)}" stroke-width="${C.borderWidth}"/>`);
    parts.push(`<rect x="${P.x + C.pad}" y="${P.y + C.pad}" width="${C.barWidth}" height="${h - C.pad * 2}" rx="${C.barWidth / 2}" fill="${hex(tone.bar)}"/>`);
    const headH = fc.lineHeight + C.chipPadY * 2, hy = P.y + C.pad;
    parts.push(textEl(fh, hex(tone.bar), innerX, hy + headH / 2 + fh.size * 0.35, String(t.name ?? "").toUpperCase(), `letter-spacing="${(L.tracking * fh.size).toFixed(2)}"`));
    if (t.chip) {
      const cw = approxWidth(String(t.chip).toUpperCase(), fc.size, 0.68) + C.chipPadX * 2;
      parts.push(`<rect x="${ROUND(P.x + P.w - C.pad - cw)}" y="${hy}" width="${ROUND(cw)}" height="${headH}" rx="${C.chipRadius}" fill="${hex(tone.chip)}"/>`);
      parts.push(textEl(fc, hex(tone.chipText), P.x + P.w - C.pad - cw / 2, hy + C.chipPadY + fc.lineHeight * 0.75, String(t.chip).toUpperCase(), `text-anchor="middle" letter-spacing="${(L.tracking * fc.size).toFixed(2)}"`));
    }
    parts.push(richLines(fb, hex(C.bodyColor), innerX, hy + headH + C.headGap + fb.lineHeight * 0.75, t.body, innerW, { boldWeight: 600 }));
  });
  return svgWrap(L.width, L.height, null, parts.join(""), defs);
}

/** Cycle: four step cards around a centre engine, joined by a dashed ring with arrow nodes. */
export function cycleSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, S = ref.style, hex = ctx.hex, f = ctx.font;
  const parts = [];
  const R = L.ring;
  parts.push(`<circle cx="${R.cx}" cy="${R.cy}" r="${R.r}" fill="none" stroke="${hex(S.ring)}" stroke-width="${S.ringWidth}" stroke-dasharray="${S.ringDash}"/>`);
  parts.push(`<circle cx="${R.cx}" cy="${R.cy}" r="${L.haloR}" fill="${hex(S.halo)}"/>`, `<circle cx="${R.cx}" cy="${R.cy}" r="${L.coreR}" fill="${hex(S.core)}"/>`);
  const fct = f(T.coreTitle), fcs = f(T.coreSub);
  const lines = String(data.core?.title ?? "").split("\n");
  const total = lines.length * fct.lineHeight + fcs.lineHeight;
  let y = R.cy - total / 2 + fct.lineHeight * 0.78;
  lines.forEach((ln) => { parts.push(textEl(fct, hex(S.coreText), R.cx, y, ln, 'text-anchor="middle"')); y += fct.lineHeight; });
  if (data.core?.sub) parts.push(textEl(fcs, hex(S.coreSub), R.cx, y + fcs.size * 0.1, String(data.core.sub).toUpperCase(), `text-anchor="middle" letter-spacing="${(S.tracking * fcs.size).toFixed(2)}"`));
  // Arrow nodes on the ring (top → right → bottom → left, clockwise).
  L.arrows.forEach(([x, y2, icon]) => {
    parts.push(`<circle cx="${x}" cy="${y2}" r="${L.arrowR}" fill="${hex(S.arrowFill)}" stroke="${hex(S.arrowStroke)}" stroke-width="${S.strokeWidth}"/>`);
    parts.push(iconAt(ref, icon, x - L.arrowIcon / 2, y2 - L.arrowIcon / 2, L.arrowIcon, hex(S.arrowStroke), S.iconStroke));
  });
  // Step cards.
  const fl = f(T.step), ft = f(T.title), fb = f(T.body);
  (data.steps ?? []).slice(0, 4).forEach((st, i) => {
    const P = L.cards[i], innerW = P.w - S.pad * 2;
    const tl = lineCount(st.title, ft, innerW), bl = st.body ? lineCount(st.body, fb, innerW) : 0;
    const h = S.pad * 2 + L.iconTile + S.gap + tl * ft.lineHeight + (bl ? S.bodyGap + bl * fb.lineHeight : 0);
    const top = P.anchor === "bottom" ? P.y - h : P.y;
    parts.push(`<rect x="${P.x}" y="${ROUND(top)}" width="${P.w}" height="${ROUND(h)}" rx="${S.radius}" fill="${hex(S.card)}" stroke="${hex(S.border)}" stroke-width="${S.strokeWidth}"/>`);
    const ix = P.x + S.pad, iy = top + S.pad;
    parts.push(`<rect x="${ix}" y="${ROUND(iy)}" width="${L.iconTile}" height="${L.iconTile}" rx="${S.tileRadius}" fill="${hex(S.tile)}"/>`);
    parts.push(iconAt(ref, st.icon, ix + (L.iconTile - L.icon) / 2, iy + (L.iconTile - L.icon) / 2, L.icon, hex(S.tileIcon), S.iconStroke));
    parts.push(textEl(fl, hex(S.step), ix + L.iconTile + S.labelGap, iy + L.iconTile / 2 + fl.size * 0.35, `${i + 1} · ${String(st.label ?? "").toUpperCase()}`, `letter-spacing="${(S.tracking * fl.size).toFixed(2)}"`));
    let ty = iy + L.iconTile + S.gap + ft.lineHeight * 0.75;
    parts.push(richLines(ft, hex(S.title), ix, ty, st.title, innerW));
    ty += tl * ft.lineHeight + S.bodyGap;
    if (st.body) parts.push(richLines(fb, hex(S.body), ix, ty, st.body, innerW));
  });
  return svgWrap(L.width, L.height, null, parts.join(""));
}

/** Timeline: milestones on one line; the last (current) one is highlighted. */
export function timelineSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, S = ref.style, hex = ctx.hex, f = ctx.font;
  const items = data.items ?? [], n = items.length;
  const step = (L.width - L.padX * 2) / Math.max(1, n), cx = (i) => L.padX + step * i + step / 2;
  const parts = [];
  const last = n - 1;
  if (n) parts.push(`<rect x="${ROUND(cx(last) - step / 2)}" y="0" width="${ROUND(step)}" height="${L.height}" rx="${S.highlightRadius}" fill="${hex(S.highlight)}"/>`);
  parts.push(`<line x1="0" y1="${L.lineY}" x2="${L.width}" y2="${L.lineY}" stroke="${hex(S.line)}" stroke-width="${S.lineWidth}"/>`);
  const fp = f(T.pill), fl = f(T.label), fll = f(T.labelLast);
  items.forEach((it, i) => {
    const x = cx(i), cur = i === last;
    const pw = approxWidth(String(it.date).toUpperCase(), fp.size, 0.68) + S.pillPadX * 2, ph = fp.lineHeight + S.pillPadY * 2;
    if (cur) parts.push(`<line x1="${ROUND(x)}" y1="${L.pillY + ph}" x2="${ROUND(x)}" y2="${L.lineY - L.nodeR}" stroke="${hex(S.line)}" stroke-width="${S.lineWidth}"/>`);
    parts.push(`<rect x="${ROUND(x - pw / 2)}" y="${L.pillY}" width="${ROUND(pw)}" height="${ph}" rx="${ph / 2}" fill="${hex(cur ? S.pillCurrent : S.pill)}" stroke="${hex(cur ? S.pillCurrent : S.border)}" stroke-width="${S.strokeWidth}"/>`);
    parts.push(textEl(fp, hex(cur ? S.pillCurrentText : S.pillText), x, L.pillY + S.pillPadY + fp.lineHeight * 0.75, String(it.date).toUpperCase(), `text-anchor="middle" letter-spacing="${(S.tracking * fp.size).toFixed(2)}"`));
    parts.push(`<circle cx="${ROUND(x)}" cy="${L.lineY}" r="${L.haloR}" fill="${hex(cur ? S.highlight : S.halo)}"/>`);
    parts.push(`<circle cx="${ROUND(x)}" cy="${L.lineY}" r="${L.nodeR}" fill="${hex(cur ? S.nodeCurrent : S.node)}" stroke="${hex(cur ? S.nodeCurrent : S.border)}" stroke-width="${S.strokeWidth}"/>`);
    parts.push(iconAt(ref, it.icon, x - L.icon / 2, L.lineY - L.icon / 2, L.icon, hex(cur ? S.iconCurrent : S.icon), S.iconStroke));
    const ff = cur ? fll : fl;
    parts.push(richLines(ff, hex(cur ? S.labelCurrent : S.label), x, L.labelY + ff.lineHeight * 0.75, it.label, step - S.labelInset * 2, { anchor: "middle" }));
  });
  return svgWrap(L.width, L.height, null, parts.join(""));
}

/** Platform hub: core platform in the middle, capability cards left and right, impact dots + legend. */
export function platformHubSvg(ref, data, ctx) {
  const L = ref.layout, T = ref.typography, S = ref.style, hex = ctx.hex, f = ctx.font;
  const parts = [], defs = [];
  const { cx, cy } = L.center, id = ref.id;
  const fadeStops = (col, ends, a = 0.13, b = 0.87) => `<stop offset="0" stop-color="${ends}"/><stop offset="${a}" stop-color="${col}"/><stop offset="${b}" stop-color="${col}"/><stop offset="1" stop-color="${ends}"/>`;
  const line = hex(S.ring), bg = hex(S.fade);
  // Spokes: full lines through the centre that fade out at both ends.
  L.spokes.forEach((deg, k) => {
    const a = (deg * Math.PI) / 180, h = L.spokeLength / 2;
    const x1 = cx - Math.cos(a) * h, y1 = cy - Math.sin(a) * h, x2 = cx + Math.cos(a) * h, y2 = cy + Math.sin(a) * h;
    defs.push(`<linearGradient id="${id}-sp${k}" gradientUnits="userSpaceOnUse" x1="${ROUND(x1)}" y1="${ROUND(y1)}" x2="${ROUND(x2)}" y2="${ROUND(y2)}">${fadeStops(line, bg)}</linearGradient>`);
    parts.push(`<line x1="${ROUND(x1)}" y1="${ROUND(y1)}" x2="${ROUND(x2)}" y2="${ROUND(y2)}" stroke="url(#${id}-sp${k})" stroke-width="${S.ringWidth}"/>`);
  });
  // Outer dashed ring fading at top and bottom; middle dashed ring.
  defs.push(`<linearGradient id="${id}-outer" x1="0" y1="0" x2="0" y2="1">${fadeStops(line, bg, 0.22, 0.8)}</linearGradient>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.outerR}" fill="none" stroke="url(#${id}-outer)" stroke-width="${S.ringWidth}" stroke-dasharray="${S.ringDash}"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.midR}" fill="none" stroke="${line}" stroke-opacity="${S.ringOpacity}" stroke-width="${S.ringWidth}" stroke-dasharray="${S.ringDash}"/>`);
  // White disc with a dashed edge.
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.discR}" fill="${hex(S.disc)}" stroke="${line}" stroke-opacity="${S.ringOpacity}" stroke-width="${S.ringWidth}" stroke-dasharray="${S.ringDash}"/>`);
  // Tick band: a wide dashed stroke whose colour fades outward.
  defs.push(`<radialGradient id="${id}-tick" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${L.tickR}"><stop offset="${S.tickFadeFrom}" stop-color="${line}"/><stop offset="1" stop-color="${line}" stop-opacity="0"/></radialGradient>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.tickR - L.tickWidth / 2}" fill="none" stroke="url(#${id}-tick)" stroke-width="${L.tickWidth}" stroke-dasharray="${S.tickDash}"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.innerR}" fill="${hex(S.disc)}" stroke="${line}" stroke-width="${S.innerWidth}"/>`);
  // Icon nodes.
  L.nodes.forEach(([x, y], i) => {
    parts.push(`<circle cx="${x}" cy="${y}" r="${L.nodeR}" fill="${hex(S.nodeFill)}" stroke="${line}" stroke-width="${S.strokeWidth}"/>`);
    parts.push(iconAt(ref, (data.groups ?? [])[i]?.icon, x - L.icon / 2, y - L.icon / 2, L.icon, hex(S.nodeIcon), S.iconStroke));
  });
  // Core with a soft glow at the bottom.
  defs.push(`<clipPath id="${id}-core"><circle cx="${cx}" cy="${cy}" r="${L.coreR}"/></clipPath>`);
  defs.push(`<filter id="${id}-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${L.glowBlur}"/></filter>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.coreR}" fill="${hex(S.core)}"/>`);
  parts.push(`<g clip-path="url(#${id}-core)"><ellipse cx="${cx}" cy="${cy + L.coreR * 0.78}" rx="${L.coreR * 0.75}" ry="${L.coreR * 0.32}" fill="${hex(S.glow)}" filter="url(#${id}-blur)"/><ellipse cx="${cx}" cy="${cy + L.coreR * 0.9}" rx="${L.coreR * 0.3}" ry="${L.coreR * 0.12}" fill="${hex(S.glowCore)}" filter="url(#${id}-blur)"/></g>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${L.coreR}" fill="none" stroke="${hex(S.coreEdge)}" stroke-width="${S.innerWidth}"/>`);
  const fct = f(T.coreTitle), fcc = f(T.coreChip);
  const tl = String(data.core?.title ?? "").split("\n");
  let y = cy - (tl.length * fct.lineHeight) / 2 + fct.lineHeight * 0.75 + L.coreTextShift;
  if (ref.logoMark) parts.push(`<g transform="translate(${cx - L.markW / 2},${ROUND(y - fct.lineHeight - L.markH - L.markGap)}) scale(${L.markScale})">${ref.logoMark.replace(/currentColor/g, hex(S.coreText))}</g>`);
  tl.forEach((ln) => { parts.push(textEl(fct, hex(S.coreText), cx, y, ln, 'text-anchor="middle"')); y += fct.lineHeight; });
  if (data.core?.chip) {
    const cw = approxWidth(data.core.chip, fcc.size, 0.56) + S.chipPadX * 2, ch = fcc.lineHeight + S.coreChipPadY * 2, top = y - fct.lineHeight * 0.75 + S.chipGap;
    parts.push(`<rect x="${ROUND(cx - cw / 2)}" y="${ROUND(top)}" width="${ROUND(cw)}" height="${ch}" rx="${S.chipRadius}" fill="${hex(S.coreChip)}"/>`);
    parts.push(textEl(fcc, hex(S.coreText), cx, top + S.coreChipPadY + fcc.lineHeight * 0.75, data.core.chip, 'text-anchor="middle"'));
  }
  // Cards.
  const ftt = f(T.cardTitle), fch = f(T.chip), fr = f(T.row);
  (data.groups ?? []).slice(0, 6).forEach((g, i) => {
    const P = L.cards[i], innerW = P.w - S.cardPad * 2;
    const rows = g.items ?? [], rowH = fr.lineHeight + S.rowPad * 2;
    const h = S.cardPadY * 2 + ftt.lineHeight + S.headGap + rows.length * rowH;
    parts.push(`<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${ROUND(h)}" rx="${S.radius}" fill="${hex(S.card)}" stroke="${hex(S.border)}" stroke-width="${S.strokeWidth}"/>`);
    const x0 = P.x + S.cardPad, ty = P.y + S.cardPadY;
    parts.push(textEl(ftt, hex(S.title), x0, ty + ftt.lineHeight * 0.78, g.title));
    if (g.chip) {
      const cw = approxWidth(g.chip, fch.size, 0.56) + S.chipPadX * 2, ch = fch.lineHeight + S.chipPadY * 2;
      parts.push(`<rect x="${ROUND(x0 + innerW - cw)}" y="${ROUND(ty + (ftt.lineHeight - ch) / 2)}" width="${ROUND(cw)}" height="${ch}" rx="${ch / 2}" fill="${hex(S.chipFill)}" stroke="${hex(S.chipBorder)}" stroke-width="${S.chipBorderWidth}"/>`);
      parts.push(textEl(fch, hex(S.chipText), x0 + innerW - cw / 2, ty + (ftt.lineHeight - ch) / 2 + S.chipPadY + fch.lineHeight * 0.75, g.chip, 'text-anchor="middle"'));
    }
    rows.forEach((r, k) => {
      const ry = ty + ftt.lineHeight + S.headGap + k * rowH;
      parts.push(`<line x1="${x0}" y1="${ROUND(ry)}" x2="${x0 + innerW}" y2="${ROUND(ry)}" stroke="${hex(S.border)}" stroke-width="${S.dividerWidth}"/>`);
      parts.push(textEl(fr, hex(S.row), x0, ry + S.rowPad + fr.lineHeight * 0.75, r.label));
      (r.impacts ?? []).forEach((imp, j, arr) => parts.push(`<circle cx="${ROUND(x0 + innerW - (arr.length - 1 - j) * S.dotGap - L.dotR)}" cy="${ROUND(ry + rowH / 2)}" r="${L.dotR}" fill="${hex(ref.impacts[imp]?.color ?? S.row)}"/>`));
    });
  });
  // Legend: plain strip flush with the bottom edge, centred.
  const fle = f(T.legend), keys = Object.entries(ref.impacts);
  const widths = keys.map(([, v]) => L.legendDotR * 2 + S.legendDotGap + approxWidth(v.label, fle.size, 0.5));
  const total = widths.reduce((a, b) => a + b, 0) + S.legendGap * (keys.length - 1) + S.legendPad * 2;
  const lh = fle.lineHeight + S.legendPad * 2, ly = L.height - lh;
  parts.push(`<rect x="${ROUND(cx - total / 2)}" y="${ROUND(ly)}" width="${ROUND(total)}" height="${lh}" fill="${hex(S.legendFill)}"/>`);
  let lx = cx - total / 2 + S.legendPad;
  keys.forEach(([, v], k) => {
    const yy = ly + lh / 2;
    parts.push(`<circle cx="${ROUND(lx + L.legendDotR)}" cy="${ROUND(yy)}" r="${L.legendDotR}" fill="${hex(v.color)}"/>`);
    parts.push(textEl(fle, hex(S.legendText), lx + L.legendDotR * 2 + S.legendDotGap, yy + fle.size * 0.35, v.label));
    lx += widths[k] + S.legendGap;
  });
  return svgWrap(L.width, L.height, null, parts.join(""), defs.join(""));
}

Object.assign(infographicRenderers, { "market-circles": marketCirclesSvg, cycle: cycleSvg, timeline: timelineSvg, "platform-hub": platformHubSvg });
