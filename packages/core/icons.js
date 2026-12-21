// Lucide icon helpers shared by the website and the MCP.
// Pure functions: callers pass in Lucide's icon-nodes.json and tags.json data.
import { resolveColor } from "./index.js";

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** "a-arrow-down" -> "AArrowDown" (the lucide-react component name). */
export const pascalName = (name) => name.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("");

/** Icon colour: any hex, or a palette ref ("brand", "neutral-600"). Defaults to the brand default (Neutral). */
export function iconHex(iconography, color, value) {
  const v = value || iconography.defaults.color;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toUpperCase();
  return resolveColor(color, v).hex;
}

/** Lucide icon node -> SVG string, with Lucide's standard attributes. */
export function iconSvg(name, node, { color = "currentColor", size = 24, strokeWidth = 2 } = {}) {
  const children = node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${esc(color)}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-${name}">${children}</svg>`;
}

/** Ranked search over names and tags. Empty query returns everything in name order. */
export function searchIcons(nodes, tags, query = "", limit = Infinity) {
  const names = Object.keys(nodes);
  const q = query.trim().toLowerCase();
  if (!q) return names.slice(0, limit);
  const words = q.split(/[\s-]+/).filter(Boolean);
  const scored = [];
  for (const n of names) {
    const t = tags[n] ?? [];
    let score = 0;
    if (n === q || n === words.join("-")) score = 100;
    else if (n.startsWith(q)) score = 80;
    else if (n.includes(q)) score = 60;
    else if (t.includes(q)) score = 50 - Math.min(t.indexOf(q), 10); // earlier tag = closer meaning
    else if (words.every((w) => n.includes(w) || t.some((x) => x.includes(w)))) score = 30;
    if (score) scored.push([score, n]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1])).slice(0, limit).map(([, n]) => n);
}
