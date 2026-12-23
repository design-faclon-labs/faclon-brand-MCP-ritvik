import * as core from "@brand/core";
import meta from "@brand/brand.json";
import sections from "@brand/sections.json";
import typography from "@brand/typography.json";
import color from "@brand/color.json";
import logo from "@brand/logo.json";
import iconography from "@brand/iconography.json";
import illustration from "@brand/illustration.json";
import * as icons from "@brand/core/icons";
import * as charts from "@brand/core/charts";
import * as infographicsCore from "@brand/core/infographics";
import * as architectureCore from "@brand/core/architecture";
import * as architectureFiguresCore from "@brand/core/architecture-figures";
import technologiesJson from "@brand/technologies.json";
import type { TechnologyLogos } from "@brand/core/products";
import architectureJson from "@brand/architecture.json";
import architectureIllustrations from "@brand/architecture-illustrations.json";
import infographicsJson from "@brand/infographics.json";
import globeDots from "@brand/assets/illustrations/globe-dots.json";
import worldDots from "@brand/assets/illustrations/world-dots.json";
import * as illustrationsCore from "@brand/core/illustrations";
import * as layoutsCore from "@brand/core/layouts";
import dataVizJson from "@brand/data-viz.json";
import imagery from "@brand/imagery.json";
import messaging from "@brand/messaging.json";
import textures from "@brand/textures.json";
import layoutsJson from "@brand/layouts.json";
import foundationsJson from "@brand/foundations.json";
import clientsJson from "@brand/clients.json";
import partnersJson from "@brand/partners.json";
import peopleJson from "@brand/people.json";

export type Section = { id: string; title: string; summary: string; status: string; kind?: string; subsections: [string, string, string?][] };
export type Family = { name: string; fallback: string; roles: string[]; weights: number[]; source?: string; license?: string };
export type TypeSize = { token: string; label: string; size: number; lineHeight: number };
export type TypeGroup = { id: string; title: string; family: string; weights: number[]; use?: string; sizes: TypeSize[] };

export const brand = meta;
export const sectionList = sections as unknown as Section[];
export const data: Record<string, unknown> = {
  messaging, logo, color, typography, textures, iconography, illustration, "data-viz": dataVizJson, imagery, layouts: layoutsJson,
};
export const type = typography as unknown as {
  families: Record<string, Family>; weightNames: Record<string, string>; groups: TypeGroup[]; rules: string[]; platform: string;
};
export const weightName = (w: number) => type.weightNames[String(w)];
export const styleClass = (token: string, w: number) => `type-${token}-${weightName(w).toLowerCase().replace(/\s+/g, "-")}`;
export type { ColorGroup } from "@brand/core";
type ColorData = Parameters<typeof core.colorTokens>[0];
type TypeData = Parameters<typeof core.typeStyles>[0];

/** Colour section with palette/values refs filled in from the live ramps. */
export const colors = core.resolveColorSection(color as unknown as ColorData) as ReturnType<typeof core.resolveColorSection<ColorData>> & { rules: string[] };
const typeData = typography as unknown as TypeData;
/** Spacing, radius, border width and elevation; templates refer to these by token name. */
export const foundations = foundationsJson as unknown as core.FoundationsData;
export const foundationsResolved = core.resolveFoundations(foundations, colors as unknown as ColorData);
data.foundations = foundationsResolved;
// The site's raw-data view shows what the MCP returns: resolved, not stored refs.
data.color = colors;
export const logoData = core.resolveLogoSection(logo as unknown as core.LogoData, colors);
data.logo = logoData;
export const iconData = iconography as unknown as icons.IconographyData;
/** Default icon colour (Grey), resolved from the palette. */
export const iconDefaultHex = icons.iconHex(iconData, colors);
data.iconography = { ...iconData, defaults: { ...iconData.defaults, colorHex: iconDefaultHex } };

/**
 * How this website wears the brand. Site-only roles, each pointing at a brand colour reference.
 * "brand" means the Brand family's base step, so changing the base (or its hex) re-colours the site and logo.
 */
export const siteThemeRefs: Record<string, string> = {
  ink: "grey-1300",
  paper: "grey-50",
  panel: "grey-100",
  mist: "grey-200",
  line: "grey-200",
  muted: "grey-700",
  white: "grey-0",
  accent: "brand",
  "accent-2": "accent",
};
export const siteTheme: Record<string, string> = Object.fromEntries(
  Object.entries(siteThemeRefs).map(([k, ref]) => [k, core.resolveColor(colors, ref).hex])
);

export const mcpUrl = () =>
  typeof window !== "undefined" && !location.origin.includes("5173") ? `${location.origin}/mcp` : brand.mcp.publicUrl;

