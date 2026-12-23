# Brand system — guidelines site + MCP

One source of truth (`brand/`) feeds both the website and the MCP server.

```
brand/              JSON guidelines per section + assets/  ← edit here
packages/core/      Shared brand logic (colour refs, RGB/CMYK, type styles, tokens, checks)
packages/mcp/       MCP server (Streamable HTTP at /mcp, and stdio) + JSON API, serves the site
apps/site/          Guidelines website (Vite + React), themed from brand tokens.
                    Sidebar sections come from brand/sections.json (id, title, subsections).
```

## Run
```bash
npm install
npm run build
npm start            # http://localhost:8787  (site + MCP at /mcp)
npm run dev          # site dev server on :5173 (run `npm run dev:mcp` alongside for the API)
```

## MCP
- Remote: `claude mcp add --transport http brand-design http://localhost:8787/mcp`
- Local stdio: `node packages/mcp/dist/stdio.js`
- Tools: `get_brand_overview`, `get_guidelines`, `get_tokens` (css | dtcg), `list_assets`
- Architecture diagrams: `get_architecture_kit`, `render_architecture_diagram`
- Resources: `brand://guidelines/<section>`

Guideline JSON is read on every request, so edits in `brand/` go live in the MCP without restart.
Set `brand/brand.json → mcp.publicUrl` to the deployed URL once hosted.

## Everything links to brand/
Nothing in the site or MCP stores a colour or font. Palette cards, colour tables, logo variants, the site theme and
the sidebar logo all hold references (`"brand"` = Brand family base step, `"neutral-100"` = one step) resolved by
`@brand/core`. Change a hex, a base step or a typeface in `brand/` and everything follows.

```bash
npm run check   # fails if any reference no longer resolves (also runs before every build)
```
The MCP reads `brand/` live; the website picks up changes on `npm run build` (or instantly with `npm run dev`).

## Hosting (Vercel)
Live: https://faclon-brand-guidelines.vercel.app — MCP endpoint: https://faclon-brand-guidelines.vercel.app/mcp

The site is static (`apps/site/dist`); `/mcp`, `/api/*`, `/tokens.*` and `/brand-assets/*` run as one function (`api/server.mjs`, see `vercel.json`).
```bash
vercel deploy --prod    # from the project folder (already linked to faclon-brand-guidelines)
```
`.vercelignore` keeps local-only files out of the upload (e.g. reference images that show confidential figures).
