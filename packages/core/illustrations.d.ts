import type { ColorData } from "./index";
export type GlobeGeometry = { width: number; height: number; dots: [number, number, number, number][] };
export type IllustrationVariant = { label?: string; background?: string; fill: { type: "radial" | "dot-linear"; cx?: number; cy?: number; r?: number; stops: [string, number][] } };
export function globeSvg(geometry: GlobeGeometry, variant: IllustrationVariant & { id?: string }, color: ColorData, options?: { background?: boolean; id?: string; width?: number; height?: number }): string;
export function presenceSvg(geometry: any, variant: any, color: ColorData, typo: any, pins?: any[], options?: any): string;
export function renderIllustration(item: any, geometry: any, variantId: string, color: ColorData, options?: { background?: boolean; id?: string; width?: number; height?: number; typo?: any; pins?: any[]; foundations?: any }): string;
