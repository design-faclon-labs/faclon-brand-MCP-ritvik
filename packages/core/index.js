// Shared brand logic for the website and the MCP server.
// Pure functions over the JSON in brand/: nothing here stores a colour or a font,
// everything is looked up or calculated, so a change in brand/ flows everywhere.

/** "#1655F2" -> [22, 85, 242] */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Direct RGB -> CMYK maths (not a print-profile conversion). Percentages. */
export function rgbToCmyk([r, g, b]) {
  const k = 1 - Math.max(r, g, b) / 255;
  if (k >= 1) return [0, 0, 0, 100];
  return [r, g, b].map((x) => Math.round(((1 - x / 255 - k) / (1 - k)) * 100)).concat(Math.round(k * 100));
}

function group(color, id) {
  const g = color.groups.find((x) => x.id === id);
  if (!g) throw new Error(`Unknown colour family "${id}"`);
  return g;
}

/** "brand" -> base step of Brand; "neutral-100" -> that step. */
/** Colour roles defined in color.usage (bg-*, border-*, text-*): token → palette ref. */
export function colorRoles(color) {
  const out = {};
  for (const g of Object.values(color.usage ?? {})) for (const x of [...(g.items ?? []), ...(g.light ?? []), ...(g.dark ?? [])]) if (x?.token) out[x.token] = x.ref;
  return out;
}

export function resolveColor(color, ref) {
  const role = color.usage ? colorRoles(color)[ref] : undefined;
  if (role) return { ...resolveColor(color, role), ref, role: ref };
  const fam = color.groups.find((x) => x.id === ref);
  const [id, step] = fam ? [ref, fam.base] : [ref.slice(0, ref.lastIndexOf("-")), ref.slice(ref.lastIndexOf("-") + 1)];
  const g = group(color, id);
  if (!step) throw new Error(`Colour family "${id}" has no base step`);
  const a = g.alpha?.[step];
  const hex = a ? g.ramp[g.base] ?? a.of : g.ramp[step];
  if (!hex) throw new Error(`Colour "${ref}" not found (no step ${step} in ${id})`);
  const rgb = hexToRgb(hex);
  return { ref, token: `${id}-${step}`, hex, rgb, cmyk: rgbToCmyk(rgb), ...(a ? { opacity: a.opacity } : {}) };
}

/** Hex of a family's base step. */
export const baseHex = (color, id) => resolveColor(color, id).hex;

/** Colour section with palette/values references filled in (hex, rgb, cmyk). */
export function resolveColorSection(color) {
  const fill = (list = []) => list.map((x) => ({ ...x, ...resolveColor(color, x.ref) }));
  const one = (x) => { const r = resolveColor(color, x.ref); return { ...x, hex: r.hex, ...((x.opacity ?? r.opacity) !== undefined ? { opacity: x.opacity ?? r.opacity } : {}) }; };
  const usage = color.usage
    ? Object.fromEntries(Object.entries(color.usage).map(([k, g]) => [k, { ...g, ...(g.items ? { items: g.items.map(one) } : {}), light: (g.light ?? []).map(one), dark: (g.dark ?? []).map(one) }]))
    : undefined;
  return { ...color, palette: fill(color.palette), values: fill(color.values), ...(usage ? { usage } : {}) };
}

/** Logo section with every variant's colour refs filled in with hex values. */
export function resolveLogoSection(logo, color) {
  const fill = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) =>
    ["background", "color"].includes(k) ? [k, { ref: x, hex: resolveColor(color, x).hex }] : [k, x]));
  const out = { ...logo };
  for (const key of ["logo", "markOnly"]) if (logo[key]) out[key] = { ...logo[key], variants: logo[key].variants.map(fill) };
  return out;
}

/** Every colour token: ramp steps, base aliases, alpha steps (alpha follows the live base). */
export function colorTokens(color) {
  const out = [];
  for (const g of color.groups ?? []) {
    for (const [step, hex] of Object.entries(g.ramp)) out.push({ name: `${g.id}-${step}`, value: hex, hex });
    if (g.base) out.push({ name: g.id, value: g.ramp[g.base], hex: g.ramp[g.base] });
    for (const [step, a] of Object.entries(g.alpha ?? {})) {
      const hex = g.base ? g.ramp[g.base] : a.of;
      const [r, gg, b] = hexToRgb(hex);
      out.push({ name: `${g.id}-${step}`, value: `rgba(${r}, ${gg}, ${b}, ${a.opacity})`, hex, opacity: a.opacity });
    }
  }
  return out;
}

const slug = (s) => s.toLowerCase().replace(/\s+/g, "-");

/** Font stack for a family key. */
export function fontStack(typo, key) {
  const f = typo.families[key];
  if (!f) throw new Error(`Unknown font family "${key}"`);
  return `"${f.name}", ${f.fallback}`;
}

