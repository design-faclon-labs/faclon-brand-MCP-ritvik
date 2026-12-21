// Vector illustrations drawn from geometry + colour roles, so a colour change in the brand updates them.
import { resolveColor, typeStyles, fontStack, resolveTokens } from "./index.js";

/**
 * Globe: 8,000 dots ([cx, cy, r, opacity]) coloured by the variant's fill.
 * variant.fill.type "radial": one gradient across the whole globe (On Dark).
 * variant.fill.type "dot-linear": each dot gets a small top→bottom gradient (On Brand).
 * options: { background?: boolean, id?: string, width?, height? }
 */
export function globeSvg(geometry, variant, color, options = {}) {
  const hex = (ref) => resolveColor(color, ref).hex;
  const id = options.id ?? `globe-${variant.id ?? "v"}`;
  const W = geometry.width, H = geometry.height, F = variant.fill;
  const stops = (F.stops ?? []).map(([ref, at]) => `<stop offset="${at}" stop-color="${hex(ref)}"/>`).join("");
  let defs = "", fill = "";
  if (F.type === "radial") {
    defs = `<radialGradient id="${id}-f" gradientUnits="userSpaceOnUse" cx="${F.cx}" cy="${F.cy}" r="${F.r}">${stops}</radialGradient>`;
    fill = `url(#${id}-f)`;
  } else {
    defs = `<linearGradient id="${id}-f" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>`;
    fill = `url(#${id}-f)`;
  }
  const dots = geometry.dots.map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill-opacity="${o}"/>`).join("");
  const bg = options.background && variant.background ? `<rect width="${W}" height="${H}" fill="${hex(variant.background)}"/>` : "";
  const size = options.width ? ` width="${options.width}" height="${options.height ?? (options.width * H) / W}"` : ` width="${W}" height="${H}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${size}><defs>${defs}</defs>${bg}<g fill="${fill}">${dots}</g></svg>`;
}

/**
 * Presence map: dotted world map with office pins (label box + leader line + dot).
 * pins: [{ label, x, y (label top-left), dot: [cx, cy], hq?, below? (label under the dot) }]
 */
export function presenceSvg(geometry, variant, color, typo, pins = [], options = {}) {
  const hex = (ref) => resolveColor(color, ref).hex;
  const W = geometry.width, H = geometry.height, V = variant;
  const st = typeStyles(typo).find((x) => x.name === V.labelStyle);
  if (!st) throw new Error(`presence label style "${V.labelStyle}" not in the type scale`);
  const fam = fontStack(typo, st.family).replace(/"/g, "'");
  const dots = geometry.dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
  // Label boxes: tight width estimate, then nudge any box that collides with an earlier one.
  const h = st.lineHeight + V.labelPad * 2;
  const boxes = [];
  for (const p of pins) {
    const w = Math.round(String(p.label).length * st.size * V.charWidth + V.labelPad * 2);
    const b = { ...p, w, y: p.y };
    for (let guard = 0; guard < 8; guard++) {
      const hit = boxes.find((o) => b.x < o.x + o.w + V.labelGap && b.x + b.w + V.labelGap > o.x && b.y < o.y + h + V.labelGap && b.y + h + V.labelGap > o.y);
      if (!hit) break;
      b.y = p.below ? hit.y + h + V.labelGap : hit.y - h - V.labelGap;
    }
    boxes.push(b);
  }
  const pinEls = boxes.map((p) => {
    const col = hex(p.hq ? V.hq : V.labelBorder), txt = hex(p.hq ? V.hq : V.labelText);
    const [cx, cy] = p.dot, lx = Math.min(Math.max(cx - V.leaderOffset, p.x + V.labelPad), p.x + p.w - V.labelPad), ly = p.below ? p.y : p.y + h, bend = p.below ? cy + V.leaderBend : cy - V.leaderBend;
    return `<path d="M${lx},${ly} L${lx},${bend} L${cx},${cy}" fill="none" stroke="${col}" stroke-width="${V.strokeWidth}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${V.dotRadius}" fill="${hex(V.pinFill)}" stroke="${col}" stroke-width="${V.strokeWidth}"/>` +
      `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${h}" rx="${V.labelRadius}" fill="${hex(V.labelFill)}" stroke="${col}" stroke-width="${V.strokeWidth}"/>` +
      `<text x="${p.x + V.labelPad}" y="${p.y + V.labelPad + st.lineHeight * 0.75}" font-family="${fam}" font-size="${st.size}" font-weight="${st.weight}" fill="${txt}">${String(p.label).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
  }).join("");
  const bg = options.background && V.background ? `<rect width="${W}" height="${H}" fill="${hex(V.background)}"/>` : "";
  const size = options.width ? ` width="${options.width}" height="${options.height ?? (options.width * H) / W}"` : ` width="${W}" height="${H}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${size}>${bg}<g fill="${hex(V.dots)}">${dots}</g>${pinEls}</svg>`;
}

/** Render an illustration item (from illustration.json) by renderer type. ctx: { color, typo }. */
export function renderIllustration(item, geometry, variantId, color, options = {}) {
  if (options.foundations) item = resolveTokens(item, options.foundations);
  const v = item.variants?.[variantId] ?? Object.values(item.variants ?? {})[0];
  if (!v) throw new Error(`Illustration "${item.id}" has no variant "${variantId}"`);
  if (item.renderer === "globe") return globeSvg(geometry, { ...v, id: variantId }, color, { id: `${item.id}-${variantId}`, ...options });
  if (item.renderer === "presence") {
    if (!options.typo) throw new Error("presence needs options.typo (type scale)");
    return presenceSvg(geometry, v, color, options.typo, options.pins ?? item.pins ?? [], options);
  }
  throw new Error(`No vector renderer for "${item.id}"`);
}
