import type { ColorData, TypeData } from "./index";
export type DataVizData = {
  principles: {
    colorRoles: { role: string; label: string; ref: string; use: string }[];
    bandOpacity: Record<string, number>;
    text: { ink: string; muted: string; strong: string };
    axis: string; chip: { background: string; border: string; text: string }; background: string;
    rules: string[];
  };
  categories: { id: string; title: string; question: string; types: string[] }[];
  references: string[];
};
export type ChartReference = {
  id: string; title: string; category: string; type: string; image: string;
  whenToUse: string; notFor?: string; keywords?: string[];
  dataShape: unknown; sample: any; typography: Record<string, string>; layout: Record<string, any>; rules: string[]; tones?: Record<string, any>; accents?: Record<string, string>;
};
export type ChartContext = ReturnType<typeof chartContext>;
export function chartContext(b: { color: ColorData; typo: TypeData; dataviz: DataVizData; foundations?: import('./index').FoundationsData }): {
  foundations?: import('./index').FoundationsData;
  hex: (ref: string) => string; solid: (ref: string, on: string) => string; font: (n: string) => { family: string; size: number; weight: number; lineHeight: number };
  roles: Record<string, string>; bandOpacity: Record<string, number>; ink: string; muted: string; strong: string; axis: string; background: string;
  chip: { bg: string; border: string; text: string };
};
export function marketSizeSvg(ref: ChartReference, data: any, ctx: ChartContext): string;
export function growthFlowSvg(ref: ChartReference, data: any, ctx: ChartContext): string;
export function renderChart(ref: ChartReference, data: any, ctx: ChartContext): string;
export function suggestCharts(question: string, refs: ChartReference[], categories: DataVizData["categories"]): {
  references: { id: string; title: string; category: string; whenToUse: string; score: number }[];
  categories: (DataVizData["categories"][number] & { score: number })[];
};

export function crossoverSvg(ref: ChartReference, data: unknown, ctx: ChartContext): string;
export function phasedColumnsSvg(ref: ChartReference, data: unknown, ctx: ChartContext): string;
export function milestoneBarsSvg(ref: ChartReference, data: unknown, ctx: ChartContext): string;
export function bracketColumnsSvg(ref: ChartReference, data: unknown, ctx: ChartContext): string;
export function lineAreaSvg(ref: ChartReference, data: unknown, ctx: ChartContext): string;
export function chasmSvg(ref: ChartReference, data: unknown, ctx: ChartContext): string;
