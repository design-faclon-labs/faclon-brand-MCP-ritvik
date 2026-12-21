import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const brand = fileURLToPath(new URL("../../brand", import.meta.url));
const api = "http://localhost:8787";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: [{ find: /^@brand\/(.+\.json)$/, replacement: `${brand}/$1` }] },
  server: {
    port: 5173,
    fs: { allow: ["../.."] },
    proxy: { "/mcp": api, "/api": api, "/tokens.css": api, "/tokens.json": api, "/brand-assets": api },
  },
});
