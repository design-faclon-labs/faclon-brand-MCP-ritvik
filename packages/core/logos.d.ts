import type { ArchitectureDiagram } from "./architecture";
/** The diagram with every logo address replaced by the picture itself, fetched now. failed names the logos that were left out, with the reason. */
export function withLogos(diagram: ArchitectureDiagram, hosts: string[]): Promise<{ diagram: ArchitectureDiagram; failed: string[] }>;