/** Applies brand tokens to the site itself, so the site always wears the current brand. */
export function applyTheme() {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(siteTheme)) root.setProperty(`--color-${k}`, v);
  // Exactly the MCP's tokens.css: every colour, font role and type style class.
  const style = document.createElement("style");
  style.textContent = core.tokensCss(typeData, colors, foundations);
  document.head.appendChild(style);
  const fams = [...new Set(Object.values(type.families).filter((f) => f.source?.includes("fonts.google")))];
  if (fams.length) {
    const q = fams.map((f) => `family=${f.name.replace(/ /g, "+")}:wght@${f.weights.join(";")}`).join("&");
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${q}&display=swap`;
    document.head.appendChild(link);
  }
  document.title = `${brand.name} — Brand Guidelines`;
}

// ---- Data visualisation ----
export const dataviz = dataVizJson as unknown as charts.DataVizData;
const refFiles = import.meta.glob("../../../brand/data-viz/*.json", { eager: true, import: "default" }) as Record<string, charts.ChartReference>;
const refById = Object.fromEntries(Object.values(refFiles).map((r) => [r.id, r]));
/** References in the order listed in data-viz.json. */
export const chartRefs: charts.ChartReference[] = dataviz.references.map((id) => refById[id]).filter(Boolean);
export const chartRoles = dataviz.principles.colorRoles.map((r) => ({ ...r, hex: core.resolveColor(colors, r.ref).hex }));
export const chartCtx = charts.chartContext({ color: colors, typo: typeData, dataviz, foundations });
data["data-viz"] = { ...dataviz, principles: { ...dataviz.principles, colorRoles: chartRoles } };

// ---- Infographics ----
export const infographics = infographicsJson as unknown as { references: string[]; categories: { id: string; title: string; question: string }[]; rules: string[] };
const infFiles = import.meta.glob("../../../brand/infographics/*.json", { eager: true, import: "default" }) as Record<string, infographicsCore.InfographicReference>;
const infById = Object.fromEntries(Object.values(infFiles).map((r) => [r.id, r]));
export const infographicRefs: infographicsCore.InfographicReference[] = infographics.references.map((id) => infById[id]).filter(Boolean);
export const assetUrl = (file: string) => "/" + file.replace(/^brand\/assets\//, "brand-assets/");
data.infographics = infographics;

// ---- Architecture diagrams ----
export const technologies = technologiesJson as unknown as TechnologyLogos;
export const architecture = architectureCore.assembleArchitecture({ architecture: architectureJson, illustrations: architectureIllustrations, logo, technologies });
const archFiles = import.meta.glob("../../../brand/architecture/*.json", { eager: true, import: "default" }) as Record<string, architectureCore.ArchitectureReference>;
const archById = Object.fromEntries(Object.values(archFiles).map((r) => [r.id, r]));
export const architectureRefs: architectureCore.ArchitectureReference[] = architecture.references.map((id) => archById[id]).filter(Boolean);
/** One guide figure, drawn with the live brand colours. */
export const architectureFigure = (id: string) => architectureFiguresCore.renderArchitectureFigure(architecture, id, chartCtx, { logo });
data.architecture = architectureCore.architectureGuidelines(architecture);

// ---- Layouts ----
export const layouts = layoutsJson as unknown as layoutsCore.LayoutsData;
export const surfaces = layoutsCore.resolveSurfaces(layouts, colors, logo as unknown as core.LogoData);
data.layouts = layoutsCore.resolveLayoutsSection(layouts, colors, logo as unknown as core.LogoData);
export const clients = clientsJson as unknown as layoutsCore.ClientsData & { approval?: string };
data.clients = clients;
export const partners = partnersJson as unknown as layoutsCore.PartnersData;
data.partners = partners;
export const people = peopleJson as unknown as { people: { id: string; name: string; role: string | null; group: string; photo: string; cutout: string; note?: string }[]; groups: { id: string; title: string }[]; rules: string[] };
export const brandForLayouts = { people, color: colors, typo: typeData, logo: logo as unknown as core.LogoData, foundations, clients, partners, assetBase: "", charts: { dataviz, refs: refById }, illustrations: { items: (illustration as unknown as { items: unknown[] }).items, geometry: { globe: globeDots as unknown as illustrationsCore.GlobeGeometry, presence: worldDots } }, architecture, architectureRefs: archById };

/** Render a vector illustration variant (e.g. the globe) from geometry + colour roles. */
export function illustrationSvg(item: { id: string; renderer?: string; variants?: Record<string, unknown> }, variant: string, background = true) {
  const geometry = { globe: globeDots, presence: worldDots }[item.id as "globe" | "presence"];
  return illustrationsCore.renderIllustration(item, geometry, variant, colors, { background, typo: typeData, foundations });
}
