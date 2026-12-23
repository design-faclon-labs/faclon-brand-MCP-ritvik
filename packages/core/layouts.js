// Layout helpers shared by the website and the MCP.
// Surfaces tie a background to its text colours and the correct logo version
// (dark surface -> white logo, light surface -> Brand-colour logo).
import { chartContext, renderChart } from "./charts.js";
import { fitArchitecture } from "./architecture.js";
import { blocksBody, mergeBlocks } from "./blocks.js";
import { productsIn, productSvg } from "./products.js";
import { renderIllustration } from "./illustrations.js";
import { resolveColor, typeStyles, fontStack, resolveTokens, foundationTokens } from "./index.js";
import qrcodeLib from "qrcode-generator";

const qrcode = qrcodeLib.default ?? qrcodeLib;

/** QR code as SVG <path> data in module units (size = module count). */
export function qrPath(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
  return { d, n };
}

/** Surfaces with every colour resolved and the logo version + colour attached. */
export function resolveSurfaces(layouts, color, logo) {
  return layouts.general.surfaces.map((s) => {
    const v = logo.logo.variants.find((x) => x.id === s.logo);
    if (!v) throw new Error(`surface "${s.id}": no logo version "${s.logo}" in logo.json`);
    const hex = (ref) => resolveColor(color, ref).hex;
    return {
      ...s,
      hex: { background: hex(s.background), text: hex(s.text), muted: hex(s.muted), accent: hex(s.accent), highlight: hex(s.highlight ?? s.accent) },
      logoColor: hex(v.color),
      logoLabel: v.label,
    };
  });
}

/** Layouts section with surfaces resolved (what the MCP returns). */
export function resolveLayoutsSection(layouts, color, logo) {
  return { ...layouts, general: { ...layouts.general, surfaces: resolveSurfaces(layouts, color, logo) } };
}

/** Problems with layout data (empty = fine). */
export function validateLayouts(layouts, color, logo) {
  const errs = [];
  try { resolveSurfaces(layouts, color, logo); } catch (e) { errs.push(`layouts: ${e.message}`); }
  const kinds = new Set(layouts.families.flatMap((f) => f.kinds.map((k) => `${f.id}/${k.id}`)));
  for (const t of layouts.templates ?? []) {
    if (!kinds.has(`${t.family}/${t.kind}`)) errs.push(`layout template ${t.id}: unknown family/kind ${t.family}/${t.kind}`);
    if (t.surface && !layouts.general.surfaces.some((s) => s.id === t.surface)) errs.push(`layout template ${t.id}: unknown surface ${t.surface}`);
  }
  return errs;
}

/** Spacing-token lookup for literal gaps/paddings inside renderers (falls back to the token\'s default step). */
const SPACE_DEFAULT = { "space-0": 0, "space-1": 2, "space-2": 4, "space-3": 6, "space-4": 8, "space-5": 12, "space-6": 16, "space-7": 20, "space-8": 24, "space-9": 32, "space-10": 40, "space-11": 48, "space-12": 56 };
const makeSp = (f) => { const m = { ...SPACE_DEFAULT, ...foundationTokens(f) }; return (t) => { if (!(t in m)) throw new Error(`Unknown spacing token "${t}"`); return m[t]; }; };

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Google Fonts link for every family that has a Google source. */
export function fontLink(typo) {
  const fams = Object.values(typo.families).filter((f) => f.source?.includes("fonts.google"));
  if (!fams.length) return "";
  const q = fams.map((f) => `family=${f.name.replace(/ /g, "+")}:wght@${f.weights.join(";")}`).join("&");
  return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${q}&display=swap">`;
}

/** Title text; {phrase} is shown in the highlight colour. */
function titleHtml(t, color) {
  return esc(t).replace(/\{([^}]*)\}/g, (_, x) => `<span style="color:${color}">${x}</span>`).replace(/\\n|\n/g, "<br>");
}

/**
 * Faclon logo, or the Faclon × partner co-brand lockup when a partner is given.
 * partner: { src, srcDark?, name? }. Spacing follows logo.cobrand (fractions of the Faclon logo height H).
 */
export function logoOrLockup(logo, color, colorHex, height, partner, dark, foundations) {
  const [, , vw, vh] = logo.lockup.viewBox.split(" ").map(Number);
  const w = (vw / vh) * height;
  const faclon = logoSvg(logo, colorHex, w.toFixed(1), height.toFixed(2));
  if (!partner?.src) return faclon;
  const cb = logo.cobrand ?? { gapRatio: 0.75, dividerRatio: 0.75, partnerRatio: 0.75, divider: { width: 1, light: "grey-200", dark: "grey-1100" } };
  const dividerColor = resolveColor(color, dark ? cb.divider.dark : cb.divider.light).hex;
  const src = dark && partner.srcDark ? partner.srcDark : partner.src;
  // The gap snaps to the nearest spacing step (the divider and partner heights stay proportional: they are sizes).
  const steps = Object.entries({ ...SPACE_DEFAULT, ...foundationTokens(foundations) }).filter(([k]) => k.startsWith("space-")).map(([, v]) => v);
  const g = steps.reduce((best, v) => (Math.abs(v - cb.gapRatio * height) < Math.abs(best - cb.gapRatio * height) ? v : best), steps[0]);
  return `<span style="display:inline-flex;align-items:center;gap:${g}px;line-height:0">${faclon}` +
    `<span style="width:${typeof cb.divider.width === "number" ? cb.divider.width : 1}px;height:${(cb.dividerRatio * height).toFixed(1)}px;background:${dividerColor}"></span>` +
    `<img src="${esc(src)}" alt="${esc(partner.name ?? "Partner")}" style="height:${(cb.partnerRatio * height).toFixed(1)}px;width:auto;max-width:${(w * 1.2).toFixed(0)}px;object-fit:contain"></span>`;
}

/** "hpe" -> { src, srcDark, name } from the partner library (brand.partners), with public URLs. */
export function resolvePartner(partner, brand) {
  if (!partner || typeof partner !== "string") return partner;
  const p = (brand.partners?.partners ?? []).find((x) => x.id === partner.toLowerCase() || x.name.toLowerCase() === partner.toLowerCase());
  if (!p) throw new Error(`Unknown partner "${partner}". Use list_partner_logos.`);
  const base = (brand.assetBase ?? "").replace(/\/$/, "");
  const u = (f) => (f ? `${base}/${f.replace(/^brand\/assets\//, "brand-assets/")}` : undefined);
  return { name: p.name, src: u(p.light) ?? u(p.dark), srcDark: u(p.dark) ?? u(p.light) };
}

/** Logo lockup as inline SVG in one colour. */
function logoSvg(logo, color, width, height) {
  const a = logo.lockup;
  return `<svg width="${width}" height="${height}" viewBox="${a.viewBox}" fill="none" xmlns="http://www.w3.org/2000/svg">${a.paths.map((d) => `<path d="${d}" fill="${color}"/>`).join("")}</svg>`;
}

/**
 * One deck slide as an HTML fragment (1920 x 1080), built from the deck master:
 * logo top-right on the 50 px frame, title on the 70 px content margin, body in the content area.
 * content: { title, highlight?, body? (HTML) }  options: { surface?, showGrid? }
 */
