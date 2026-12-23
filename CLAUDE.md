# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Faclon Labs brand guidelines: the JSON and assets in `brand/` are the single source of truth, feeding both a website and an MCP server that AI tools use to design on-brand.

## Commands

```bash
npm install
npm run check        # brand consistency check (scripts/check-brand.mjs); fails on any broken reference
npm test             # renderer tests for architecture slides (node --test, packages/core/test)
npm run build        # check, then packages/mcp (tsc), then apps/site (tsc -b && vite build)
npm start            # built site + MCP + API on http://localhost:8787 (PORT, BRAND_DIR, SITE_DIR override)
npm run dev          # site dev server on :5173; proxies /mcp, /api, /tokens.*, /brand-assets to :8787
npm run dev:mcp      # MCP/API with tsx watch on :8787; run alongside `npm run dev`
npm run mcp:stdio    # stdio MCP server (needs a build)
npm run inspect      # MCP Inspector against the stdio server (needs a build)
```

There is no linter. `npm test` covers how architecture diagrams fill a slide and route lines; `npm run check` is the main test: it renders every chart, infographic, deck and document template with its sample data. Type errors only surface in `npm run build`.

## Architecture

```
brand/*.json + assets/ ──> packages/core (pure functions) ──┬─> packages/mcp  (reads brand/ from disk on every call)
                                                            └─> apps/site     (imports brand/ at build time)
```

- **`packages/core`** is plain ESM JavaScript with no build step and hand-written `.d.ts` files: update the matching `.d.ts` when changing an export. It must stay free of filesystem and DOM access because it runs in both Node and the browser; callers pass in the brand JSON. It holds reference resolution and tokens (`index.js`), and the renderers that return SVG or HTML strings (`charts`, `infographics`, `layouts`, `blocks`, `illustrations`, `icons`, `architecture`).
- **`packages/mcp`**: `brand.ts` loads and resolves the JSON, `server.ts` registers the tools and the `brand://guidelines/<section>` resources, `http.ts` is the Express app (stateless, new server per `/mcp` request) and `stdio.ts` the stdio entry.
- **`apps/site`**: `src/brand.ts` is the site's equivalent of the MCP's `brand.ts`. **The two are parallel wiring**: a new brand file or a new input to a renderer has to be added to both. The site's "Raw data" view is meant to show exactly what `get_guidelines` returns. `applyTheme()` injects the same CSS as `/tokens.css`, so the site wears the live brand tokens.
- **Vercel**: `api/server.mjs` re-exports the Express app as one function; the site is served statically. New API routes need a rewrite in `vercel.json`, and new files read at runtime outside `brand/` or `packages/core/` need adding to its `includeFiles`.

### References, not values

Brand data stores names, which core resolves at render time:

- **Colours** (`resolveColor`): a family (`brand` = its base step), a step (`grey-100`), an alpha step, or a role from `color.json → usage` (`bg-*`, `border-*`, `text-*`).
- **Spacing, radius, border width** (`resolveTokens`): `space-5`, `radius-medium`, `border-width-thin` from `foundations.json`.
- **Type styles**: `<group>-<size>-<weight>`, e.g. `display-small-semibold`, from `typography.json`; the CSS class is `type-<style>`.

`npm run check` enforces this. Rules that commonly trip it:

- No hex in brand JSON that is not in the palette.
- No raw numbers for gap/pad/margin keys in layouts, logo or chart JSON, and no literal `gap:12px`-style CSS in `layouts.js` or `charts.js`; use `sp("space-*")`.
- Deck slides use colour *roles* for backgrounds and borders, not palette steps, and no text style below the deck minimum size.
- It finds the site's type styles, font roles and `siteThemeRefs` by regex over `apps/site/src`, so write those names out literally.

The off-palette, token and spacing scans do not cover `brand/infographics/*.json`; those are only checked by rendering them.

### Adding things

