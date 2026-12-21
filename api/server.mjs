// Vercel serverless entry: the same Express app that serves the MCP (/mcp), JSON API,
// tokens and brand assets locally. The website itself is served as static files.
import app from "../packages/mcp/dist/http.js";

export default app;
