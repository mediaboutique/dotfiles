import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildStatus } from "../core/status.js";
import type { DotConfig } from "../core/types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function listenWithFallback(app: express.Express, startPort: number): Promise<{ server: import("node:http").Server; port: number }> {
  let port = startPort;

  while (port < startPort + 20) {
    const result = await new Promise<{ server?: import("node:http").Server; err?: NodeJS.ErrnoException }>((resolve) => {
      const server = app
        .listen(port, () => resolve({ server }))
        .on("error", (err: NodeJS.ErrnoException) => resolve({ err }));
    });

    if (result.server) {
      return { server: result.server, port };
    }

    if (result.err?.code !== "EADDRINUSE") {
      throw result.err;
    }

    port += 1;
  }

  throw new Error(`No available port found from ${startPort} to ${startPort + 19}`);
}

export async function startStatusServer(config: DotConfig, startPort = 4321): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  const webDir = path.join(__dirname);

  app.get("/api/status", async (_req, res) => {
    try {
      const report = await buildStatus(config);
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.get("/ui.js", (_req, res) => {
    res.sendFile(path.join(webDir, "ui.js"));
  });

  app.get("/", (_req, res) => {
    res.sendFile(path.join(webDir, "ui.html"));
  });

  const { server, port } = await listenWithFallback(app, startPort);
  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
