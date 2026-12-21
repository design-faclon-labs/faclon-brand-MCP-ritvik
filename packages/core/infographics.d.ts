import type { ChartContext } from "./charts";
export type InfographicReference = { id: string; title: string; category: string; type: string; image?: string; whenToUse: string; notFor?: string; keywords?: string[]; rules: string[]; sample: unknown; mapping?: Record<string, string>; [k: string]: unknown };
export function phaseRoadmapSvg(ref: InfographicReference, data: any, ctx: ChartContext, options?: { assetUrl?: (file: string) => string }): string;
export const infographicRenderers: Record<string, typeof phaseRoadmapSvg>;
export function renderInfographic(ref: InfographicReference, data: any, ctx: ChartContext, options?: { assetUrl?: (file: string) => string }): string;
export function infographicFiles(data: any): string[];
