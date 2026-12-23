import type { ArchitectureSpec } from "./architecture";
import type { ChartContext } from "./charts";
export const architectureFigures: Record<string, { w?: number; h?: number; theme?: string }>;
/** One figure of the architecture guide as SVG. */
export function renderArchitectureFigure(spec: ArchitectureSpec, id: string, ctx: ChartContext, options: { logo: unknown; theme?: string }): string;