export function renderSlide(layouts, template, content, brand, options = {}) {
  // Swap foundation token names (space-*, radius-*, border-width-*) for their current values.
  layouts = resolveTokens(layouts, brand.foundations);
  template = template ? resolveTokens(template, brand.foundations) : template;
  brand = { ...brand, logo: resolveTokens(brand.logo, brand.foundations) };
  if (content?.partner) content = { ...content, partner: resolvePartner(content.partner, brand) };
  if (template?.renderer === "clients") return renderClients(layouts, template, content, brand, options);
  if (template?.renderer === "cover") return renderCover(layouts, template, content, brand, options);
  if (template?.renderer === "team") return renderTeam(layouts, template, content, brand, options);
  if (template?.renderer === "blocks") return renderBlocks(layouts, template, content, brand, options);
  if (template?.renderer === "product-stack") return renderProductStack(layouts, template, content, brand, options);
  if (template?.renderer === "architecture") return renderArchitectureTemplate(layouts, template, content, brand, options);
  if (template?.renderer === "data-points") return renderDataPoints(layouts, template, content, brand, options);
  if (template?.renderer === "document") return renderDocPage(layouts, template, content, brand, options);
  const { color, typo, logo } = brand;
  const deck = layouts.families.find((f) => f.id === "deck");
  const M = deck.master, W = deck.page.width, H = deck.page.height;
  const surfaces = resolveSurfaces(layouts, color, logo);
  const sf = surfaces.find((s) => s.id === (options.surface ?? template?.surface ?? "light")) ?? surfaces[0];
  const st = typeStyles(typo).find((x) => x.name === M.title.style);
  if (!st) throw new Error(`deck title style "${M.title.style}" not in the type scale`);
  const titleFont = fontStack(typo, st.family);
  const bodyFamily = typo.groups.find((g) => g.id === "body")?.family;
  const bodyFont = bodyFamily ? fontStack(typo, bodyFamily) : titleFont;
  const c = content ?? template?.sample ?? M.sample ?? {};
  const g = M.grid, cm = g.outerMargin;
  const titleTop = M.title.y, bodyTop = titleTop + st.lineHeight * M.title.maxLines + M.content.gapBelowTitle;
  const grid = options.showGrid
    ? `<div style="position:absolute;inset:${g.outerMargin}px;outline:1px solid rgba(255,0,0,.35);background:rgba(255,0,0,.04);pointer-events:none"></div>`
    : "";
  return `<div class="fl-slide" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${sf.hex.background};font-family:${esc(bodyFont)};color:${sf.hex.text}">${grid}<div style="position:absolute;top:${M.logo.offsetTop}px;right:${M.logo.offsetRight}px;line-height:0">${logoOrLockup(logo, color, sf.logoColor, M.logo.height, c.partner, sf.id === "dark", brand.foundations)}</div><h1 style="position:absolute;left:${M.title.x}px;top:${titleTop}px;width:${M.title.maxWidth}px;margin:0;font-family:${esc(titleFont)};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight};letter-spacing:0;color:${sf.hex.text};text-align:${M.title.align}">${titleHtml(c.title ?? "", sf.hex.highlight)}${c.highlight ? `<span style="color:${sf.hex.highlight}">${esc(c.highlight)}</span>` : ""}</h1>${c.body ? `<div class="fl-slide-body" style="position:absolute;left:${cm}px;right:${cm}px;top:${bodyTop}px;bottom:${cm}px;overflow:hidden">${c.body}</div>` : ""}</div>`;
}

/** Full HTML document with one or more slides, ready to open or print. */
export function renderDeckHtml(layouts, slides, brand, title = "Deck") {
  const deck = layouts.families.find((f) => f.id === "deck");
  const body = slides.map((s) => renderSlide(layouts, s.template, s.content, brand, s.options)).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${fontLink(brand.typo)}<style>@page{size:${deck.page.width}px ${deck.page.height}px;margin:0}body{margin:0;background:#888}.fl-slide{margin:0 auto 24px;break-after:page}@media print{body{background:none}.fl-slide{margin:0}}</style></head><body>${body}</body></html>`;
}

/** Cover slide: dark layout, blurred Brand glows, fixed grid lines + markers + Accent square, chip, title, subtitle, footer. */
export function renderCover(layouts, template, content, brand, options = {}) {
  const { color, typo, logo, foundations } = brand;
  const deck = layouts.families.find((f) => f.id === "deck");
  const M = deck.master, W = deck.page.width, H = deck.page.height, C = template.cover;
  const hex = (ref) => resolveColor(color, ref).hex;
  const surfaces = resolveSurfaces(layouts, color, logo);
  const sf = surfaces.find((s) => s.id === (template.surface ?? "dark"));
  const styles = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x]));
  const font = (name) => {
    const st = styles[name];
    if (!st) throw new Error(`cover type style "${name}" not in the type scale`);
    return `font-family:${esc(fontStack(typo, st.family))};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight}`;
  };
  const c = { ...(template.sample ?? {}), ...(content ?? {}) };
  const chip = c.chip ?? c.client;
  const parts = [];
  // Globe (vector, colour roles), behind the text.
  const G = C.globe, il = brand.illustrations;
  if (G && il?.geometry?.[G.id]) {
    const item = il.items.find((x) => x.id === G.id);
    parts.push(`<div style="position:absolute;left:${G.x}px;top:${G.y}px;width:${G.width}px;line-height:0">${renderIllustration(item, il.geometry[G.id], G.variant, color, { width: G.width })}</div>`);
  }
  parts.push(`<div style="position:absolute;top:${M.logo.offsetTop}px;right:${M.logo.offsetRight}px;line-height:0">${logoOrLockup(logo, color, sf.logoColor, M.logo.height, c.partner, true, foundations)}</div>`);
  // Chip, title, subtitle stacked from the top.
  const ch = C.chip, T = C.title, S = C.subtitle;
  parts.push(`<div style="position:absolute;left:${C.x}px;top:${C.top}px;display:flex;flex-direction:column;align-items:flex-start">
    ${chip ? `<div style="padding:${ch.padY}px ${ch.padX}px;border-radius:${ch.radius}px;background:${hex(ch.background)};color:${hex(ch.text)};${font(ch.style)};letter-spacing:${ch.tracking}em;text-transform:uppercase;margin-bottom:${C.chipToTitle}px">${esc(chip)}</div>` : ""}
    <h1 style="margin:0;width:${T.maxWidth}px;${font(T.style)};color:${hex(T.color)}">${titleHtml(c.title ?? "", hex(T.highlight))}</h1>
    ${c.subtitle ? `<p style="margin:${C.titleToSubtitle}px 0 0;width:${S.maxWidth}px;${font(S.style)};color:${hex(S.color)}">${esc(c.subtitle)}</p>` : ""}
  </div>`);
  // Proof line.
  if (c.stat) {
    const P = C.stat;
    parts.push(`<div style="position:absolute;left:${C.x}px;top:${P.y}px;display:flex;gap:${P.columnGap / 2}px;align-items:stretch">
      <div style="width:${P.leadWidth}px;${font(P.leadStyle)};color:${hex(P.leadColor)};text-transform:uppercase;letter-spacing:${P.tracking}em">${titleHtml(c.stat.lead ?? "", hex(P.highlight))}</div>
      <div style="width:${P.dividerWidth}px;background:${hex(P.divider)}"></div>
      <div style="padding-left:${P.columnGap / 2}px"><div style="${font(P.titleStyle)};color:${hex(P.color)}">${esc(c.stat.title ?? "")}</div><div style="${font(P.detailStyle)};color:${hex(P.color)}">${esc(c.stat.detail ?? "")}</div></div>
    </div>`);
  }
  // Contact card (outlined dark card).
  if (c.contact) {
    const K = C.contact;
    parts.push(`<div style="position:absolute;left:${K.x}px;top:${K.y}px;width:${K.w}px;box-sizing:border-box;background:${hex(K.background)};border:${K.borderWidth}px solid ${hex(K.border)};border-radius:${K.radius}px;padding:${K.pad}px;display:flex;flex-direction:column;gap:${K.gap}px">
      <div style="${font(K.companyStyle)};text-transform:uppercase;letter-spacing:${K.tracking}em"><span style="color:${hex(K.companyColor)}">${esc(c.contact.company ?? "")}</span>${c.contact.regions ? `<span style="color:${hex(K.regionsColor)}"> | ${esc(c.contact.regions)}</span>` : ""}</div>
      <div style="${font(K.lineStyle)};color:${hex(K.lineColor)}">${(c.contact.lines ?? []).map(esc).join("<br>")}</div>
    </div>`);
  }
  if (c.footer) {
    const F = C.footer;
    parts.push(`<p style="position:absolute;right:${F.right}px;bottom:${F.bottom}px;margin:0;${font(F.style)};color:${hex(F.color)}">${esc(c.footer)}</p>`);
  }
  if (options.showGrid)
    parts.push(`<div style="position:absolute;inset:${M.grid.outerMargin}px;outline:1px solid rgba(255,0,0,.5)"></div>`);
  return `<div class="fl-slide" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${sf.hex.background};color:${sf.hex.text}">${parts.join("")}</div>`;
}