/** Role -> font stack, from the type groups (display, heading, body...). */
export function fontRoles(typo) {
  return Object.fromEntries(typo.groups.map((g) => [g.id, fontStack(typo, g.family)]));
}

/** Every allowed style: size x permitted weight, e.g. display-xlarge-medium. */
export function typeStyles(typo) {
  return typo.groups.flatMap((g) =>
    g.sizes.flatMap((s) =>
      g.weights.map((w) => ({
        name: `${s.token}-${slug(typo.weightNames[w])}`,
        token: s.token,
        role: g.id,
        family: g.family,
        fontFamily: typo.families[g.family].name,
        size: s.size,
        lineHeight: s.lineHeight,
        weight: w,
      }))
    )
  );
}

/** Foundations (spacing, radius, border width, elevation) with shadow colours resolved and CSS box-shadows built. */
export function resolveFoundations(f, color) {
  if (!f) return f;
  const shade = (k) => {
    const c = f.elevation.color[k];
    const [r, g, b] = hexToRgb(resolveColor(color, c.ref).hex);
    return { ...c, hex: resolveColor(color, c.ref).hex, rgba: `rgba(${r}, ${g}, ${b}, ${c.opacity})` };
  };
  const light = shade("light"), dark = shade("dark");
  const css = (l, rgba) => `${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${rgba}`;
  return {
    ...f,
    elevation: {
      ...f.elevation,
      color: { light, dark },
      levels: f.elevation.levels.map((l) => ({ ...l, css: css(l, light.rgba), cssDark: css(l, dark.rgba) })),
    },
  };
}

/** CSS custom properties + one class per allowed style. */
export function tokensCss(typo, color, foundations) {
  const lines = [":root {"];
  for (const t of colorTokens(color)) lines.push(`  --color-${t.name}: ${t.value};`);
  for (const g of Object.values(resolveColorSection(color).usage ?? {}))
    for (const u of [...(g.items ?? []), ...g.light, ...g.dark]) {
      const [r, g, b] = hexToRgb(u.hex);
      lines.push(`  --${u.token}: ${u.opacity !== undefined ? `rgba(${r}, ${g}, ${b}, ${u.opacity})` : u.hex};`);
    }
  for (const [role, stack] of Object.entries(fontRoles(typo))) lines.push(`  --font-${role}: ${stack};`);
  for (const g of typo.groups)
    for (const s of g.sizes) {
      lines.push(`  --type-${s.token}-size: ${s.size}px;`);
      lines.push(`  --type-${s.token}-line-height: ${s.lineHeight}px;`);
    }
  if (foundations) {
    const F = resolveFoundations(foundations, color);
    for (const k of ["spacing", "radius", "borderWidth"]) for (const st of F[k].steps) lines.push(`  --${st.token}: ${st.value}px;`);
    for (const l of F.elevation.levels) {
      lines.push(`  --${l.token}: ${l.css};`);
      lines.push(`  --${l.token}-dark: ${l.cssDark};`);
    }
  }
  lines.push("}");
  for (const s of typeStyles(typo))
    lines.push(
      `.type-${s.name} { font-family: var(--font-${s.role}); font-size: var(--type-${s.token}-size); line-height: var(--type-${s.token}-line-height); font-weight: ${s.weight}; }`
    );
  return lines.join("\n");
}

/** W3C design tokens (DTCG). */
export function tokensDtcg(typo, color, foundations) {
  const F = foundations ? resolveFoundations(foundations, color) : null;
  const dims = (k) => (F ? Object.fromEntries(F[k].steps.map((st) => [st.token, { $type: "dimension", $value: `${st.value}px` }])) : undefined);
  const shadows = F
    ? Object.fromEntries(F.elevation.levels.flatMap((l) => [
        [l.token, { $type: "shadow", $value: { color: F.elevation.color.light.rgba, offsetX: `${l.x}px`, offsetY: `${l.y}px`, blur: `${l.blur}px`, spread: `${l.spread}px` } }],
        [`${l.token}-dark`, { $type: "shadow", $value: { color: F.elevation.color.dark.rgba, offsetX: `${l.x}px`, offsetY: `${l.y}px`, blur: `${l.blur}px`, spread: `${l.spread}px` } }],
      ]))
    : undefined;
  return {
    ...(F ? { spacing: dims("spacing"), radius: dims("radius"), borderWidth: dims("borderWidth"), elevation: shadows } : {}),
    color: Object.fromEntries(
      colorTokens(color).map((t) => [t.name, { $type: "color", $value: t.opacity === undefined ? t.hex : { hex: t.hex, alpha: t.opacity } }])
    ),
    typography: Object.fromEntries(
      typeStyles(typo).map((s) => [
        s.name,
        { $type: "typography", $value: { fontFamily: s.fontFamily, fontSize: `${s.size}px`, lineHeight: `${s.lineHeight}px`, fontWeight: s.weight } },
      ])
    ),
  };
}

