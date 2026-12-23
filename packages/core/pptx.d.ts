import type { ArchitectureDiagram } from "./architecture";
import type { renderArchitectureSlide } from "./layouts";
/** Diagrams as an editable PowerPoint file, one slide each. raster turns an SVG logo with gradients into PNG bytes; without it such logos are drawn plainly. */
export function architecturePptx(layouts: Parameters<typeof renderArchitectureSlide>[0], diagrams: ArchitectureDiagram[], brand: Parameters<typeof renderArchitectureSlide>[2], options?: { icons?: Record<string, unknown>; raster?: (svg: string) => Promise<Uint8Array> }): Promise<Uint8Array<ArrayBuffer>>;
