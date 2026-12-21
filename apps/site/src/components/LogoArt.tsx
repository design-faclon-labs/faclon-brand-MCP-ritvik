import { logoData } from "../brand";

/**
 * Official logo, drawn from the geometry in brand/logo.json.
 * Colour is always passed in from a resolved token, so the artwork never carries its own colour.
 */
export type Artwork = "lockup" | "mark";

const art = (kind: Artwork) => logoData[kind];
const box = (kind: Artwork) => {
  const [x, y, w, h] = art(kind).viewBox.split(" ").map(Number);
  return { x, y, w, h };
};

export function logoSvg(kind: Artwork, color: string): string {
  const { w, h } = box(kind);
  const a = art(kind);
  return `<svg width="${w}" height="${h}" viewBox="${a.viewBox}" fill="none" xmlns="http://www.w3.org/2000/svg">${a.paths
    .map((d) => `<path d="${d}" fill="${color}"/>`)
    .join("")}</svg>`;
}

/** Transparent PNG at `scale` x the artwork size. */
export function logoPng(kind: Artwork, color: string, scale = 4): Promise<Blob> {
  const { x, y, w, h } = box(kind);
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  ctx.fillStyle = color;
  for (const d of art(kind).paths) ctx.fill(new Path2D(d));
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

export function LogoInline({ kind = "lockup", color, height }: { kind?: Artwork; color: string; height: number }) {
  const { w, h } = box(kind);
  return (
    <span
      className="logo-art"
      style={{ width: "100%", maxWidth: (w / h) * height, aspectRatio: `${w} / ${h}` }}
      dangerouslySetInnerHTML={{ __html: logoSvg(kind, color).replace(/width="[^"]+" height="[^"]+"/, 'width="100%" height="100%"') }}
    />
  );
}
