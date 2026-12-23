import type { ArchitectureDiagram } from "@brand/core/architecture";
import { architecturePptx } from "@brand/core/pptx";
import { brandForLayouts, layouts } from "./brand";
import { saveBlob } from "./components/InfographicGallery";

/** A logo as a PNG, drawn by the browser. */
async function raster(svg: string): Promise<Uint8Array> {
  const img = new Image(), canvas = Object.assign(document.createElement("canvas"), { width: 512, height: 512 });
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  canvas.getContext("2d")!.drawImage(img, 0, 0, 512, 512);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return new Uint8Array(await blob!.arrayBuffer());
}

/** Download a diagram as an editable PowerPoint slide. Everything happens in the browser. */
export async function savePptx(diagram: ArchitectureDiagram, name: string, icons?: Record<string, unknown>) {
  const file = await architecturePptx(layouts, [diagram], brandForLayouts, { icons, raster });
  saveBlob(new Blob([file], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }), name);
}