/** Consistency check. Returns a list of problems (empty = all links intact). */
export function validate(typo, color, uses = {}) {
  const errs = [];
  const hexRe = /^#[0-9A-F]{6}$/i;
  for (const g of color.groups ?? []) {
    for (const [s, h] of Object.entries(g.ramp)) if (!hexRe.test(h)) errs.push(`color ${g.id}-${s}: bad hex "${h}"`);
    if (g.base && !g.ramp[g.base]) errs.push(`color ${g.id}: base step "${g.base}" missing from ramp`);
    if (g.alpha && !g.base) errs.push(`color ${g.id}: has alpha steps but no base`);
  }
  for (const list of ["palette", "values"])
    for (const x of color[list] ?? []) {
      if (!x.ref) errs.push(`color ${list} "${x.name}": stores a value instead of a ref`);
      else try { resolveColor(color, x.ref); } catch (e) { errs.push(`color ${list} "${x.name}": ${e.message}`); }
    }
  for (const key of ["logo", "markOnly"])
    for (const v of uses.logo?.[key]?.variants ?? [])
      for (const k of ["background", "color"])
        if (v[k]) try { resolveColor(color, v[k]); } catch (e) { errs.push(`logo ${key} "${v.label}" ${k}: ${e.message}`); }
  if (uses.iconography) try { resolveColor(color, uses.iconography.defaults.color); } catch (e) { errs.push(`icon default colour: ${e.message}`); }
  for (const ref of uses.colors ?? []) try { resolveColor(color, ref); } catch (e) { errs.push(`site uses colour "${ref}": ${e.message}`); }
  for (const g of typo.groups ?? []) {
    const f = typo.families[g.family];
    if (!f) { errs.push(`type group ${g.id}: unknown family "${g.family}"`); continue; }
    for (const w of g.weights) {
      if (!f.weights.includes(w)) errs.push(`type group ${g.id}: weight ${w} not offered by ${f.name}`);
      if (!typo.weightNames[w]) errs.push(`type group ${g.id}: weight ${w} has no name`);
    }
  }
  const styles = new Set(typeStyles(typo).map((s) => s.name));
  for (const s of uses.typeStyles ?? []) if (!styles.has(s)) errs.push(`site uses type style "${s}", which the scale no longer has`);
  const roles = new Set((typo.groups ?? []).map((g) => g.id));
  for (const r of uses.fontRoles ?? []) if (!roles.has(r)) errs.push(`site uses font role "${r}", which the scale no longer has`);
  return errs;
}

/** Is a hex in the palette? If not, the nearest palette colours (RGB distance). */
export function checkColor(color, hex) {
  const h = hex.trim().toUpperCase().replace(/^([0-9A-F]{6})$/, "#$1");
  if (!/^#[0-9A-F]{6}$/.test(h)) throw new Error(`"${hex}" is not a 6-digit hex colour`);
  const all = (color.groups ?? []).flatMap((g) => Object.entries(g.ramp).map(([step, v]) => ({ token: `${g.id}-${step}`, hex: v.toUpperCase() })));
  const exact = all.filter((x) => x.hex === h);
  if (exact.length) return { hex: h, inPalette: true, tokens: exact.map((x) => x.token) };
  const [r, g, b] = hexToRgb(h);
  const nearest = all
    .map((x) => { const [r2, g2, b2] = hexToRgb(x.hex); return { ...x, distance: Math.round(Math.hypot(r - r2, g - g2, b - b2)) }; })
    .sort((a, c) => a.distance - c.distance)
    .slice(0, 3);
  return { hex: h, inPalette: false, nearest };
}

/** token name -> value for every spacing, radius and border-width step. */
export function foundationTokens(f) {
  const map = {};
  for (const k of ["spacing", "radius", "borderWidth"]) for (const st of f?.[k]?.steps ?? []) map[st.token] = st.value;
  return map;
}

const TOKEN_RE = /^(space|radius|border-width)-[a-z0-9]+$/;

/**
 * Deep-copy a spec, replacing foundation token names ("space-5", "radius-medium", "border-width-thin")
 * with their current values. Templates store names, so a change in foundations.json reaches every template.
 */
export function resolveTokens(obj, f) {
  if (!f) return obj;
  const map = foundationTokens(f);
  const walk = (v, path) => {
    if (typeof v === "string" && TOKEN_RE.test(v)) {
      if (!(v in map)) throw new Error(`Unknown foundation token "${v}" at ${path}`);
      return map[v];
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]));
    return v;
  };
  return walk(obj, "");
}
