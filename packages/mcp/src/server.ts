import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { architectureKit, architectureLink, renderArchitecture, renderArchitectureIllustration, listPeople, renderIllustrationSvg, slideKit, infographicsIndex, infographicRef, infographicRefs, renderInfographic, listIllustrations, listPartnerLogos, listProductLogos, listTechnologyLogos, listClientLogos, renderDocument, checkColor, renderDeck, layoutsData, layoutTemplate, chartImage, chartRef, chartRefs, dataviz, renderChart, suggestCharts, iconSvg, iconography, searchIcons, getMeta, getDataSections, getSection, listAssets, tokensCss, tokensDtcg } from "./brand.js";

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});

/** An illustration of equipment, described with simple shapes. */
const DRAWING = z.object({
  id: z.string().describe("Lower case, e.g. ball-mill"),
  label: z.string().optional().describe("Name of the equipment"),
  view: z.enum(["isometric", "2d"]),
  width: z.number().optional().describe("160 to 656 px; default 480"),
  points: z.array(z.object({ id: z.string().describe("One letter or number"), at: z.array(z.number()).describe("[x, y, z] in isometric, [x, y] in 2D"), marker: z.enum(["left", "right"]).optional() })).optional(),
  shapes: z.array(z.record(z.string(), z.any())).describe("Boxes, cylinders, rects, circles, polygons and lines; see illustrationDrawing in get_architecture_kit"),
});

/** Diagram data, for the SVG and for PowerPoint. */
const DIAGRAM = {
  title: z.string().describe("Diagram type and scope, e.g. 'Deployment architecture: hybrid plant and cloud'"),
  description: z.string().optional(),
  theme: z.enum(["light", "dark"]).optional(),
  size: z.enum(["standard", "slide"]).optional().describe("standard for documents and web; slide = full 16:9 deck slide with title and logo; the diagram is scaled as a whole, up or down, to the full width or height, and its arrangement never changes, unless the user asks to fill the space or improve the layout. For a diagram without a reference picture, follow the Fill the slide rule in the kit. data-smallest-text in the SVG is the smallest text size in px: under 10, tell the user (no description, artboard or ratio)"),
  type: z.enum(["sequence"]).optional().describe("sequence: children are participants, connectors are messages in time order (type reply for answers). Leave out for every other diagram."),
  layout: z.enum(["row", "column", "grid"]).optional().describe("Arrangement of the top level. Default row (left to right). grid: every child has col and row; use it to reproduce a given arrangement."),
  align: z.enum(["center", "top"]).optional().describe("Vertical alignment of the flow. Default center; top only when the user asks for it."),
  children: z.array(z.record(z.string(), z.any())).describe("Groups (with children) and nodes; every one needs id and title. A group hugs its content; give it height: 'full' only when the user asks for full height (in a grid: the full height of its row). A Faclon product shows its logo automatically when its title is the product name; otherwise set product (e.g. bruce-ai). A third-party system does the same with logo (e.g. aws). Swimlanes: groups of kind lane whose children have step. Tables: fields. An illustration is { id, title, illustration, points: { a: label }, faclon: [parts Faclon installs, e.g. its cameras; drawn in Brand] }"),
  connectors: z.array(z.record(z.string(), z.any())).optional().describe("{ from, to (element id, or 'id.point' for a point on an illustration), label?, type?: data | control | dependency | sync | redundant | tunnel | reply (sequence only), direction?: one | both | none, start?, end? (endings; one and many for data models), fromSide?, toSide?: left | right | top | bottom, through?: [ids of groups the line crosses without connecting to them] }"),
  illustrations: z.array(DRAWING).optional().describe("Equipment drawn for this diagram; use its id in a child's illustration field"),
  routing: z.enum(["rounded", "square", "straight", "bezier"]).optional().describe("Default rounded. bezier for hierarchies."),
  nodeFill: z.enum(["white", "subtle"]).optional(),
  artboard: z.union([z.literal("auto"), z.number()]).optional().describe("Fixed canvas width: auto, 1584, 1312 or 1080. Omit to fit the diagram."),
  ratio: z.enum(["16:9", "4:3", "2:1", "1:1"]).optional().describe("Needs artboard"),
  legend: z.record(z.string(), z.string()).optional().describe("Reword legend labels by id"),
  badgeLegend: z.record(z.string(), z.string()).optional().describe("What each badge means; required when nodes use badge"),
};

