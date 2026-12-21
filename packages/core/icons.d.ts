import type { ColorData } from "./index";
export type IconNode = [string, Record<string, string | number>][];
export type IconographyData = {
  library: { name: string; package: string; version: string; license: string; url: string; grid: number };
  defaults: { color: string; size: number; strokeWidth: number };
  sizes: number[];
  strokeWidths: number[];
  rules: string[];
};
export function pascalName(name: string): string;
export function iconHex(iconography: IconographyData, color: ColorData, value?: string): string;
export function iconSvg(name: string, node: IconNode, opts?: { color?: string; size?: number; strokeWidth?: number }): string;
export function searchIcons(nodes: Record<string, IconNode>, tags: Record<string, string[]>, query?: string, limit?: number): string[];
