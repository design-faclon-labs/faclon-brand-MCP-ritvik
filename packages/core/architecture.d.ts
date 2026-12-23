import type { ChartContext } from "./charts";
export type ArchitectureNode = { id: string; title: string; kind?: string; detail?: string; icon?: string; instances?: number; status?: string; width?: number };
export type ArchitectureGroup = { id: string; title: string; kind?: string; detail?: string; icon?: string; layout?: "row" | "column"; children: (ArchitectureGroup | ArchitectureNode)[] };
export type ArchitectureConnector = { from: string; to: string; label?: string; type?: string; direction?: string; fromSide?: string; toSide?: string };
export type ArchitectureDiagram = { title: string; description?: string; theme?: string; size?: string; layout?: "row" | "column"; children: (ArchitectureGroup | ArchitectureNode)[]; connectors?: ArchitectureConnector[] };
type Kind = { label: string; use: string; color: string; [k: string]: unknown };
export type ArchitectureGuidelines = {
  references: string[]; rules: string[]; dataShape: Record<string, string>;
  nodes: Record<string, Kind>; groups: Record<string, Kind>; connectors: Record<string, Kind>; badges: Record<string, { label: string; icon: string }>;
  themes: Record<string, { label: string; use: string; [k: string]: unknown }>; sizes: Record<string, { label: string; use: string; [k: string]: unknown }>;
  iconSet: { id: string; label: string; icon: string }[];
  [k: string]: unknown;
};
export type ArchitectureSpec = ArchitectureGuidelines & { icons: Record<string, [string, Record<string, string>][]> };
export type ArchitectureReference = { id: string; title: string; whenToUse: string; notFor?: string; keywords?: string[]; sample: ArchitectureDiagram };
export function validateArchitecture(spec: ArchitectureSpec, data: ArchitectureDiagram, icons?: Set<string>): string[];
export function renderArchitecture(spec: ArchitectureSpec, data: ArchitectureDiagram, ctx: ChartContext, options?: { icons?: Record<string, unknown>; bare?: boolean }): string;
/** The section without raw icon geometry: what get_guidelines("architecture") returns. */
export function architectureGuidelines(spec: ArchitectureSpec): ArchitectureGuidelines;