const USER_ICON = (c) => `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;

/** Team slide: deck master title + logo, 4 x 2 people grid, partner-logo cell, key numbers, globe with pins. */
export function renderTeam(layouts, template, content, brand, options = {}) {
  const sp = makeSp(brand.foundations);
  const { color, typo } = brand;
  const deck = layouts.families.find((f) => f.id === "deck");
  const M = deck.master, T = template.team;
  const hex = (ref) => resolveColor(color, ref).hex;
  const styles = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x]));
  const font = (name) => {
    const st = styles[name];
    if (!st) throw new Error(`team type style "${name}" not in the type scale`);
    return `font-family:${esc(fontStack(typo, st.family))};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight}`;
  };
  const c = { ...(template.sample ?? {}), ...(content ?? {}) };
  // Start from the generic slide (background, logo, title) and add the team zones.
  const base = renderSlide(layouts, null, { title: c.title, partner: c.partner }, brand, { surface: template.surface, showGrid: options.showGrid });
  const parts = [];
  const G = T.grid;
  const members = (c.members ?? []).slice(0, G.cols * G.rows - 1); // last cell = partner logos
  members.forEach((m, i) => {
    const col = i % G.cols, row = Math.floor(i / G.cols);
    const x = G.x + col * (G.cardW + G.gapX), y = G.y + row * (G.cardH + G.gapY);
    const pp = T.photoPlaceholder;
    const person = m.person ? (brand.people?.people ?? []).find((x) => x.id === m.person) : null;
    if (person) m = { ...m, name: m.name ?? person.name, role: m.role ?? person.role ?? "", photo: m.photo ?? (brand.assetBase !== undefined ? `${brand.assetBase}/${(person.cutout ?? person.photo).replace(/^brand\/assets\//, "brand-assets/")}` : person.cutout ?? person.photo) };
    const photo = m.photo
      ? `<img src="${esc(m.photo)}" alt="${esc(m.name)}" style="width:100%;height:100%;object-fit:cover;display:block">`
      : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center">${USER_ICON(hex(pp.icon))}</div>`;
    const logos = (m.logos ?? []).map((u) => `<img src="${esc(u)}" alt="" style="height:${T.logos.height}px;width:auto">`).join("");
    parts.push(
      `<div style="position:absolute;left:${x}px;top:${y}px;width:${G.cardW}px;height:${G.cardH}px;display:flex;gap:${G.textGap}px">` +
        `<div style="flex:none;width:${G.photoW}px;height:${G.cardH}px;border-radius:${G.radius}px;overflow:hidden;background:${hex(pp.background)}">${photo}</div>` +
        `<div style="min-width:0;display:flex;flex-direction:column;gap:${sp("space-3")}px">` +
          `<div style="${font(T.name.style)};color:${hex(T.name.color)};${T.name.uppercase ? "text-transform:uppercase;" : ""}">${esc(m.name ?? "")}</div>` +
          `<div style="${font(T.role.style)};color:${hex(T.role.color)}">${esc(m.role ?? "")}</div>` +
          (m.details ? `<div style="${font(T.details.style)};color:${hex(T.details.color)}">${esc(m.details).replace(/\\n|\n/g, "<br>")}</div>` : "") +
          (logos ? `<div style="display:flex;flex-wrap:wrap;gap:${T.logos.gap}px;align-items:center;margin-top:${sp("space-2")}px">${logos}</div>` : "") +
        `</div></div>`
    );
  });
  // Last grid cell: partner / alumni logos.
  const P = T.partnerCard;
  const plogos = c.partnerLogos ?? [];
  parts.push(
    `<div style="position:absolute;left:${P.x}px;top:${P.y}px;width:${P.w}px;height:${P.h}px;box-sizing:border-box;border:${P.borderWidth}px solid ${hex(P.border)};border-radius:${P.radius}px;background:${hex(P.background)};display:flex;flex-wrap:wrap;gap:${P.gap}px;align-items:center;justify-content:center;padding:${sp("space-7")}px">` +
      (plogos.length
        ? plogos.map((u) => `<img src="${esc(u)}" alt="" style="height:${P.logoHeight}px;width:auto">`).join("")
        : `<span style="${font(T.details.style)};color:${hex(T.details.color)}">Partner &amp; alumni logos</span>`) +
      `</div>`
  );
  // Key numbers.
  const S = T.stats;
  (c.stats ?? []).slice(0, 4).forEach((st, i) => {
    const x = S.x + (i % S.cols) * (S.boxW + S.gapX), y = S.y + Math.floor(i / S.cols) * (S.boxH + S.gapY);
    parts.push(
      `<div style="position:absolute;left:${x}px;top:${y}px;width:${S.boxW}px;height:${S.boxH}px;box-sizing:border-box;padding:${S.pad}px;border:${S.borderWidth}px solid ${hex(S.border)};border-radius:${S.radius}px;background:${hex(S.background)}${Math.round(S.backgroundOpacity * 255).toString(16).padStart(2, "0")}">` +
        `<div style="${font(S.value.style)};color:${hex(S.value.color)}">${esc(st.value)}</div>` +
        `<div style="${font(S.label.style)};color:${hex(S.label.color)};margin-top:${sp("space-2")}px">${esc(st.label)}</div></div>`
    );
  });
  // Presence map from the Illustration library (dotted world + office pins), coloured from roles.
  const MP = T.map, il = brand.illustrations, item = il?.items?.find((x) => x.id === MP.illustration);
  if (c.map) {
    parts.push(`<img src="${esc(c.map)}" alt="" style="position:absolute;left:${MP.x}px;top:${MP.y}px;width:${MP.w}px;height:${MP.h}px;object-fit:contain">`);
  } else if (item && il.geometry?.[item.id]) {
    // Content pins keep the illustration's positions, in order; labels and HQ come from the content.
    const pins = (c.pins ?? item.pins ?? []).slice(0, (item.pins ?? []).length).map((p, k) => ({ ...item.pins[k], label: p.label ?? item.pins[k].label, hq: p.hq ?? false }));
    parts.push(`<div style="position:absolute;left:${MP.x}px;top:${MP.y}px;width:${MP.w}px;line-height:0">${renderIllustration(item, il.geometry[item.id], MP.variant ?? "light", color, { typo, foundations: brand.foundations, width: MP.w, pins })}</div>`);
  }
  return base.replace(/<\/div>$/, parts.join("") + "</div>");
}

