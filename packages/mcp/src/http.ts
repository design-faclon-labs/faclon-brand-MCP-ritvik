import express from "express";
import cors from "cors";
import { existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";
import { BRAND_DIR, getMeta, getSections, getSection, listAssets, tokensCss, tokensDtcg } from "./brand.js";

const here = dirname(fileURLToPath(import.meta.url));
const SITE_DIR = resolve(process.env.SITE_DIR ?? join(here, "../../../apps/site/dist"));
const PORT = Number(process.env.PORT ?? 8787);

const app = express();
app.use(cors({ exposedHeaders: ["Mcp-Session-Id"] }));
app.use(express.json({ limit: "4mb" }));

// MCP endpoint (stateless Streamable HTTP): a fresh server per request.
app.post("/mcp", async (req, res) => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
  }
});
const notAllowed: express.RequestHandler = (_req, res) => {
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
};
app.get("/mcp", (req, res, next) => (req.accepts(["text/html", "text/event-stream"]) === "text/html" ? res.redirect("/ai-guidelines") : notAllowed(req, res, next)));
app.delete("/mcp", notAllowed);

// JSON API for the website and other tools.
app.get("/api/brand", (_req, res) => {
  res.json({ ...getMeta(), sections: getSections() });
});
app.get("/api/guidelines/:section", (req, res) => {
  try {
    res.json(getSection(req.params.section));
  } catch {
    res.status(404).json({ error: "Unknown section" });
  }
});
app.get("/api/assets", (req, res) => {
  res.json(listAssets(req.query.section as string | undefined));
});
app.get("/tokens.css", (_req, res) => {
  res.type("text/css").send(tokensCss());
});
app.get("/tokens.json", (_req, res) => {
  res.json(tokensDtcg());
});
app.use("/brand-assets", express.static(join(BRAND_DIR, "assets")));

// Website (built SPA).
if (existsSync(SITE_DIR)) {
  app.use(express.static(SITE_DIR));
  app.get(/^\/(?!mcp|api|brand-assets).*/, (_req, res) => res.sendFile(join(SITE_DIR, "index.html")));
}

// On Vercel the app is exported as a serverless function (api/server.mjs); locally it listens.
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Brand site + MCP on http://localhost:${PORT}  (MCP: /mcp)`);
  });
}

export default app;
