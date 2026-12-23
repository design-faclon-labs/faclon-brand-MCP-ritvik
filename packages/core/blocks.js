// Deck "blocks" slides: reusable content blocks placed in rows/columns under the deck master title.
// Every colour, type style, size and gap comes from the deck family's `blocks` spec (palette refs,
// type-scale names, foundation tokens), so a change to the brand propagates to every template.
import { findProduct, productSvg } from "./products.js";
import { resolveColor, typeStyles, fontStack } from "./index.js";
import { chartContext, renderChart } from "./charts.js";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Inline rich text: **bold**, {highlight}, \n → line break. */
function rich(s, hl, boldWeight = 600) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, (_, x) => `<b style="font-weight:${boldWeight}">${x}</b>`)
    .replace(/\{([^}]*)\}/g, (_, x) => `<span style="color:${hl}">${x}</span>`)
    .replace(/\\n|\n/g, "<br>");
}

/**
 * Build the HTML body for a blocks template. Returns the inner HTML that renderSlide places in the
 * content area (below the master title). ctx: { color, typo, foundations, charts, assetUrl }.
 */
export function blocksBody(spec, rows, surfaceId, ctx, footnote, spaceOverride = {}) {
  const { color, typo } = ctx;
  const tone = spec.tones[surfaceId] ?? spec.tones.light;
  const hex = (ref) => resolveColor(color, ref).hex;
  const C = new Proxy({}, { get: (_, k) => hex(tone[k] ?? spec.tones.light[k]) });
  const styles = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x]));
  const F = (key, extra = "") => {
    const st = styles[spec.type[key] ?? key];
    if (!st) throw new Error(`blocks type style "${spec.type[key] ?? key}" not in the type scale`);
    return `font-family:${esc(fontStack(typo, st.family))};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight};${extra}`;
  };
  const S = { ...spec.space, ...spaceOverride }, R = spec.radius, B = spec.border;
  const caps = `text-transform:uppercase;letter-spacing:${spec.tracking}em;`;
  const icons = spec.icons ?? {}, webLogo = (name) => /^https:\/\//.test(name ?? "");
  const icon = (name, col, size = spec.iconSize) => {
    const product = findProduct(ctx.products, name);
    // A third-party logo, by its web address.
    if (webLogo(name)) return `<img src="${esc(name)}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;flex:none">`;
    if (product) return productSvg(product, size, "flex:none");
    const node = icons[name];
    if (!node) return "";
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="${spec.iconStroke}" stroke-linecap="round" stroke-linejoin="round" style="flex:none">${node.map(([tag, a]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/>`).join("")}</svg>`;
  };
  const iconTile = (name) => findProduct(ctx.products, name) ? icon(name, "", spec.iconTile) : webLogo(name) ? `<div style="padding:${B.thick * 2}px;background:${hex("bg-white")};border-radius:${R.small * 2}px;line-height:0;flex:none">${icon(name, "", spec.iconTile - B.thick * 4)}</div>` : name ? `<div style="width:${spec.iconTile}px;height:${spec.iconTile}px;border-radius:${R.small * 2}px;background:${C.iconTile};border:${B.thin}px solid ${C.cardBorder};display:flex;align-items:center;justify-content:center;flex:none">${icon(name, C.iconColor)}</div>` : "";
  const card = (inner, extra = "") => `<div style="background:${C.card};border:${B.thick}px solid ${C.cardBorder};border-radius:${R.card}px;padding:${S.card}px;display:flex;flex-direction:column;gap:${S.inner}px;min-width:0;${extra}">${inner}</div>`;
  const label = (t, col = C.muted, key = "label") => t ? `<div style="${F(key, caps)}color:${col}">${rich(t, C.accent)}</div>` : "";
  const img = (file, extra = "") => `<img src="${esc(ctx.assetUrl ? ctx.assetUrl(file) : file)}" alt="" style="display:block;max-width:100%;max-height:100%;object-fit:contain;${extra}">`;

  const blocks = {
    /** Grid of key numbers, optional icon per cell, one optional highlighted cell. */
    statGrid: (b) => {
      const cols = b.columns ?? 3;
      const cells = (b.items ?? []).map((it) => `<div style="padding:${S.statCell}px;display:flex;justify-content:space-between;gap:${S.inner}px;background:${it.highlight ? C.highlightCell : "transparent"};border-right:${B.thin}px solid ${C.line};border-bottom:${B.thin}px solid ${C.line}">
        <div><div style="${F("statValue")}color:${it.highlight ? C.accent : C.ink}">${rich(it.value, C.accent)}</div><div style="${F("statLabel")}color:${C.muted};margin-top:${S.statLabelGap}px">${rich(it.label, C.accent)}</div></div>${icon(it.icon, C.faint)}</div>`).join("");
      return `<div style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));border:${B.thin}px solid ${C.line};border-right:0;border-bottom:0;border-radius:${R.card}px;overflow:hidden;width:100%;background:${C.gridFill}">${cells}</div>`;
    },
    /** Big numbered rows with dividers. */
    numberedList: (b) => `<div style="display:flex;flex-direction:column;justify-content:center;height:100%">${(b.items ?? []).map((t, i) => `<div style="display:flex;align-items:baseline;gap:${S.block}px;padding:${S.listPad}px 0;border-bottom:${B.thick}px solid ${C.line}"><span style="${F("listNumber")}color:${C.muted}">${String(i + 1).padStart(2, "0")}.</span><span style="${F("listItem", "text-transform:uppercase;")}color:${C.ink}">${rich(t, C.accent)}</span></div>`).join("")}</div>`,
    /** Row of cards: icon tile + number, title, body; optional before → after; optional footer. */
    cards: (b) => {
      const cols = b.columns ?? (b.items ?? []).length;
      const title = "cardTitle";
      return `<div style="display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${S.cardsGap}px;height:100%">${(b.items ?? []).map((it, i) => card(`
        ${it.icon || b.numbered ? `<div style="display:flex;justify-content:space-between;align-items:center">${iconTile(it.icon)}${b.numbered ? `<span style="${F(b.numberSize === "large" ? "cardNumberLarge" : "cardNumber")}color:${C.faint}">${String(i + 1).padStart(2, "0")}</span>` : ""}</div>` : ""}
        ${it.kicker ? label(it.kicker, C.accent) : ""}
        <div style="${F(b.titleSize === "large" ? "cardTitleLarge" : title)}color:${C.ink}">${rich(it.title, C.accent)}</div>
        ${it.body ? `<div style="${F(it.small ? "bodySmall" : "body")}color:${C.muted}">${rich(it.body, C.accent, 600)}</div>` : ""}
        ${it.before ? `<div style="margin-top:auto;display:flex;flex-direction:column;gap:${S.boxStack}px">
          <div style="background:${C.beforeFill};border:${B.thin}px solid ${C.cardBorder};border-radius:${R.small * 2}px;padding:${S.boxPadY}px ${S.boxPadX}px;display:flex;flex-direction:column;gap:${S.boxGap}px">${label(it.before.label, C.faint)}<div style="${F("beforeValue")}color:${C.muted}">${rich(it.before.value, C.accent)}</div></div>
          <div style="text-align:center;line-height:0">${icon("arrow-down", C.positive, spec.iconSize * 0.75)}</div>
          <div style="background:${C.afterFill};border:${B.thick}px solid ${C.cardBorder};border-radius:${R.small * 2}px;padding:${S.boxPadY}px ${S.boxPadX}px;display:flex;flex-direction:column;gap:${S.boxGap}px">${label(it.after.label, C.positive)}<div style="${F("afterValue")}color:${C.positive}">${rich(it.after.value, C.accent)}</div></div></div>` : ""}
        ${it.footer ? `<div style="margin-top:auto;padding-top:${S.inner}px;border-top:${B.thin}px solid ${C.line};${F("body")}color:${C.muted}">${rich(it.footer, C.accent, 700)}</div>` : ""}`)).join("")}</div>`;
    },
    /** Quote cards with number, quote and source, accent rule at the bottom. */
    quotes: (b) => `<div style="display:grid;grid-template-columns:repeat(${(b.items ?? []).length},minmax(0,1fr));gap:${S.quoteGap}px;height:${b.height ? `${b.height}px` : "100%"};${b.maxWidth ? `width:${b.maxWidth}px;margin:0 auto` : ""}">${(b.items ?? []).map((q, i) => `<div style="background:${C.quoteFill};border:${B.thin}px solid ${C.cardBorder};border-bottom:${B.thicker * 2}px solid ${C.positive};border-radius:${R.quote}px;overflow:hidden;display:flex;flex-direction:column">
        <div style="padding:${S.quotePad}px;display:flex;flex-direction:column;gap:${S.quoteInner}px;flex:1"><span style="${F("quoteNumber")}color:${C.muted}">${String(i + 1).padStart(2, "0")}</span><div style="${F("quote")}color:${C.ink}">${rich(q.quote, C.accent)}</div></div>
        <div style="padding:${S.quoteSourcePadY}px ${S.quotePad}px;border-top:${B.thin}px solid ${C.line};${F("quoteSource")}color:${C.muted}">${rich(q.source, C.accent)}</div></div>`).join("")}</div>`,
    /** Comparison table; one highlighted row; last column can be a warning tone. */
    table: (b) => {
      const cols = b.columns ?? [];
      const tpl = `grid-template-columns:${(b.widths ?? cols.map(() => 1)).map((w) => `${w}fr`).join(" ")}`;
      const head = `<div style="display:grid;${tpl};gap:${S.block}px;padding:0 ${S.inner + S.tight}px ${S.inner}px">${cols.map((h) => `<div style="${F("label", caps)}color:${C.muted}">${esc(h)}</div>`).join("")}</div>`;
      const rowsHtml = (b.rows ?? []).map((r) => {
        const cells = r.cells.map((cell, k) => {
          const c0 = typeof cell === "string" ? { text: cell } : cell;
          const warn = k === cols.length - 1 && (b.lastColumnTone === "red") && !r.highlight;
          const col = r.highlight ? C.accent : warn ? C.red : k === 0 ? C.ink : C.muted;
          return `<div><div style="${F(k === 0 ? "tableFirst" : warn || r.highlight ? "bodyStrong" : "body")}color:${col}">${rich(c0.text, C.accent)}</div>${c0.sub ? `<div style="${F("small")}color:${r.highlight ? C.accent : C.muted}">${rich(c0.sub, C.accent)}</div>` : ""}</div>`;
        }).join("");
        return `<div style="display:grid;${tpl};gap:${S.block}px;align-items:center;padding:${S.inner + S.tight}px;${r.highlight ? `background:${C.highlightCell};border:${B.thick}px solid ${C.cardBorder};border-radius:${R.card}px;margin-top:${S.tableHighlightGap}px` : `border-top:${B.thin}px solid ${C.line}`}">${cells}</div>`;
      }).join("");
      return `<div style="display:flex;flex-direction:column">${b.lead ? `<div style="${F("body")}color:${C.ink};margin-bottom:${S.inner + S.tight}px">${rich(b.lead, C.accent, 600)}</div>` : ""}${head}${rowsHtml}</div>`;
    },
    /** Full-width message bar. tone: ink | brand | deep. */
    banner: (b) => {
      const bg = b.tone === "brand" ? C.bannerBrand : b.tone === "deep" ? C.bannerDeep : C.bannerInk;
      const hl = b.tone === "brand" ? C.bannerOnBrandHighlight : C.bannerHighlight;
      return `<div style="position:relative;background:${bg};border-radius:${R.card}px;padding:${b.size === "large" ? `${S.bannerLargePad}px` : `${S.bannerPadY}px ${S.bannerPadX}px`}">${b.tag ? `<span style="position:absolute;top:-${S.inner + S.tight}px;left:${S.inner}px;background:${C.tag};color:${C.tagText};${F("label", caps)}padding:${S.tight / 2}px ${S.tight}px;border-radius:${R.small}px">${esc(b.tag)}</span>` : ""}<div style="${F(b.size === "large" ? "bannerLarge" : "banner")}color:${C.bannerText}">${rich(b.text, hl, 700)}</div></div>`;
    },
    /** Hero number with a short statement, optional chip and two supporting numbers below a rule. */
    statColumn: (b) => `<div style="display:flex;flex-direction:column;justify-content:center;height:100%;gap:${S.inner}px">
      <div style="display:flex;align-items:center;gap:${S.block}px"><span style="${F("heroValue")}color:${C.ink}">${rich(b.hero?.value, C.accent)}</span>${b.hero?.chip ? `<span style="${F("labelLarge", caps)}color:${C.accent};border:${B.thick}px solid ${C.accent};border-radius:${R.max}px;padding:${S.tight}px ${S.inner}px">${esc(b.hero.chip)}</span>` : ""}</div>
      <div style="${F("bodyLarge")}color:${C.muted}">${rich(b.hero?.label, C.accent)}</div>
      <div style="border-top:${B.thin}px solid ${C.line};margin-top:${S.inner}px;padding-top:${S.block}px;display:grid;grid-template-columns:repeat(${(b.items ?? []).length || 1},minmax(0,1fr));gap:${S.block}px">${(b.items ?? []).map((it) => `<div><div style="${F("statColumnValue")}color:${C.ink}">${rich(it.value, C.accent)}</div><div style="${F("statLabel")}color:${C.muted}">${rich(it.label, C.accent)}</div></div>`).join("")}</div></div>`,
    /** Stack of facts in one card: value + chip + logo, then a line of body. */
    factStack: (b) => card((b.items ?? []).map((it) => `<div style="display:flex;flex-direction:column;gap:${S.tight}px"><div style="display:flex;align-items:center;gap:${S.inner}px"><span style="${F("factValue")}color:${C.ink}">${rich(it.value, C.accent)}</span>${it.chip ? `<span style="${F("micro", caps)}color:${C.muted};background:${C.chipFill};border-radius:${R.max}px;padding:${S.tight / 2}px ${S.tight}px">${esc(it.chip)}</span>` : ""}${it.logo ? `<span style="margin-left:auto;height:${spec.logoHeight}px;display:flex">${img(it.logo, `height:${spec.logoHeight}px`)}</span>` : ""}</div><div style="${F("body")}color:${C.muted}">${rich(it.body, C.accent)}</div></div>`).join(""), `justify-content:space-between;gap:${S.block}px;height:100%`),
    /** A chart from the data-viz library. */
    chart: (b) => {
      if (!ctx.charts) throw new Error("blocks chart needs brand.charts (data-viz references)");
      const ref0 = ctx.charts.refs[b.reference];
      if (!ref0) throw new Error(`No chart reference "${b.reference}"`);
      const ref = { ...ref0, ...(b.layout ? { layout: { ...ref0.layout, ...b.layout } } : {}), ...(b.typography ? { typography: { ...ref0.typography, ...b.typography } } : {}) };
      const cctx = chartContext({ color, typo, dataviz: ctx.charts.dataviz, foundations: ctx.foundations });
      Object.assign(cctx, { background: C.background });
      const svg = renderChart(ref, b.data ?? null, cctx).replace(/<svg ([^>]*?)width="[\d.]+" height="[\d.]+"/, '<svg $1width="100%" height="100%" preserveAspectRatio="xMidYMid meet"');
      const head = b.title ? (b.titleStyle === "lead" ? `<div style="${F("lead")}color:${C.muted}">${rich(b.title, C.accent)}</div>` : label(b.title, C.accent, "labelLarge")) : "";
      return `<div style="display:flex;flex-direction:column;gap:${S.inner}px;height:100%">${head}<div style="flex:1;min-height:0">${svg}</div></div>`;
    },
    /** Image with optional caption chip on its lower-left edge. */
    image: (b) => `<div style="position:relative;height:100%;border-radius:${R.card}px;overflow:hidden;background:${C.card}">${b.src ? img(b.src, "width:100%;height:100%;object-fit:cover;max-width:none;max-height:none") : `<div style="height:100%;display:flex;align-items:center;justify-content:center;${F("label", caps)}color:${C.faint}">Image</div>`}${b.caption ? `<span style="position:absolute;left:${S.inner}px;bottom:${S.inner}px;background:${C.accentFill};color:${C.onAccent};${F("labelLarge", caps)}padding:${S.tight}px ${S.inner}px;border-radius:${R.small}px">${esc(b.caption)}</span>` : ""}</div>`,
    /** Logo tiles in a grid, with optional title and note. */
    logoGrid: (b) => `<div style="display:flex;flex-direction:column;gap:${S.inner}px">${label(b.title, C.accent, "labelLarge")}<div style="display:grid;grid-template-columns:repeat(${b.columns ?? 3},minmax(0,1fr));gap:${S.inner}px">${(b.logos ?? []).map((l) => `<div style="height:${spec.logoTile}px;border:${B.thin}px solid ${C.cardBorder};border-radius:${R.small * 2}px;background:${C.card};display:flex;align-items:center;justify-content:center;padding:${S.inner}px">${l.file ? img(l.file, `max-height:${spec.logoHeight}px`) : `<span style="${F("small")}color:${C.muted}">${esc(l.name)}</span>`}</div>`).join("")}</div>${b.note ? `<div style="${F("small")}color:${C.muted};margin-top:${S.noteGap - S.inner}px">${rich(b.note, C.accent)}</div>` : ""}</div>`,
    /** Small icon cards in a grid (e.g. "four ways in"). */
    miniCards: (b) => `<div style="display:flex;flex-direction:column;gap:${S.inner}px">${label(b.title, C.accent, "labelLarge")}<div style="display:grid;grid-template-columns:repeat(${b.columns ?? 2},minmax(0,1fr));gap:${S.inner}px">${(b.items ?? []).map((it) => `<div style="display:flex;gap:${S.chipGap}px;align-items:flex-start;background:${C.card};border:${B.thin}px solid ${C.cardBorder};border-radius:${R.small * 2}px;padding:${S.miniPad}px">${iconTile(it.icon)}<div><div style="${F("miniTitle")}color:${C.ink}">${rich(it.title, C.accent)}</div><div style="${F("small")}color:${C.muted}">${rich(it.body, C.accent)}</div></div></div>`).join("")}</div></div>`,
    /** Big value + statement, then a segmented bar showing the guaranteed share; side note. */
    bigNumber: (b) => {
      const segs = b.segments;
      let bar = "";
      if (segs) {
        const cells = Array.from({ length: segs.count }, (_, i) => `<div style="flex:1;height:${spec.segmentHeight}px;border-radius:${R.small * 2}px;background:${i < segs.filled ? C.positive : C.segmentEmpty}"></div>`).join("");
        bar = `<div style="border-top:${B.thin}px solid ${C.line};padding-top:${S.block}px;display:flex;flex-direction:column;gap:${S.inner}px">
          <div><div style="${F("segValue")}color:${C.positive}">${rich(segs.filledLabel, C.accent)}</div><div style="${F("small")}color:${C.muted}">${rich(segs.filledSub, C.accent)}</div></div>
          <div style="display:flex;gap:${S.tight}px">${cells}</div>
          <div style="text-align:right"><span style="${F("segValue")}color:${C.ink}">${rich(segs.totalLabel, C.accent)}</span> <span style="${F("small")}color:${C.muted}">${rich(segs.totalSub, C.accent)}</span></div></div>`;
      }
      return card(`<div style="display:flex;align-items:center;gap:${S.block}px"><span style="${F("heroValue")}color:${C.ink}">${rich(b.value, C.accent)}</span><div><div style="${F("cardTitle")}color:${C.ink}">${rich(b.title, C.accent)}</div><div style="${F("body")}color:${C.muted}">${rich(b.subtitle, C.accent)}</div></div></div>${bar}`, "height:100%;justify-content:space-between");
    },
    /** Side note card: icon, label, statement, optional quote at the bottom. */
    note: (b) => card(`${iconTile(b.icon)}${label(b.label, C.info, "noteLabel")}<div style="${F("cardTitle")}color:${C.ink}">${rich(b.text, C.accent)}</div>${b.quote ? `<div style="margin-top:auto;padding-top:${S.block}px;border-top:${B.thin}px solid ${C.line};${F("noteQuote")}color:${C.positive}">${rich(b.quote, C.accent)}</div>` : ""}`, "height:100%"),
    /** Two text callouts side by side (e.g. how it was served vs how it must be served). */
    callouts: (b) => `<div style="display:grid;grid-template-columns:repeat(${(b.items ?? []).length},minmax(0,1fr));gap:${S.calloutsGap}px">${(b.items ?? []).map((it) => `<div style="display:flex;gap:${S.inner + S.tight}px;align-items:center;background:${it.emphasis ? C.calloutEmphasis : C.card};border:${B.thin}px solid ${C.cardBorder};border-radius:${R.card}px;padding:${S.calloutPad}px">${iconTile(it.icon)}<div>${label(it.label, it.emphasis ? C.info : C.muted, "labelLarge")}<div style="${F("bodyStrong")}color:${C.ink}">${rich(it.text, C.info, 600)}</div></div></div>`).join("")}</div>`,
    /** Panel: a grid of small cells with a few filled (e.g. pilots that scaled). */
    dotGrid: (b) => card(`${label(b.title, C.muted, "labelLarge")}<div style="display:grid;grid-template-columns:repeat(${b.columns},1fr);gap:${S.tight}px">${Array.from({ length: b.columns * b.rows }, (_, i) => `<div style="height:${spec.dotCell}px;border-radius:${R.small}px;${(b.filled ?? []).includes(i) ? `background:${C.positive}` : `border:${B.thin}px dashed ${C.dotBorder}`}"></div>`).join("")}</div><div style="${F("small")}color:${C.muted}">${rich(b.caption, C.positive, 700)}</div>`, "height:100%"),
    /** Panel: stacked chips with icons. */
    chipList: (b) => card(`${label(b.title, C.muted, "labelLarge")}${(b.items ?? []).map((it) => `<div style="display:flex;align-items:center;gap:${S.chipGap}px;background:${C.logoTile};border:${B.thin}px solid ${C.cardBorder};border-radius:${R.small * 2}px;padding:${S.chipPadY}px ${S.chipPadX}px">${iconTile(it.icon)}<span style="${F("miniTitle")}color:${C.ink}">${rich(it.label, C.accent)}</span></div>`).join("")}`, "height:100%"),
    /** Panel: one stacked bar with labelled parts; the big part is called out. */
    costStack: (b) => {
      const tot = (b.segments ?? []).reduce((a, s) => a + s.value, 0) || 1;
      const toneCol = (t) => (t === "red" ? C.red : t === "accent" ? C.accent : C.faint);
      const bar = (b.segments ?? []).map((s) => `<div style="flex:${s.value};background:${toneCol(s.tone)}"></div>`).join("");
      const labels = (b.segments ?? []).map((s) => `<div style="flex:${s.value};display:flex;flex-direction:column;justify-content:center;min-height:0">${s.big ? `<div style="${F("costBig")}color:${toneCol(s.tone)}">${rich(s.big, C.accent)}</div>` : ""}<div style="${F(s.big ? "small" : "small")}color:${C.muted}">${rich(s.label, C.accent)}</div></div>`).join("");
      return card(`${label(b.title, C.muted, "labelLarge")}<div style="flex:1;display:flex;gap:${S.inner}px;min-height:0"><div style="width:${spec.stackWidth}px;display:flex;flex-direction:column;gap:${B.thin}px;border-radius:${R.small}px;overflow:hidden">${bar}</div><div style="flex:1;display:flex;flex-direction:column;gap:${S.tight}px">${labels}</div></div>`, `height:100%;--t:${tot}`);
    },
    /** Numbered text points in columns (01 title / body). */
    points: (b) => `<div style="display:grid;grid-template-columns:repeat(${(b.items ?? []).length},minmax(0,1fr));gap:${S.pointsGap}px">${(b.items ?? []).map((it, i) => `<div style="display:flex;flex-direction:column;gap:${S.tight}px"><span style="${F("cardNumber")}color:${C.accent}">${String(i + 1).padStart(2, "0")}</span><div style="${F("cardTitle")}color:${C.ink}">${rich(it.title, C.accent)}</div><div style="${F("body")}color:${C.muted}">${rich(it.body, C.accent)}</div></div>`).join("")}</div>`,
  };

  const rowHtml = (row) => {
    const cols = row.columns ?? [];
    const tpl = cols.map((c) => (typeof c.width === "number" && c.width > 20 ? `${c.width}px` : `minmax(0,${c.width ?? 1}fr)`)).join(" ");
    const h = row.height === "fill" ? "flex:1;min-height:0;" : typeof row.height === "number" ? `height:${row.height}px;flex:none;` : "flex:none;";
    const one = (b) => {
      const fn = blocks[b?.type];
      if (!fn) throw new Error(`Unknown block type "${b?.type}"`);
      return fn(b);
    };
    return `<div style="${h}display:grid;grid-template-columns:${tpl};gap:${S.column}px;align-items:stretch">${cols.map((c) => {
      const inner = c.blocks
        ? c.blocks.map((b) => `<div style="${b.grow ? "flex:1;min-height:0;" : "flex:none;"}display:flex;flex-direction:column">${one(b)}</div>`).join("")
        : one(c.block);
      return `<div style="min-width:0;min-height:0;display:flex;flex-direction:column;gap:${S.stack}px${c.align === "center" ? ";justify-content:center" : ""}">${inner}</div>`;
    }).join("")}</div>`;
  };

  return `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:${S.row}px">${rows.map(rowHtml).join("")}${footnote ? `<div style="margin-top:auto;${F("footnote")}color:${C.faint}">${rich(footnote, C.accent)}</div>` : ""}</div>`;
}

/** Merge per-block content (content.blocks[id]) into the template's rows. */
export function mergeBlocks(rows, overrides = {}) {
  const m = (b) => (b?.id && overrides[b.id] ? { ...b, ...overrides[b.id] } : b);
  return rows.map((r) => ({ ...r, columns: (r.columns ?? []).map((c) => (c.blocks ? { ...c, blocks: c.blocks.map(m) } : { ...c, block: m(c.block) })) }));
}
