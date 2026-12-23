import type { ChartContext } from "./charts";
import type { ProductLogo, TechnologyLogo } from "./products.js";
export type ArchitectureNode = { id: string; title: string; kind?: string; detail?: string; icon?: string; product?: string; logo?: string | false; fields?: { name: string; type?: string; key?: "PK" | "FK" }[]; col?: number; row?: number; colSpan?: number; rowSpan?: number; step?: number; format?: string; label?: string; shape?: string; line?: string; component?: boolean; units?: { type: string; name: string }[]; instances?: number; status?: string; badge?: string; category?: string; width?: number; illustration?: string; points?: Record<string, string>; faclon?: string[] };
export type ArchitectureGroup = { id?: string; title?: string; kind?: string; shape?: string; detail?: string; icon?: string; product?: string; layout?: "row" | "column"; height?: "hug" | "full"; children: (ArchitectureGroup | ArchitectureNode)[] };
export type ArchitectureConnector = { from: string; to: string; label?: string; type?: string; direction?: string; start?: string; end?: string; fromSide?: string; toSide?: string; through?: string[] };
export type ArchitectureDiagram = { title: string; description?: string; theme?: string; size?: string; type?: "sequence"; layout?: "row" | "column" | "grid"; align?: "center" | "top"; routing?: string; nodeFill?: string; artboard?: "auto" | number; ratio?: string; legend?: Record<string, string>; badgeLegend?: Record<string, string>; children: (ArchitectureGroup | ArchitectureNode)[]; connectors?: ArchitectureConnector[]; illustrations?: ArchitectureDrawing[] };
/** An illustration described with simple shapes; see illustrationDrawing in architecture.json. */
export type ArchitectureDrawing = { id: string; label?: string; view: string; use?: string; width?: number; points?: { id: string; at: number[]; marker?: string }[]; shapes: Record<string, unknown>[] };
/** One topic of the guide; figures are ids for renderArchitectureFigure. */
export type ArchitectureTopic = { id: string; title: string; parts: { title?: string; text: string[]; points?: string[]; table?: { columns: string[]; rows: string[][] }; figures?: { id: string; caption: string; kind?: "do" | "dont"; wide?: boolean }[]; terms?: { term: string; text: string; figure: string }[]; examples?: boolean; icons?: boolean; illustrations?: boolean; slide?: string }[] };
type Kind = { label: string; use: string; color: string; [k: string]: unknown };
type Section = {
  references: string[]; guide: ArchitectureTopic[]; rules: string[]; dataShape: Record<string, string>;
  nodes: Record<string, Kind>; groups: Record<string, Kind>; connectors: Record<string, Kind>; badges: Record<string, { label: string; icon: string }>;
  themes: Record<string, { label: string; use: string; [k: string]: unknown }>; sizes: Record<string, { label: string; use: string; [k: string]: unknown }>;
  iconSet: { id: string; label: string; icon: string }[];
  [k: string]: unknown;
};
/** A drawing in neutral tones; shapes name a tone from themes.<theme>.illustration. */
export type ArchitectureIllustration = { id: string; label: string; view: string; use: string; width: number; height: number; points: { id: string; x: number; y: number; marker: { x: number; y: number } }[]; shapes: { fill: string; d: string; stroke?: string; width?: number; opacity?: number; part?: string }[] };
export type ArchitectureGuidelines = Section & { products: { id: string; name: string }[]; technologies: { id: string; name: string }[]; illustrations: (Omit<ArchitectureIllustration, "points" | "shapes"> & { points: string[]; parts: string[] })[] };
export type ArchitectureSpec = Section & { products: ProductLogo[]; technologies: TechnologyLogo[]; illustrations: ArchitectureIllustration[]; icons: Record<string, [string, Record<string, string>][]> };
export type ArchitectureReference = { id: string; title: string; whenToUse: string; notFor?: string; keywords?: string[]; sample: ArchitectureDiagram };
/** Everything the renderer needs, from the brand files: architecture.json, architecture-illustrations.json, logo.json and technologies.json. */
export function assembleArchitecture(files: { architecture: unknown; illustrations: unknown; logo: unknown; technologies: unknown }): ArchitectureSpec;
export function validateArchitecture(spec: ArchitectureSpec, data: ArchitectureDiagram, icons?: Set<string>): string[];
export function renderArchitecture(spec: ArchitectureSpec, data: ArchitectureDiagram, ctx: ChartContext, options?: { icons?: Record<string, unknown> }): string;
/** Diagram and legend for one deck slide, exactly w × h, as inner SVG without the title. */
export function fitArchitecture(spec: ArchitectureSpec, data: ArchitectureDiagram, ctx: ChartContext, w: number, h: number, options?: { icons?: Record<string, unknown>; annotate?: boolean }): { svg: string; step: string };
/** One illustration on its own, from a description or the id of an example. */
export function renderArchitectureIllustration(spec: ArchitectureSpec, drawing: ArchitectureDrawing | string, ctx: ChartContext, options?: { theme?: string; faclon?: string[]; background?: boolean }): string;
/** The section without raw icon and illustration geometry: what get_guidelines("architecture") returns. */
export function architectureGuidelines(spec: ArchitectureSpec): ArchitectureGuidelines;