export function createServer() {
  const meta = getMeta();
  const sections = getDataSections();
  const ids = sections.map((s) => s.id) as [string, ...string[]];

  const server = new McpServer(
    { name: meta.mcp.serverName, version: meta.version },
    {
      instructions: `${meta.name} brand system. Before designing anything on-brand (UI, social posts, one-pagers, reports, decks), call get_brand_overview, then get_guidelines for each section you need, then get_tokens for exact values. Never invent colors, fonts or sizes not returned here; check any other colour with check_colour and flag off-palette ones. Every icon must come from search_icons + get_icon (the brand icon library); never draw icons or use another set. The one exception is Faclon products (I/O Sense, Bruce AI, DeepSense, I/O Connect, UNS, Foundry, Forge): wherever one is shown, use its logo from list_product_logos, never an icon. For any chart, start from list_chart_references / suggest_chart and follow get_chart_reference; for roadmaps, phases and other story graphics use list_infographics / get_infographic / render_infographic; for system, platform, deployment, workflow, operational or hierarchy diagrams use get_architecture_kit, then render_architecture_diagram (in a deck: render_deck with template deck-architecture-01, always a full 16:9 slide; when it is finished, always give the user the download link from export_architecture_diagram: editable PowerPoint, PNG or SVG), and never draw one by hand; when the user shares a picture of a diagram, its layout is final, unless the user asks to fill the space or improve the layout, so follow fromReference in that kit; to illustrate equipment in isometric or 2D, get the details from the user, then follow illustrationDrawing in that kit; reference images show layout only — always use Faclon colours. For slides and documents, use list_layout_templates / get_layout_template and the general rules in get_guidelines(\"layouts\"); when no template fits, build a new slide from get_slide_kit (colour roles + blocks) with render_deck rows. Backgrounds, borders and text always use the colour roles (bg-*, border-*, text-*). Colour names are Brand, Accent, Green, Red, Orange and Grey only (steps: Grey 700, Brand 500). Icons are text: colour every icon with the text role of its family and level (grey icon → text-grey-* / text-on-dark-*; brand icon → text-brand-* / text-on-dark-brand-*; green → text-green-*; orange → text-orange-*; red → text-red-*, and the on-dark versions on Dark). Colour hierarchy: Layer 1 is grey (slide/page backgrounds, grey cards, grey text and borders) and is the default; Layer 2 is Green (positive), Orange (at risk) and Red (wrong), used only to show an emotion or state in reserved places (chips, badges, tags, alert callouts, highlighted values), never as a slide background or decoration. Their backgrounds default to Subtle; do not use Intense for now. A chip = bg-<colour>-subtle + text-<colour>-normal (icon too) + border-<colour>; on Dark the on-dark versions (bg-on-dark-…, border-on-dark-…, text-on-dark-<colour>-*). Text sizes on slides follow the deck text-size roles (get_slide_kit.textSizes): nothing below 14 px, paragraphs 18–24 px. Sections marked "pending" have no approved guidance yet: say so instead of guessing.`,
    }
  );

  server.registerTool(
    "get_brand_overview",
    { title: "Brand overview", description: "Brand name, version and every guideline section with its status. Call first." },
    async () => text({ ...meta, sections })
  );

  server.registerTool(
    "get_guidelines",
    {
      title: "Get guidelines",
      description: `Full guidelines and tokens for one section: ${ids.join(", ")}.`,
      inputSchema: { section: z.enum(ids) },
    },
    async ({ section }) => text(getSection(section))
  );

  server.registerTool(
    "get_tokens",
    {
      title: "Get design tokens",
      description: "Exact design token values. format: 'css' (custom properties + type classes) or 'dtcg' (W3C design tokens JSON).",
      inputSchema: { format: z.enum(["css", "dtcg"]).default("css") },
    },
    async ({ format }) => text(format === "css" ? tokensCss() : tokensDtcg())
  );

  server.registerTool(
    "list_assets",
    {
      title: "List brand assets",
      description: "Downloadable brand files (logos, icons, illustrations, patterns, imagery). Paths are relative to the brand site URL.",
      inputSchema: { section: z.string().optional() },
    },
    async ({ section }) => text(listAssets(section))
  );

  const ico = iconography();

  server.registerTool(
    "search_icons",
    {
      title: "Search brand icons",
      description: `Find icons in the brand icon library (${ico.library.name}). Every icon in any design must come from here. Search by meaning, e.g. "home", "download", "factory". Returns icon names; pass one to get_icon.`,
      inputSchema: { query: z.string().describe("What the icon should show"), limit: z.number().int().min(1).max(100).default(20) },
    },
    async ({ query, limit }) => text(searchIcons(query, limit))
  );

  server.registerTool(
    "get_icon",
    {
      title: "Get brand icon SVG",
      description: `SVG for one icon. Colour defaults to the brand default (Grey); pass any hex (e.g. #1655F2) or palette ref (e.g. brand, grey-600) to suit where it is used. Sizes ${ico.sizes.join("/")}px, stroke ${ico.strokeWidths.join(" or ")}.`,
      inputSchema: {
        name: z.string().describe("Icon name from search_icons, e.g. house"),
        color: z.string().optional().describe("Hex (#1655F2) or palette ref (brand, grey-600). Omit for the default Grey."),
        size: z.number().int().min(8).max(512).optional(),
        strokeWidth: z.number().min(0.5).max(4).optional(),
      },
    },
    async ({ name, color, size, strokeWidth }) => {
      try {
        return text(iconSvg(name, { color, size, strokeWidth }));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  const dv = dataviz();
  const catIds = dv.categories.map((c) => c.id) as [string, ...string[]];

  server.registerTool(
    "list_chart_references",
    {
      title: "List chart references",
      description: `Brand chart reference library. Categories: ${dv.categories.map((c) => `${c.id} (${c.question})`).join("; ")}. Before making any chart, pick a reference here or with suggest_chart, then call get_chart_reference.`,
      inputSchema: { category: z.enum(catIds).optional() },
    },
    async ({ category }) =>
      text({
        categories: dv.categories,
        references: chartRefs()
          .filter((r) => !category || r.category === category)
          .map((r) => ({ id: r.id, title: r.title, category: r.category, type: r.type, whenToUse: r.whenToUse, notFor: r.notFor })),
      })
  );

  server.registerTool(
    "suggest_chart",
    {
      title: "Suggest a chart",
      description: "Describe the data or the question the chart must answer; returns matching chart references and categories.",
      inputSchema: { question: z.string() },
    },
    async ({ question }) => text(suggestCharts(question))
  );

  server.registerTool(
    "get_chart_reference",
    {
      title: "Get chart reference",
      description:
        "Full reference for one chart: when to use it, data shape, colour roles, type styles, layout, rules, the original reference image (layout only — its colours are not Faclon's) and a rendered Faclon SVG of the sample data.",
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      const ref = chartRef(id);
      const svg = renderChart(id);
      const img = chartImage(id);
      return {
        content: [
          { type: "text" as const, text: JSON.stringify({ ...ref, colorRoles: dv.principles.colorRoles, chartRules: dv.principles.rules }, null, 2) },
          { type: "text" as const, text: `Faclon rendering of the sample data (use this as the visual target):\n${svg}` },
          ...(img ? [{ type: "image" as const, data: img, mimeType: "image/png" }] : []),
        ],
      };
    }
  );

  server.registerTool(
    "render_chart",
    {
      title: "Render a brand chart",
      description: "Render a chart reference with your own data, in Faclon colours and type. Data must follow the reference's dataShape (see get_chart_reference). Returns SVG.",
      inputSchema: { id: z.string(), data: z.record(z.string(), z.any()) },
    },
    async ({ id, data }) => {
      try {
        return text(renderChart(id, data));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  const lay = layoutsData();
  const kindList = lay.families.map((f) => `${f.id}: ${f.kinds.map((k) => k.id).join(", ")}`).join("; ");

  server.registerTool(
    "list_layout_templates",
    {
      title: "List layout templates",
      description: `Ready-made layouts for decks and A4 documents (output: HTML). Kinds — ${kindList}. To make a deck slide or a document (e.g. "create a case study"), pick the template for that kind and keep its layout, logo, spacing and footer; change only the content. Read get_guidelines("layouts") for the general rules first.`,
      inputSchema: { family: z.string().optional().describe("deck or document"), kind: z.string().optional().describe("e.g. cover, thank-you, case-study") },
    },
    async ({ family, kind }) => {
      const list = lay.templates.filter((t) => (!family || t.family === family) && (!kind || t.kind === kind));
      return text({
        families: lay.families,
        templates: list.map((t) => ({ id: t.id, family: t.family, kind: t.kind, title: t.title, surface: t.surface, whenToUse: t.whenToUse })),
        ...(list.length ? {} : { note: "No templates for this yet. Follow the general layout rules and say that no approved template exists." }),
      });
    }
  );

  server.registerTool(
    "get_layout_template",
    {
      title: "Get layout template",
      description: "Full template: page size, grid, logo placement, fixed footer, slots and rules. Reproduce it exactly and change only the slot content.",
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      try {
        const t = layoutTemplate(id);
        const fam = lay.families.find((f) => f.id === t.family);
        return text({ template: t, master: fam?.master, page: fam?.page, generalRules: lay.general.rules });
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  const generic = lay.general.surfaces.map((x) => `${x.id} (${x.label})`).join(", ");
  server.registerTool(
    "render_deck",
    {
      title: "Render deck slides (HTML)",
      description: `Build slides as one HTML document (1920×1080 each) on the fixed deck master (add content.partner for a Faclon | partner co-brand lockup): logo top-right on the 50 px frame, title (Display/Small/Semibold) on the same 50 px margin, content starting 48 px below a two-line title. Every slide uses a generic layout: ${generic}; it sets background and logo version. Use a section template (list_layout_templates) when one exists; an architecture diagram always uses deck-architecture-01, whose SVG reports data-fill-width and data-fill-height. If data-layout-hint is present, follow the Fill the slide rule and render again. In the title, wrap the phrase to highlight in {curly braces}.`,
      inputSchema: {
        title: z.string().optional(),
        slides: z.array(
          z.object({
            layout: z.string().optional().describe("Generic layout: light (white), grey or dark. Default light."),
            template: z.string().optional().describe("Section template id from list_layout_templates, e.g. deck-cover-01"),
            content: z
              .object({
                title: z.string().optional().describe("Use {braces} to highlight a phrase and \\n for a new line"),
                highlight: z.string().optional(),
                body: z.string().optional().describe("HTML for the content area (generic layouts)"),
                client: z.string().optional().describe("Cover: client name chip"),
                subtitle: z.string().optional().describe("Cover: subtitle"),
                footer: z.string().optional().describe("Cover: footer line"),
                members: z
                  .array(z.object({ person: z.string().optional().describe("Person id from list_people: fills photo, name and role"), name: z.string().optional(), role: z.string().optional(), details: z.string().optional(), photo: z.string().optional(), logos: z.array(z.string()).optional() }))
                  .optional()
                  .describe("Team: up to 7 people"),
                partnerLogos: z.array(z.string()).optional().describe("Team: logo URLs for the last grid cell"),
                stats: z.array(z.object({ value: z.string(), label: z.string() })).optional().describe("Team: up to 4 key numbers"),
                pins: z.array(z.object({ label: z.string(), hq: z.boolean().optional() })).optional().describe("Team: up to 4 office locations"),
                map: z.string().optional().describe("Team: globe/map image URL"),
                industry: z.string().optional().describe("Clients: industry id from list_client_logos, e.g. metals"),
                partner: z
                  .union([z.string(), z.object({ src: z.string(), srcDark: z.string().optional(), name: z.string().optional() })])
                  .optional()
                  .describe("Co-branding: partner id from list_partner_logos (e.g. hpe) or logo URL(s); replaces the Faclon logo with the Faclon | partner lockup"),
                diagram: z.record(z.string(), z.any()).optional().describe("deck-architecture-01: diagram data as in render_architecture_diagram ({ children, connectors, legend… }); content.title is its title"),
                reference: z.string().optional().describe("deck-architecture-01: id of a reference diagram, to show its sample instead of diagram"),
                footnote: z.string().optional().describe("Source line at the bottom of the content area"),
                blocks: z.record(z.string(), z.any()).optional().describe("Block templates: per-block content keyed by block id (see the template's rows)"),
              })
              .passthrough()
              .optional(),
            rows: z.array(z.any()).optional().describe("New slide from blocks (see get_slide_kit): rows of columns of blocks; use with layout and content.title/footnote"),
          })
        ),
      },
    },
    async ({ slides, title }) => {
      try {
        return text(renderDeck(slides, title));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  server.registerTool(
    "render_document",
    {
      title: "Render A4 report pages (HTML)",
      description:
        "Build an A4 report/document as HTML from document templates (doc-report-cover, doc-report-contents, doc-report-divider, doc-report-content, doc-report-back-cover). Margins, header, footer, type and colours are fixed; only slot content changes. See get_layout_template for each template's slots. Never put confidential figures in unless the user supplies them. Add content.partner { src, srcDark? } on a page for the Faclon | partner co-brand lockup.",
      inputSchema: {
        title: z.string().optional(),
        pages: z.array(z.object({ template: z.string(), content: z.record(z.string(), z.any()).optional() })),
      },
    },
    async ({ pages, title }) => {
      try {
        return text(renderDocument(pages, title));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  server.registerTool(
    "list_client_logos",
    {
      title: "List client logos",
      description:
        "Faclon client logos by industry (e.g. metals, cement, automobile). Each has a public URL and its format; PNG/JPEG logos are tagged. For a client-logo slide use render_deck with template deck-clients-01 and content.industry.",
      inputSchema: { industry: z.string().optional() },
    },
    async ({ industry }) => text(listClientLogos(industry))
  );

  server.registerTool(
    "list_product_logos",
    {
      title: "List Faclon product logos",
      description: "Official logos of the Faclon products (I/O Sense, Bruce AI, DeepSense, I/O Connect, UNS, Foundry, Forge) with a public URL and the SVG, plus the rules. Use them whenever a product is shown in any design; never an icon in place of a product logo, and never recolour or redraw one. Diagrams (render_architecture_diagram), the product-stack slide and slide blocks (icon: product id) place them automatically.",
      inputSchema: {},
    },
    async () => text(listProductLogos())
  );

  server.registerTool(
    "list_technology_logos",
    {
      title: "List technology and vendor logos",
      description: "Logos of third-party platforms, vendors and software for architecture diagrams and slides (AWS, Azure, SAP, Siemens, Rockwell, PostgreSQL, Kafka, Power BI and more), with their rules. render_architecture_diagram places them automatically when a title is exactly the name; otherwise set logo to the id. If a system has no logo here, use its name with an icon; never draw a logo or copy one from an image.",
      inputSchema: { query: z.string().optional().describe("Part of a name, e.g. sql") },
    },
    async ({ query }) => text(listTechnologyLogos(query))
  );

  server.registerTool(
    "list_partner_logos",
    {
      title: "List partner logos",
      description: "Partner logos for co-branding (Faclon | partner lockup), with light and dark versions. Pass a partner id as content.partner in render_deck or render_document.",
      inputSchema: {},
    },
    async () => text(listPartnerLogos())
  );

  server.registerTool(
    "get_slide_kit",
    {
      title: "Slide kit: colour roles + blocks",
      description: "Everything needed to build a NEW deck slide when no template fits: the text sizes (role → type style, 14 px minimum), the colour roles (bg-*, border-*, text-* for Grey, Brand, Green, Orange and Red, with their use; icons take text roles), the three slide layouts, the rules, and the catalogue of content blocks with their data shapes. Then call render_deck with { layout, rows, content: { title, footnote } }. Colours are applied from the roles automatically; never pass colours.",
      inputSchema: {},
    },
    async () => text(slideKit())
  );

  server.registerTool(
    "list_infographics",
    {
      title: "List infographics",
      description: "Brand infographic references (roadmaps, phases, partner grids): story graphics with structure, built from Faclon colours, type scale and spacing tokens. Pick one here, read it with get_infographic, then render_infographic with the user's own content.",
      inputSchema: {},
    },
    async () => text({ ...infographicsIndex(), references: infographicRefs().map((r) => ({ id: r.id, title: r.title, category: r.category, whenToUse: r.whenToUse, notFor: r.notFor })) })
  );

  server.registerTool(
    "get_infographic",
    {
      title: "Get infographic reference",
      description: "Full infographic spec: when to use, data shape, sample, layout, type roles, colour tones, rules and the reference → Faclon mapping.",
      inputSchema: { id: z.string() },
    },
    async ({ id }) => text(infographicRef(id))
  );

  server.registerTool(
    "render_infographic",
    {
      title: "Render infographic",
      description: "Render an infographic reference as SVG in Faclon colours and type. Pass data following its dataShape (logos from list_client_logos / list_partner_logos); omit data to render the reference sample. Never change the user's words.",
      inputSchema: { id: z.string(), data: z.record(z.string(), z.any()).optional() },
    },
    async ({ id, data }) => {
      try { return text(renderInfographic(id, data)); } catch (e) { return text(`Error: ${(e as Error).message}`); }
    }
  );

  server.registerTool(
    "get_architecture_kit",
    {
      title: "Architecture diagram kit",
      description: "Everything needed to draw an architecture diagram (system context, platform, deployment, network zones, data flow): rules, node formats, shapes and line styles, group and connector kinds, endings, routing, badges, artboards, the data shape, the architecture icon set, illustrationDrawing (how to create an isometric or 2D illustration of the user's equipment, what to ask them first, and two example descriptions), illustrations (finished drawings that show the style, not a set to pick from) fromReference (how to recreate a diagram from a picture), and thirteen reference diagrams with sample data (platform, deployment, vision, context, workflow, operational, hierarchy, swimlane, sequence, network, data model, rollout, before and after). Call before render_architecture_diagram. The written guide (typography, spacing, color, alignment, do and don't) is get_guidelines(\"architecture\").",
      inputSchema: {},
    },
    async () => text(JSON.stringify(architectureKit())) // compact: this is the largest answer
  );

  server.registerTool(
    "render_architecture_diagram",
    {
      title: "Render architecture diagram",
      description: "Render an architecture diagram as SVG in Faclon colours and type. Describe only the structure (groups, nodes, connectors, following get_architecture_kit's dataShape); layout, connector routing and the legend are automatic. When the user shares a picture (screenshot, old slide, whiteboard photo), its layout is final, unless the user asks to fill the space or improve the layout. Follow fromReference in the kit: keep every box in the same place with layout grid (col, row) or the same rows and columns, never stack a horizontal arrangement vertically or the other way round, keep every connector between the same boxes and sides (fromSide, toSide), then compare the result with the picture. A slide reports data-fill-width and data-fill-height, the share of the area below the title that the diagram fills. If data-layout-hint is present, follow the Fill the slide rule and render again. Never restyle or redraw parts by hand, draw equipment only by describing it in illustrations (see illustrationDrawing in the kit) from the details the user gave, asking for what is missing instead of guessing or substituting an example, and never invent systems, protocols, counts or statuses the user did not give. For a deck, use render_deck with template deck-architecture-01 and content { title, diagram }: a 16:9 slide with the deck's title, margins and Faclon logo. size 'slide' returns that same slide as one 1920×1080 SVG picture, for Google Slides or Figma; never put it inside another slide. When the diagram is finished, always call export_architecture_diagram with the same data, so the user can download it as editable PowerPoint, PNG or SVG.",
      inputSchema: DIAGRAM,
    },
    async (data) => {
      try {
        return text(renderArchitecture(data));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  server.registerTool(
    "export_architecture_diagram",
    {
      title: "Download architecture diagram (PowerPoint, PNG, SVG)",
      description: "Give the user their finished architecture diagram as files: an editable PowerPoint slide (real shapes with their text inside, connectors attached to the boxes, title and Faclon logo), a PNG or an SVG. Call it at the end of every architecture diagram, without being asked, and again after every change; also whenever the user asks for PowerPoint, PPT, PNG, SVG, a download or an editable version. First render and check the diagram with render_architecture_diagram (size slide), then pass exactly the same data here. Returns a link to a page with a preview and three buttons: Download PowerPoint, Download PNG, Download SVG. Give the user that link complete and unchanged, as a clickable link, and name the three formats; never shorten, retype or summarise it, and never build a .pptx of the diagram yourself. The diagram travels inside the link and is not stored, so anyone with the link can see it.",
      inputSchema: DIAGRAM,
    },
    async (data) => {
      try {
        return text(architectureLink(data));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  server.registerTool(
    "render_architecture_illustration",
    {
      title: "Create equipment illustration",
      description: "Draw one piece of equipment as an isometric or 2D SVG in Faclon style, to check it or use it on its own. First collect the details in illustrationDrawing.ask (get_architecture_kit) from the user and ask for any that are missing; never invent equipment, parts or what Faclon installs. Describe it with simple shapes only: angles, light, tones and outlines are automatic. Look at the result, refine the shapes until the equipment is recognisable, then pass the same description in illustrations of render_architecture_diagram.",
      inputSchema: { ...DRAWING.shape, theme: z.enum(["light", "dark"]).optional(), faclon: z.array(z.string()).optional().describe("Parts Faclon installs, drawn in Brand"), background: z.boolean().optional().describe("false for a transparent background") },
    },
    async (data) => {
      try {
        return text(renderArchitectureIllustration(data));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  server.registerTool(
    "list_illustrations",
    {
      title: "List illustrations",
      description: "Brand illustrations (e.g. the Faclon product stack) with public SVG URLs, layers, intended background and colour notes. Use them as provided; never redraw or recolour.",
      inputSchema: {},
    },
    async () => text(listIllustrations())
  );

  server.registerTool(
    "list_people",
    {
      title: "List people (photos)",
      description: "Faclon people with name, role and photo URLs (cut-out with transparent background, and the original). In render_deck team slides pass members[].person = id to place the photo, name and role. Never edit a person's photo; ask before using anyone not listed.",
      inputSchema: {},
    },
    async () => text(listPeople())
  );

  server.registerTool(
    "render_illustration",
    {
      title: "Render vector illustration",
      description: "Render a vector illustration as SVG in the brand colour roles: globe (variant dark | brand) or presence (dotted world map with office pins; variant light, for White and Grey). Set background true to include the slide colour.",
      inputSchema: { id: z.string(), variant: z.string().default("dark"), background: z.boolean().optional() },
    },
    async ({ id, variant, background }) => {
      try { return text(renderIllustrationSvg(id, variant, background ?? false)); } catch (e) { return text(`Error: ${(e as Error).message}`); }
    }
  );

  server.registerTool(
    "check_colour",
    {
      title: "Check a colour against the palette",
      description: "Is this hex in the Faclon palette? If not, it returns the nearest palette colours. Use before any colour you did not get from this MCP, and flag off-palette colours to the user instead of using them.",
      inputSchema: { hex: z.string().describe("e.g. #192839") },
    },
    async ({ hex }) => {
      try {
        return text(checkColor(hex));
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
      }
    }
  );

  for (const s of sections) {
    server.registerResource(
      s.id,
      `brand://guidelines/${s.id}`,
      { title: s.title, description: s.summary, mimeType: "application/json" },
      async (uri) => ({ contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(getSection(s.id), null, 2) }] })
    );
  }

  return server;
}