// ---------------- A4 documents (reports) ----------------

/** One A4 report page (740 x 1047) from the document master and a report template. */
export function renderDocPage(layouts, template, content, brand, options = {}) {
  const sp = makeSp(brand.foundations);
  layouts = resolveTokens(layouts, brand.foundations);
  template = resolveTokens(template, brand.foundations);
  const logo = resolveTokens(brand.logo, brand.foundations);
  const { color, typo } = brand;
  if (content?.partner) content = { ...content, partner: resolvePartner(content.partner, brand) };
  const fam = layouts.families.find((f) => f.id === "document");
  const M = fam.master, W = fam.page.width, H = fam.page.height, m = M.margin;
  const hex = (ref) => resolveColor(color, ref).hex;
  const styles = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x]));
  const f = (spec, extra = "") => {
    const st = styles[spec.style];
    if (!st) throw new Error(`document type style "${spec.style}" not in the type scale`);
    return `font-family:${esc(fontStack(typo, st.family))};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight};${spec.uppercase ? "text-transform:uppercase;" : ""}${spec.tracking ? `letter-spacing:${spec.tracking}px;` : ""}${extra}`;
  };
  const col = (spec, alt) => `color:${hex(alt ?? spec.color)};`;
  const c = { ...(template.sample ?? {}), ...(content ?? {}) };
  const dark = template.surface === "dark";
  const D = M.dark;
  const bg = dark ? hex(D.background) : hex("grey-0");
  const white = hex(D.text);
  const rgba = (h, o) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${o})`; };
  const lg = (h, colr) => logoOrLockup(logo, color, colr, h, c.partner, dark, brand.foundations);
  const page = c.page ?? "";
  const footerText = c.footer ?? M.footerDefault;
  const parts = [];

  const header = (labelColor, ruleColor, withLogo) =>
    `<div style="position:absolute;left:${m}px;right:${m}px;top:${m}px;height:${M.header.height}px;box-sizing:border-box;border-bottom:${M.borderWidth}px solid ${ruleColor};display:flex;justify-content:space-between;align-items:flex-start">` +
    `<span style="${f(M.header.label)}color:${labelColor}">${esc(c.header ?? "")}</span>` +
    (withLogo ? `<span style="line-height:0">${lg(M.header.logo.height, hex(M.header.logo.color))}</span>` : "") + `</div>`;
  const footer = (textColor, pageColor, ruleColor) =>
    `<div style="position:absolute;left:${m}px;right:${m}px;top:${M.footer.top + 13}px;border-top:${M.borderWidth}px solid ${ruleColor};padding-top:${sp("space-5")}px;display:flex;justify-content:space-between">` +
    `<span style="${f(M.footer.text)}color:${textColor}">${esc(footerText)}</span><span style="${f(M.footer.page)}color:${pageColor}">${esc(page)}</span></div>`;

  if (template.page === "cover") {
    parts.push(`<div style="position:absolute;left:57px;top:56px;line-height:0">${lg(32, white)}</div>`);
    if (c.label) parts.push(`<div style="position:absolute;right:57px;top:66px;${f({ style: "body-xsmall-bold", uppercase: true, tracking: 1.2 })}color:${hex(D.softer)}">${esc(c.label)}</div>`);
    const meta = (c.meta ?? []).slice(0, 3).map((x) =>
      `<div style="width:193px;display:flex;flex-direction:column;gap:${sp("space-1")}px"><span style="${f({ style: "body-xsmall-bold", uppercase: true, tracking: 1 })}color:${hex(D.accent)}">${esc(x.label)}</span><span style="${f({ style: "body-xsmall-regular" })}color:${hex(D.soft)}">${esc(x.value)}</span></div>`).join("");
    parts.push(
      `<div style="position:absolute;left:57px;right:57px;bottom:65px;display:flex;flex-direction:column">` +
        `<div style="display:flex;flex-direction:column;gap:${sp("space-4")}px;margin-bottom:${sp("space-9")}px">` +
          (c.eyebrow ? `<div style="${f({ style: "body-small-bold", uppercase: true, tracking: 2.2 })}color:${hex(D.accent)}">${esc(c.eyebrow)}</div>` : "") +
          `<div style="${f({ style: "display-medium-semibold" })}color:${white}">${esc(c.title ?? "").replace(/\\n|\n/g, "<br>")}</div>` +
          (c.subtitle ? `<div style="${f({ style: "body-large-semibold" })}color:${hex(D.soft)}">${esc(c.subtitle)}</div>` : "") +
        `</div>` +
        (meta ? `<div style="border-top:${M.borderWidth}px solid ${rgba(white, 0.18)};padding-top:${M.dark.metaPad}px;display:flex;gap:${M.dark.metaGap}px">${meta}</div>` : "") +
      `</div>`);
    if (c.note) parts.push(`<div style="position:absolute;right:57px;bottom:34px;${f({ style: "body-xsmall-semibold", tracking: 0.5 })}color:${rgba(white, 0.5)}">${esc(c.note)}</div>`);
  } else if (template.page === "back-cover" || template.page === "end") {
    const E = template.end;
    parts.push(`<div style="position:absolute;left:57px;top:56px;line-height:0">${lg(32, white)}</div>`);
    const R = E.row;
    const icon = (name) => {
      const node = E.icons[name];
      if (!node) return "";
      return `<svg width="${R.iconSize}" height="${R.iconSize}" viewBox="0 0 24 24" fill="none" stroke="${hex(R.color)}" stroke-width="${R.iconStroke ?? M.iconStroke ?? 2}" stroke-linecap="round" stroke-linejoin="round" style="flex:none">${node.map(([tag, a]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/>`).join("")}</svg>`;
    };
    const sep = `<span style="width:1px;align-self:stretch;margin:${sp("space-1")}px 0;background:${rgba(white, R.separatorOpacity)}"></span>`;
    const rows = (c.contacts ?? []).map((row) =>
      `<div style="display:flex;align-items:center;gap:${sp("space-5")}px">${icon(row.icon)}<div style="display:flex;align-items:center;gap:${sp("space-5")}px;flex-wrap:wrap;${f({ style: row.strong ? R.strongStyle : R.style })}color:${hex(R.color)}">${(row.items ?? []).map((t) => `<span>${esc(t)}</span>`).join(sep)}</div></div>`).join("");
    const Q = E.qr;
    let qrHtml = "";
    if (c.qr?.url) {
      const { d, n } = qrPath(c.qr.url);
      // With a caption, the card takes the caption's width (width:0 + min-width:100% keeps it out of the intrinsic size).
      const fit = Q.matchCaptionWidth && c.qr.caption;
      const card = `<div style="${fit ? "width:0;min-width:100%;box-sizing:border-box;" : ""}background:${hex(Q.background)};border-radius:${Q.radius}px;padding:${Q.pad}px;line-height:0"><svg ${fit ? 'width="100%" height="auto" style="display:block;aspect-ratio:1"' : `width="${Q.size}" height="${Q.size}"`} viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path d="${d}" fill="${hex(Q.dark)}"/></svg></div>`;
      qrHtml =
        `<div style="display:${fit ? "inline-flex" : "flex"};flex-direction:column;align-items:${fit ? "stretch" : "center"};gap:${sp("space-4")}px;flex:none">` +
          card +
          (c.qr.caption ? `<span style="white-space:nowrap;text-align:center;${f(Q.caption)}color:${hex(Q.caption.color)}">${esc(c.qr.caption)}</span>` : "") +
        `</div>`;
    }
    parts.push(`<div style="position:absolute;left:57px;right:57px;bottom:65px;display:flex;justify-content:space-between;align-items:flex-end;gap:${sp("space-8")}px"><div style="display:flex;flex-direction:column;gap:${R.gap}px">${rows}</div>${qrHtml}</div>`);
  } else if (template.page === "divider") {
    const DH = M.dividerHeader ?? { top: 32, rule: 58, label: M.header.label, opacity: 0.45 };
    parts.push(`<div style="position:absolute;left:${m}px;right:${m}px;top:${DH.top}px;height:${DH.rule - DH.top + 1}px;box-sizing:border-box;border-bottom:${M.borderWidth}px solid ${rgba(white, D.ruleOpacity)}"><span style="display:block;${f(DH.label)}color:${rgba(white, DH.opacity)}">${esc(c.header ?? "")}</span></div>`);
    const items = (c.items ?? []).map((x) =>
      `<div style="display:flex;gap:${sp("space-6")}px;align-items:baseline;padding:${M.list.padY}px 0;border-bottom:${M.borderWidth}px solid ${rgba(white, 0.14)}"><span style="width:14px;${f({ style: "body-small-bold" })}color:${hex(D.accent)}">${esc(x.page)}</span><span style="${f({ style: "body-medium-semibold" })}color:${white}">${esc(x.title)}</span></div>`).join("");
    parts.push(
      `<div style="position:absolute;left:59px;width:560px;top:328px;display:flex;flex-direction:column">` +
        `<div style="${f({ style: "body-small-bold", uppercase: true, tracking: 2 })}color:${hex(D.accent)}">${esc(c.part ?? "")}</div>` +
        `<div style="margin:${sp("space-4")}px 0 0 -2px;width:640px;${f({ style: "display-medium-semibold" })}color:${white}">${esc(c.title ?? "")}</div>` +
        `<div style="width:72px;height:3px;background:${hex(D.accent)};margin:${sp("space-8")}px 0 ${sp("space-7")}px"></div>` +
        (c.lead ? `<div style="${f({ style: "body-medium-regular" })}color:${rgba(white, 0.74)}">${esc(c.lead)}</div>` : "") +
        (items ? `<div style="margin-top:${sp("space-9")}px;${f({ style: "body-xsmall-bold", uppercase: true, tracking: 1.3 })}color:${rgba(white, 0.4)};padding-bottom:${sp("space-1")}px;border-bottom:1px solid ${rgba(white, 0.14)}">In this part</div>${items}` : "") +
      `</div>`);
    parts.push(footer(rgba(white, 0.42), rgba(white, 0.8), rgba(white, D.ruleOpacity)));
  } else {
    const rule = hex(M.header.rule);
    parts.push(header(hex(M.header.label.color), rule, true));
    const body = [];
    body.push(`<div style="display:flex;flex-direction:column;gap:${sp("space-1")}px">` +
      // Eyebrow space is always reserved so the title sits at the same position with or without one.
      `<div style="${f(M.eyebrow)}${col(M.eyebrow)}min-height:${styles[M.eyebrow.style].lineHeight}px">${esc(c.eyebrow ?? "")}</div>` +
      `<div style="${f(M.title)}${col(M.title)}">${esc(c.title ?? "")}</div></div>`);
    if (template.page === "contents") {
      const partHtml = (pt) =>
        `<div style="display:flex;flex-direction:column">` +
          `<div style="display:flex;justify-content:space-between;${f({ style: "body-xsmall-bold", uppercase: true, tracking: 1.2 })}color:${hex("brand")}"><span>${esc(pt.number ? `${pt.number} · ${pt.title}` : pt.title)}</span><span style="color:${hex("grey-500")}">${esc(pt.page ?? "")}</span></div>` +
          (pt.items ?? []).map((it) => `<div style="display:flex;gap:${M.list.gap}px;align-items:baseline;padding:${M.list.padY}px 0;border-bottom:${M.borderWidth}px solid ${rule}"><span style="width:22px;${f({ style: "body-xsmall-bold" })}color:${hex("grey-700")}">${esc(it.page)}</span><span style="${f({ style: "body-small-semibold" })}${col(M.title)}">${esc(it.title)}</span></div>`).join("") +
        `</div>`;
      const ps = c.parts ?? [];
      const half = Math.ceil(ps.length / 2);
      body.push(`<div style="display:flex;gap:${sp("space-8")}px;margin-top:${sp("space-5")}px">` +
        [ps.slice(0, half), ps.slice(half)].map((cl) => `<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:${sp("space-6")}px">${cl.map(partHtml).join("")}</div>`).join("") + `</div>`);
      if (c.note) body.push(`<div style="${f({ style: "body-xsmall-regular" })}color:${hex("grey-700")};margin-top:${sp("space-4")}px">${esc(c.note)}</div>`);
    } else {
      if (c.lead) body.push(`<div style="${f(M.lead)}${col(M.lead)}">${esc(c.lead)}</div>`);
      if (c.stats?.length) {
        const S = M.stat;
        body.push(`<div style="display:flex;gap:${S.gap}px">` + c.stats.slice(0, 5).map((x) =>
          `<div style="flex:1;min-width:0;background:${hex(S.background)};border-radius:${S.radius}px;padding:${S.padY}px ${S.padX}px;display:flex;flex-direction:column;gap:${sp("space-1")}px"><span style="${f(S.value)}${col(S.value)}">${esc(x.value)}</span><span style="${f(S.label)}${col(S.label)}">${esc(x.label)}</span></div>`).join("") + `</div>`);
      }
      const h2 = (t) => `<div style="padding-top:${sp("space-2")}px;${f(M.h2)}${col(M.h2)}">${esc(t)}</div>`;
      const colHtml = (cl) =>
        `<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:${sp("space-4")}px">${cl.heading ? h2(cl.heading) : ""}` +
          (cl.paragraphs ?? []).map((p2) => `<p style="margin:0;${f(M.body)}${col(M.body)}">${p2.strong ? `<span style="${f({ style: M.body.strong })}">${esc(p2.strong)}</span> ` : ""}${esc(p2.text ?? "")}</p>`).join("") +
          (cl.bullets?.length ? `<div style="display:flex;flex-direction:column;gap:${sp("space-2")}px">${cl.bullets.map((b) => `<div style="display:flex;gap:${sp("space-4")}px;${f(M.body)}${col(M.body)}"><span style="flex:none;width:${M.bullet.size}px;height:${M.bullet.size}px;background:${hex(M.bullet.color)};margin-top:${sp("space-2")}px"></span><span>${esc(b)}</span></div>`).join("")}</div>` : "") +
        `</div>`;
      if (c.columns?.length) body.push(`<div style="display:flex;gap:${M.columns.gap}px">${c.columns.slice(0, 2).map(colHtml).join("")}</div>`);
      if (c.section) body.push(`${h2(c.section.heading ?? "")}<p style="margin:0;${f(M.body)}${col(M.body)}">${esc(c.section.text ?? "")}</p>`);
      if (c.logos) {
        const T = M.logoTile;
        const items = c.logos.items?.length ? c.logos.items : Array(18).fill("");
        body.push(`<div style="margin-top:${sp("space-2")}px;${f(M.label)}${col(M.label)}">${esc(c.logos.label ?? "")}</div>` +
          `<div style="display:grid;grid-template-columns:repeat(6,${T.w}px);gap:${T.gap}px">` +
          items.map((u) => `<div style="height:${T.h}px;border:${M.borderWidth}px solid ${hex(T.border)};border-radius:${T.radius}px;display:flex;align-items:center;justify-content:center">${u ? `<img src="${esc(u)}" alt="" style="max-width:85%;max-height:70%">` : `<span style="${f({ style: "body-xsmall-regular" })}color:${hex("grey-500")}">Logo</span>`}</div>`).join("") + `</div>`);
      }
    }
    parts.push(`<div style="position:absolute;left:${m}px;right:${m}px;top:${M.bodyTop}px;bottom:${H - M.footer.top + 6}px;overflow:hidden;display:flex;flex-direction:column;gap:${sp("space-5")}px">${body.join("")}</div>`);
    parts.push(footer(hex(M.footer.text.color), hex(M.footer.page.color), rule));
  }
  if (options.showGrid) parts.push(`<div style="position:absolute;inset:${m}px;outline:1px solid rgba(255,0,0,.5)"></div>`);
  return `<div class="fl-page" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${bg};box-sizing:border-box">${parts.join("")}</div>`;
}

