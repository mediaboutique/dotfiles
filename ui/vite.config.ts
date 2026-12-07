import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// The API server started by `dotfiles ui` (src/web/server.ts). Override when it fell back to another port.
const apiTarget = process.env.DOTFILES_API_URL ?? "http://127.0.0.1:4321";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [vue(), tailwindcss()],
  build: {
    // The API server serves the control panel from <package>/dist/ui.
    outDir: fileURLToPath(new URL("../dist/ui", import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
        // POST /api/unlink only accepts requests whose Origin is the API server itself.
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => {
            if (proxyReq.getHeader("origin")) proxyReq.setHeader("origin", apiTarget);
          });
        },
      },
    },
  },
});
