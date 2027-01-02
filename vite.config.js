import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { guideExcerptsPlugin } from "./server/content/guide-excerpts.js";

export default defineConfig(({ mode }) => {
  // PostHog is reached through /ingest, as in production (vercel.json rewrites).
  const posthogHost = loadEnv(mode, process.cwd(), "VITE_").VITE_POSTHOG_HOST || "https://us.i.posthog.com";
  const posthogAssets = posthogHost.replace(".i.posthog.com", "-assets.i.posthog.com");
  // The API server's port (server/index.js reads PORT); API_PORT lets a second dev copy run beside the first.
  const apiPort = process.env.API_PORT || "8787";
  return {
    plugins: [react(), guideExcerptsPlugin()],
    server: {
      proxy: {
        // Keep the browser's Host header so the API's same-origin check sees localhost:5173.
        "/api": {
          target: `http://localhost:${apiPort}`,
          changeOrigin: false,
          configure: (proxy) => {
            proxy.on("error", (_err, _req, res) => {
              if (res.headersSent) return;
              res.writeHead(502, { "Content-Type": "application/json" });
              res.end(JSON.stringify({
                error: {
                  code: "API_UNREACHABLE",
                  message: `Can't reach the API server. Run npm run dev and wait until you see [api] listening on http://localhost:${apiPort}.`,
                },
              }));
            });
          },
        },
        "/ingest/static": { target: posthogAssets, changeOrigin: true, rewrite: (path) => path.replace(/^\/ingest/, "") },
        "/ingest": { target: posthogHost, changeOrigin: true, rewrite: (path) => path.replace(/^\/ingest/, "") },
      },
    },
  };
});
