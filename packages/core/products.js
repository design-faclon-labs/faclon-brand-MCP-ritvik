// Faclon product logos: artwork from brand/logo.json → products, used by diagrams, slides, the site and the MCP.
const key = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The product with this id, name or alias; undefined when the text is anything else. */
export const findProduct = (products, name) => (name ? (products ?? []).find((p) => [p.id, p.name, ...(p.aliases ?? [])].some((n) => key(n) === key(name))) : undefined);

/** Products named in a title such as "Forge & Foundry": all of them, or none when any part is something else. */
export function productsIn(products, title) {
  const found = findProduct(products, title) ? [findProduct(products, title)] : String(title ?? "").split(/\s*(?:&|,|\+|\band\b)\s*/).map((t) => findProduct(products, t));
  return found.every(Boolean) ? found : [];
}

/** The logo as SVG content at x, y, size × size, to place inside another SVG. */
export const productMark = (p, x, y, size) => `<g transform="translate(${x},${y}) scale(${size / 42})">${p.art}</g>`;

/** The logo as a standalone SVG: the same bytes as the file in brand/assets/logos/products. */
export const productSvg = (p, size = 42, style = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 42 42" fill="none" role="img" aria-label="${esc(p.name)}"${style ? ` style="${style}"` : ""}>${p.art}</svg>`;