/** Full HTML document of A4 report pages, ready to open or print to PDF. */
export function renderDocumentHtml(layouts, pages, brand, title = "Document") {
  const fam = layouts.families.find((f) => f.id === "document");
  const body = pages.map((p, i) => renderDocPage(layouts, p.template, p.content, brand, { pageNumber: i + 1 })).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${fontLink(brand.typo)}<style>@page{size:${fam.page.width}px ${fam.page.height}px;margin:0}body{margin:0;background:#888}.fl-page{margin:0 auto 24px;break-after:page}@media print{body{background:none}.fl-page{margin:0}}</style></head><body>${body}</body></html>`;
}

/** Client logos slide: deck master + a grid of client logos, filtered by industry. */
export function renderClients(layouts, template, content, brand, options = {}) {
  const { color } = brand;
  const C = template.clients;
  const hex = (ref) => resolveColor(color, ref).hex;
  const c = { ...(template.sample ?? {}), ...(content ?? {}) };
  const lib = brand.clients ?? { logos: [], industries: [] };
  const base = (brand.assetBase ?? "").replace(/\/$/, "");
  let logos = c.logos ?? lib.logos.filter((l) => !c.industry || l.industry === c.industry);
  // A company listed twice (e.g. in two industries) appears once.
  const seen = new Set();
  logos = logos.filter((l) => (seen.has(l.name) ? false : (seen.add(l.name), true))).slice(0, C.max);
  const industry = lib.industries.find((i) => i.id === c.industry);
  const title = (c.title ?? "").replace("{industry}", industry ? `{${industry.title}}` : "{our industries}");
  const slide = renderSlide(layouts, null, { title, partner: c.partner }, brand, { surface: template.surface, showGrid: options.showGrid });
  const n = logos.length || 1;
  const cols = n <= 8 ? 4 : n <= 15 ? 5 : 6;
  const rows = Math.ceil(n / cols);
  const tileH = Math.min(C.tileMaxH, (C.area.h - (rows - 1) * C.gap) / rows);
  const grid =
    `<div style="position:absolute;left:${C.area.x}px;top:${C.area.y}px;width:${C.area.w}px;display:grid;grid-template-columns:repeat(${cols},1fr);gap:${C.gap}px">` +
    (logos.length
      ? logos.map((l) =>
          `<div style="height:${tileH.toFixed(0)}px;box-sizing:border-box;border:${C.borderWidth}px solid ${hex(C.border)};border-radius:${C.radius}px;background:${hex(C.background)};display:flex;align-items:center;justify-content:center;padding:${C.pad}px">` +
            `<img src="${esc(base + "/" + l.file.replace(/^brand\/assets\//, "brand-assets/"))}" alt="${esc(l.name)}" style="max-width:100%;max-height:${C.logoMaxH}px;object-fit:contain"></div>`).join("")
      : `<div style="grid-column:1/-1;color:${hex("grey-500")}">No client logos for this industry yet.</div>`) +
    `</div>`;
  return slide.replace(/<\/div>$/, grid + "</div>");
}

/**
 * Data + points slide: chart from the data-viz library (left) and up to three numbered cards (right),
 * on the deck master. Needs brand.charts = { dataviz, refs: { [id]: reference } }.
 */
export function renderDataPoints(layouts, template, content, brand, options = {}) {
  const { color, typo } = brand;
  const D = template.dataPoints, c = { ...(template.sample ?? {}), ...(content ?? {}) };
  const hex = (ref) => resolveColor(color, ref).hex;
  const styles = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x]));
  const font = (name) => {
    const st = styles[name];
    if (!st) throw new Error(`data-points type style "${name}" not in the type scale`);
    return `font-family:${esc(fontStack(typo, st.family))};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight}`;
  };
  // Chart.
  let chart = "";
  if (c.chart?.reference) {
    if (!brand.charts) throw new Error("data-points needs brand.charts (data-viz references)");
    const ref = brand.charts.refs[c.chart.reference];
    if (!ref) throw new Error(`No chart reference "${c.chart.reference}"`);
    const ctx = chartContext({ color, typo, dataviz: brand.charts.dataviz, foundations: brand.foundations });
    chart = renderChart(ref, c.chart.data ?? null, ctx).replace(/<svg ([^>]*?)width="[\d.]+" height="[\d.]+"/, '<svg $1width="100%" height="100%" preserveAspectRatio="xMidYMid meet"');
  }
  const C = D.card, S = D.segments;
  const cards = (c.points ?? []).slice(0, 3).map((pt, i) => {
    let seg = "";
    if (pt.segments?.length) {
      const total = pt.segments.reduce((a, x) => a + x.value, 0) || 1;
      const bars = pt.segments.map((x, k) => {
        const [bg, fg] = S.tones[x.tone] ?? S.tones.focus;
        const first = k === 0, last = k === pt.segments.length - 1;
        const r = `${first ? S.radius : 0}px ${last ? S.radius : 0}px ${last ? S.radius : 0}px ${first ? S.radius : 0}px`;
        return `<div style="flex:${x.value} 1 0;min-width:${x.label ? 0 : S.height / 6}px;height:${S.height}px;background:${hex(bg)};border-radius:${r};display:flex;align-items:center;padding:0 ${x.label ? S.padX : 0}px;overflow:hidden;white-space:nowrap;${font(S.label)};color:${hex(fg)}">${esc(x.label ?? "")}</div>`;
      }).join("");
      seg = `<div style="display:flex;gap:${S.gap}px">${bars}</div>${pt.segmentsNote ? `<div style="${font(S.note)};color:${hex(S.noteColor)}">${esc(pt.segmentsNote).replace(/^▲/, `<span style="color:${hex(S.noteMarker)}">▲</span>`)}</div>` : ""}`;
      void total;
    }
    return `<div style="background:${hex(C.background)};border:${C.borderWidth}px solid ${hex(C.border)};border-radius:${C.radius}px;padding:${C.padding}px;display:flex;flex-direction:column;gap:${C.gap}px">
      <div style="${font(D.number.style)};color:${hex(D.number.color)};letter-spacing:${D.number.tracking}em">${String(i + 1).padStart(2, "0")}</div>
      <div style="${font(D.headline.style)};color:${hex(D.headline.color)}">${esc(pt.headline ?? "")}</div>
      ${pt.detail ? `<div style="${font(D.detail.style)};color:${hex(D.detail.color)}">${esc(pt.detail)}</div>` : ""}${seg}</div>`;
  }).join("");
  const F = D.footnote;
  const body = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:${F.gap}px">
    <div style="flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) ${D.columns.cards}px;gap:${D.columns.gap}px">
      <div style="min-height:0;display:flex;align-items:flex-start">${chart}</div>
      <div style="display:flex;flex-direction:column;justify-content:space-between;gap:${D.cardsGap}px">${cards}</div>
    </div>
    ${c.footnote ? `<div style="${font(F.style)};color:${hex(F.color)}">${esc(c.footnote)}</div>` : ""}
  </div>`;
  return renderSlide(layouts, { ...template, renderer: undefined, sample: undefined }, { title: c.title, partner: c.partner, body }, brand, { surface: template.surface, ...options });
}

/** Blocks slide: rows of content blocks (deck.blocks spec) under the master title. */
export function renderBlocks(layouts, template, content, brand, options = {}) {
  const deck = layouts.families.find((f) => f.id === "deck");
  const c = { ...(template.sample ?? {}), ...(content ?? {}) };
  const surface = options.surface ?? template.surface ?? "light";
  const rows = mergeBlocks(template.rows ?? [], c.blocks ?? {});
  const assetUrl = (f) => (brand.assetBase !== undefined && /^brand\/assets\//.test(f) ? `${brand.assetBase}/${f.replace(/^brand\/assets\//, "brand-assets/")}` : f);
  const body = blocksBody(deck.blocks, rows, surface, { color: brand.color, typo: brand.typo, foundations: brand.foundations, charts: brand.charts, products: brand.logo?.products?.items, technologies: brand.architecture?.technologies, assetUrl }, c.footnote, template.space ?? {});
  return renderSlide(layouts, { ...template, renderer: undefined, sample: undefined }, { title: c.title, partner: c.partner, body }, brand, { ...options, surface });
}

/** Deck frame for an architecture diagram: theme from the slide layout, area below the title, and the fitted diagram. */
function architectureFrame(layouts, brand, diagram, surface, icons, annotate) {
  const deck = layouts.families.find((f) => f.id === "deck"), M = deck.master, m = M.grid.outerMargin;
  const st = typeStyles(brand.typo).find((x) => x.name === M.title.style), top = M.title.y + st.lineHeight * M.title.maxLines + M.content.gapBelowTitle;
  const id = surface ?? diagram.theme ?? "light";
  if (!brand.architecture.themes[id]) throw new Error(`Architecture diagrams go on a White or Dark slide (layout: ${Object.keys(brand.architecture.themes).join(" or ")}), not "${id}"`);
  const w = deck.page.width - m * 2, h = deck.page.height - m - top;
  const ctx = chartContext({ color: brand.color, typo: brand.typo, dataviz: brand.charts.dataviz, foundations: brand.foundations });
  return { deck, M, m, st, top, w, h, sf: resolveSurfaces(layouts, brand.color, brand.logo).find((s) => s.id === id), fit: fitArchitecture(brand.architecture, { ...diagram, theme: id }, ctx, w, h, { icons: icons ?? brand.icons, annotate }) };
}

/** Diagram data for a slide: given directly, or the sample of a reference diagram. The slide title is the diagram title. */
const slideDiagram = (c, brand) => {
  const d = c.diagram ?? brand.architectureRefs?.[c.reference]?.sample;
  if (!d) throw new Error(c.reference ? `No reference diagram "${c.reference}"` : "content.diagram is required: { children, connectors } as for render_architecture_diagram");
  return { ...d, title: c.title ?? d.title };
};

/** Architecture slide (HTML): deck master title and logo, with the diagram fitted to the content area. */
function renderArchitectureTemplate(layouts, template, content, brand, options) {
  const c = content?.diagram || content?.reference ? { ...content } : { ...(template.sample ?? {}), ...(content ?? {}) }, d = slideDiagram(c, brand);
  const F = architectureFrame(layouts, brand, d, options.surface);
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="${F.w}" height="${F.h}" viewBox="0 0 ${F.w} ${F.h}" role="img" aria-label="${esc(d.title.replace(/[{}]/g, ""))}" style="display:block">${F.fit.svg}</svg>`;
  return renderSlide(layouts, null, { title: d.title, partner: c.partner, body }, brand, { ...options, surface: F.sf.id });
}

/** The same slide as one 1920 × 1080 SVG, to place in PowerPoint, Google Slides or Figma. */
export function renderArchitectureSlide(layouts, diagram, brand, { surface, icons, annotate } = {}) {
  layouts = resolveTokens(layouts, brand.foundations);
  brand = { ...brand, logo: resolveTokens(brand.logo, brand.foundations) };
  const { deck, M, m, st, top, sf, fit } = architectureFrame(layouts, brand, diagram, surface, icons, annotate), { width: W, height: H } = deck.page;
  // Title lines, with {phrases} in the highlight colour.
  const part = (name, value, svg) => (annotate ? `<g data-${name}="${esc(typeof value === "string" ? value : JSON.stringify(value))}">${svg}</g>` : svg);
  const lines = [[]];
  let on = false, x = 0;
  for (const part of diagram.title.split(/(\n|\\n|[{}]|\s+)/)) {
    if (part === "{" || part === "}") { on = part === "{"; continue; }
    if (part === "\n" || part === "\\n") { lines.push([]); x = 0; continue; }
    const w = part.length * st.size * 0.56;
    if (x + w > M.title.maxWidth && part.trim()) { lines.push([]); x = 0; }
    if (!part || (!x && !part.trim())) continue;
    lines.at(-1).push([part, on]); x += w;
  }
  if (lines.length > M.title.maxLines) throw new Error(`The slide title is longer than ${M.title.maxLines} lines; shorten it`);
  const title = lines.map((l, i) => `<text x="${M.title.x}" y="${M.title.y + st.lineHeight * (i + 0.5) + st.size * 0.35}" font-family='${fontStack(brand.typo, st.family)}' font-size="${st.size}" font-weight="${st.weight}" fill="${sf.hex.text}" xml:space="preserve">${l.map(([t, hl]) => (hl ? `<tspan fill="${sf.hex.highlight}">${esc(t)}</tspan>` : esc(t))).join("")}</text>`).join("");
  const [, , vw, vh] = brand.logo.lockup.viewBox.split(" ").map(Number), lh = M.logo.height, lw = (vw / vh) * lh;
  const logo = `<svg x="${W - M.logo.offsetRight - lw}" y="${M.logo.offsetTop}" width="${lw}" height="${lh}" viewBox="${brand.logo.lockup.viewBox}">${brand.logo.lockup.paths.map((d) => `<path d="${d}" fill="${sf.logoColor}"/>`).join("")}</svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(diagram.title.replace(/[{}]/g, ""))}"><rect width="${W}" height="${H}" fill="${sf.hex.background}"/>${part("title", { x: M.title.x, y: M.title.y, w: M.title.maxWidth, h: st.lineHeight * M.title.maxLines, lh: st.lineHeight }, title)}${part("lockup", "Faclon Labs logo", logo)}<g transform="translate(${m},${top})">${fit.svg}</g></svg>`;
}

