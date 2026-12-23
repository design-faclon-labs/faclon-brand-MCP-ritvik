/**
 * Third-party logos on demand: a diagram names the web address of a logo and it is fetched when the diagram is drawn. No logo is stored.
 * Works in Node and in the browser. The logo becomes an image, so nothing inside a downloaded SVG can run.
 */
const TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" }, MAX = 300_000;

function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

async function load(address, hosts) {
  let url;
  try { url = new URL(address); } catch { throw new Error("not a web address"); }
  if (url.protocol !== "https:" || !hosts.includes(url.hostname)) throw new Error(`use an https address on ${hosts.join(", ")}`);
  // No redirects: they could lead away from these hosts.
  const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(8000) }).catch(() => { throw new Error("could not be loaded; use the direct address of the file"); });
  if (!r.ok) throw new Error(`the site answered ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer()), said = (r.headers.get("content-type") ?? "").split(";")[0], type = Object.values(TYPES).includes(said) ? said : TYPES[url.pathname.split(".").pop().toLowerCase()];
  if (bytes.length > MAX) throw new Error("larger than 300 KB; use a smaller file");
  if (!type || (type === TYPES.svg && !/<svg[\s>]/.test(new TextDecoder().decode(bytes)))) throw new Error("not an SVG, PNG, JPEG or WebP picture");
  return `data:${type};base64,${base64(bytes)}`;
}

/** The diagram with every logo address replaced by the picture itself. A logo that cannot be loaded is left out and named in `failed`. */
export async function withLogos(diagram, hosts) {
  const found = new Map(), failed = [];
  const collect = (list) => { for (const e of Array.isArray(list) ? list : []) { if (typeof e?.logo === "string" && !e.logo.startsWith("data:")) found.set(e.logo, null); collect(e?.children); } };
  collect(diagram.children);
  if (!found.size) return { diagram, failed };
  await Promise.all([...found.keys()].map(async (a) => { try { found.set(a, await load(a, hosts)); } catch (e) { failed.push(`${a}: ${e.message}`); } }));
  const place = (list) => list.map((e) => {
    const { logo, ...rest } = e, picture = typeof logo === "string" ? found.get(logo) ?? (logo.startsWith("data:") ? logo : undefined) : undefined;
    return { ...rest, ...(picture && { logo: picture }), ...(e.children && { children: place(e.children) }) };
  });
  return { diagram: { ...diagram, children: place(diagram.children) }, failed };
}
