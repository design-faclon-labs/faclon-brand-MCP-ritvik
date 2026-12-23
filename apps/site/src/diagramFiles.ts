import type { ArchitectureDiagram } from "@brand/core/architecture";
import { architecturePptx } from "@brand/core/pptx";
import { brandForLayouts, layouts } from "./brand";
import { saveBlob } from "./components/InfographicGallery";

async function draw(svg: string, width: number, height: number): Promise<Blob> {
  const img = new Image(), canvas = Object.assign(document.createElement("canvas"), { width, height });
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("The picture could not be made"))), "image/png"));
}
/** A logo as a PNG, drawn by the browser. */
const raster = async (svg: string) => new Uint8Array(await (await draw(svg, 512, 512)).arrayBuffer());

/** The brand fonts as CSS with the font files inside: an SVG that becomes a picture cannot load them itself. Only the character sets it uses. */
async function fontCss(svg: string) {
  const sheet = document.querySelector<HTMLLinkElement>('link[href*="fonts.googleapis.com/css2"]');
  if (!sheet) return "";
  const chars = [...new Set(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement.textContent ?? "")].map((c) => c.codePointAt(0)!);
  const used = (face: string) => {
    const ranges = face.match(/unicode-range:([^;}]*)/)?.[1];
    return !ranges || ranges.split(",").some((r) => { const [a, b] = r.trim().slice(2).split("-").map((x) => parseInt(x.replace(/\?/g, "0"), 16)); return chars.some((c) => c >= a && c <= (b ?? a)); });
  };
  const get = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error("The brand fonts could not be loaded"); return r; };
  const faces = ((await (await get(sheet.href)).text()).match(/@font-face\s*{[^}]*}/g) ?? []).filter(used), files = new Map<string, Promise<string>>();
  const inline = async (url: string) => {
    const blob = await (await get(url)).blob();
    return new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = fail; r.readAsDataURL(blob); });
  };
  return (await Promise.all(faces.map(async (face) => {
    const url = face.match(/url\(([^)]+)\)/)![1].replace(/["']/g, "");
    if (!files.has(url)) files.set(url, inline(url));
    return face.replace(/url\([^)]+\)/, `url(${await files.get(url)})`);
  }))).join("");
}

/** Download a drawing as a PNG at twice its size: a slide is 3840 × 2160. */
export async function savePng(svg: string, name: string) {
  const [w, h] = svg.match(/viewBox="0 0 (\S+) ([^"]+)"/)!.slice(1).map(Number);
  saveBlob(await draw(svg.replace(/>/, `><style>${await fontCss(svg)}</style>`), w * 2, h * 2), name);
}
export const saveSvg = (svg: string, name: string) => saveBlob(new Blob([svg], { type: "image/svg+xml" }), name);

/** Download a diagram as an editable PowerPoint slide. Everything happens in the browser. */
export async function savePptx(diagram: ArchitectureDiagram, name: string, icons?: Record<string, unknown>) {
  const file = await architecturePptx(layouts, [diagram], brandForLayouts, { icons, raster });
  saveBlob(new Blob([file], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }), name);
}