- **Chart or infographic**: add `brand/data-viz/<id>.json` or `brand/infographics/<id>.json` and list the id in `references` in `data-viz.json` / `infographics.json` (unlisted files are ignored). Its `type` selects the renderer in `renderers` (`charts.js`) or `infographicRenderers` (`infographics.js`).
- **Architecture diagram**: add `brand/architecture/<id>.json` and list it in `references` in `architecture.json`. Data describes structure only; `architecture.js` does layout, connector routing and the legend, so fix a bad-looking diagram in the renderer or by restructuring the data, not with coordinates. The written guide is `guide` in `architecture.json`; its figures are drawn by `architecture-figures.js` with the same pen as real diagrams, and every figure id must appear in both (the check enforces it). Illustrations of equipment are made per diagram, not picked from a library: `illustrationDrawing` in `architecture.json` defines the shapes, and `architecture-drawing.js` turns such a description (`illustrations` in the diagram data) into geometry. The two finished drawings in `brand/architecture-illustrations.json` are style examples: paths filled with neutral tone names that each theme maps to a grey (`themes.*.illustration`), or to Brand for parts Faclon installs (`illustrationFaclon`), never colours; every loader of `architecture.json` also attaches them as `illustrations`. `icons` in `architecture.json` is embedded Lucide geometry for the names in `iconSet` and `badges`; the check compares it with `lucide-static`.
- **Architecture diagram on a slide**: always `renderArchitectureSlide` (SVG) or the `deck-architecture-01` template (HTML) in `layouts.js`. Both take title, logo, margins and the gap below the title from the deck master; `fitArchitecture` takes the first of `slide.steps` in `architecture.json` that fits. The diagram is then scaled as a whole, up or down (`drawToFit`, at most `slide.maxScale`) to the full width or height; boxes always hug their content, so never stretch a group to fill space. The arrangement in the data is final: nothing in the renderer may turn or reorder it. A slide reports how much of the area it fills (`data-fill-width`, `data-fill-height`, and `data-layout-hint` below the targets in `slide.fill`); rearranging is the client's job, by the "Fill the slide" rule.
- **Diagram as PowerPoint**: `architecturePptx` (`packages/core/pptx.js`) reads the slide SVG drawn with `annotate: true`, which wraps nodes, groups, lines and labels in `data-*` groups (`tag` in `architecturePen`), and writes DrawingML: text inside the shapes, native connectors glued to connection sites, zip without a library. A new kind of shape in the pen therefore needs a look in the export too; without `annotate` the SVG must not change. It runs in the browser only (`apps/site/src/diagramFiles.ts` turns gradient logos into PNG, and makes the PNG download with the brand fonts embedded). `render_architecture_diagram` and `render_deck` end their result with a link to the `/diagram` page with the gzipped data after `#`, so diagrams never reach a server log. LibreOffice re-routes glued connectors, so do not judge line routes by its preview.
- **Deck or A4 template**: add to `templates` in `brand/layouts.json`. Prefer `"renderer": "blocks"`, which composes `rows` from the block catalogue (`packages/core/blocks.js`) and needs no code. Other `renderer` values are dispatched in `renderSlide` (`layouts.js`).
- **Product logo**: `products` in `logo.json` holds the artwork; the file in `brand/assets/logos/products/` must be exactly what `productSvg` (`packages/core/products.js`) returns, and the check compares them. Third-party logos are not stored (by decision): `logo` on a node is an https address that `withLogos` (`packages/core/logos.js`) fetches when the diagram is drawn, only from `logos.hosts` in `architecture.json`, and places as an image so SVG code from the web never runs. Every loader builds the architecture spec with `assembleArchitecture`, so a Faclon box or group named after a product (or with `product`) draws the logo in place of an icon. Their colours are outside the palette on purpose and stay inside the artwork.
- **Section**: add to `brand/sections.json`, which drives the sidebar, the routes and the MCP section list. Unless it has `"kind": "page"` (site-only), it also needs `brand/<id>.json`. Register its data in the site's `brand.ts` and its UI in `renderers` in `SectionPage.tsx`; subsections without UI show a "pending" block. A subsection with a third element `"page"` gets its own route via `subPages`.

Clients can cache the tool list, descriptions and server instructions until the user reconnects, while results are always current. So prefer extending an existing tool, its result or the brand data over adding a tool, and never rename or remove a tool without reason.

MCP tool descriptions and server instructions in `server.ts` are what steer client agents, so keep them in step with changes to tools, rules or templates. The tool list in `README.md` is incomplete; `server.ts` is authoritative.

## Deployment and confidentiality

- Every push to `main` deploys to production (https://faclon-brand-guidelines.vercel.app) through `.github/workflows/deploy.yml`; pull requests get a preview.
- Everything under `brand/assets/` is served publicly. `brand/assets/data-viz/market-size-01.webp` shows confidential company figures and is deliberately in both `.gitignore` and `.vercelignore`: never commit it. Samples use placeholders such as `XX×` instead of real figures.