/** Product stack slide: illustration, Brand rail, context bar + layer rows, outlined message card. */
export function renderProductStack(layouts, template, content, brand, options = {}) {
  const { color, typo } = brand;
  const P = template.productStack, c = { ...(template.sample ?? {}), ...(content ?? {}) };
  const hex = (ref) => resolveColor(color, ref).hex;
  const styles = Object.fromEntries(typeStyles(typo).map((x) => [x.name, x]));
  const font = (name) => {
    const st = styles[name];
    if (!st) throw new Error(`product-stack type style "${name}" not in the type scale`);
    return `font-family:${esc(fontStack(typo, st.family))};font-size:${st.size}px;line-height:${st.lineHeight}px;font-weight:${st.weight}`;
  };
  const rich = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const src = brand.assetBase !== undefined ? `${brand.assetBase}/${P.illustration.replace(/^brand\/assets\//, "brand-assets/")}` : P.illustration;
  const R = P.rail, X = P.context, L = P.layer, K = P.card;
  const rail = `<div style="width:${P.railWidth}px;flex:none;background:${hex(R.background)};border-radius:${R.radius}px;display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:${R.pad}px 0;box-sizing:border-box">
    ${[c.rail?.top, c.rail?.bottom].map((t) => `<span style="writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap;${font(R.style)};color:${hex(R.color)}">${esc(t ?? "")}</span>`).join("")}</div>`;
  const ctx = `<div style="background:linear-gradient(90deg,${hex(X.from)},${hex(X.to)});border-radius:${X.radius}px;padding:${X.padY}px ${X.padX}px;display:flex;align-items:center;justify-content:space-between;gap:${X.gap}px">
    <span style="${font(X.nameStyle)};color:${hex(X.color)};white-space:nowrap">${esc(c.context?.name ?? "")}</span><span style="${font(X.tagStyle)};color:${hex(X.color)};text-transform:uppercase;letter-spacing:${X.tracking}em;white-space:nowrap">${esc(c.context?.tag ?? "")}</span></div>`;
  const layers = (c.layers ?? []).map((ly, i) => `<div style="flex:1;border:${L.borderWidth}px solid ${hex(L.border)};${i ? "border-top:0;" : ""}padding:${L.pad}px;display:flex;flex-direction:column;gap:${L.gap}px;justify-content:center">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:${L.gap}px"><span style="display:flex;align-items:center;gap:${L.logoGap}px;${font(L.nameStyle)};color:${hex(L.nameColor)}">${productsIn(brand.logo?.products?.items, ly.name).map((p) => productSvg(p, L.logoSize, "flex:none")).join("")}<span>${esc(ly.name)}</span></span><span style="${font(L.tagStyle)};color:${hex(L.tagColor)};text-transform:uppercase;letter-spacing:${L.tracking}em;white-space:nowrap">${esc(ly.tag ?? "")}</span></div>
    <div style="${font(L.bodyStyle)};color:${hex(L.bodyColor)}">${esc(ly.body ?? "")}</div></div>`).join("");
  const card = `<div style="width:${P.cardWidth}px;flex:none;box-sizing:border-box;background:${hex(K.background)};border:${K.borderWidth}px solid ${hex(K.border)};border-radius:${K.radius}px;padding:${K.pad}px;display:flex;flex-direction:column">
    <div style="${font(K.headingStyle)};color:${hex(K.headingColor)};text-transform:uppercase;letter-spacing:${K.tracking}em;margin-bottom:${K.headingGap}px">${esc(c.card?.heading ?? "")}</div>
    ${(c.card?.items ?? []).slice(0, 4).map((it, i) => `<div style="padding:${K.itemPad}px 0;${i ? `border-top:${K.borderWidth}px solid ${hex(K.divider)};` : ""}display:flex;flex-direction:column;gap:${K.itemGap}px"><div style="${font(K.titleStyle)};color:${hex(K.titleColor)}">${esc(it.title)}</div><div style="${font(K.bodyStyle)};color:${hex(K.bodyColor)}">${rich(it.body ?? "")}</div></div>`).join("")}</div>`;
  const body = `<div style="position:absolute;inset:0;display:flex;align-items:stretch;padding-left:${P.padLeft}px">
    <div style="width:${P.stackWidth}px;flex:none;display:flex;align-items:center"><img src="${esc(src)}" alt="Faclon product stack" style="width:100%;max-height:100%;object-fit:contain"></div>
    <div style="display:flex;gap:${P.railGap}px;margin-left:${P.stackGap}px">${rail}<div style="width:${P.layersWidth}px;display:flex;flex-direction:column;gap:${X.gap}px">${ctx}<div style="flex:1;display:flex;flex-direction:column">${layers}</div></div></div>
    <div style="margin-left:auto;display:flex">${card}</div></div>`;
  return renderSlide(layouts, { ...template, renderer: undefined, sample: undefined }, { title: c.title, partner: c.partner, body }, brand, { surface: template.surface, ...options });
}
