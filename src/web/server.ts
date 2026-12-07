import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UserError } from "../core/errors.js";
import { unlinkPaths } from "../core/links.js";
import { buildStatus } from "../core/status.js";
import type { DotConfig } from "../core/types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const host = "127.0.0.1";

async function listenWithFallback(app: express.Express, startPort: number): Promise<import("node:http").Server> {
  let port = startPort;

  while (port < startPort + 20) {
    const result = await new Promise<{ server?: import("node:http").Server; err?: NodeJS.ErrnoException }>((resolve) => {
      const server = app
        .listen(port, host, () => resolve({ server }))
        .on("error", (err: NodeJS.ErrnoException) => resolve({ err }));
    });

    if (result.server) {
      return result.server;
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
  let origin: string;
  let unlinking = false;

  app.get("/api/status", async (_req, res) => {
    try {
      const report = await buildStatus(config);
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.post("/api/unlink", (req, res, next) => {
    if (req.get("Origin") !== origin || !origin) {
      res.status(403).json({ error: "Unlink must be requested from the local Dotfiles UI." });
      return;
    }
    next();
  }, express.json({ limit: "32kb" }), async (req, res) => {
    const original = req.body?.original;
    if (typeof original !== "string" || !original.trim() || original.includes("\0")) {
      res.status(400).json({ error: "An original path is required." });
      return;
    }
    if (unlinking) {
      res.status(409).json({ error: "Another unlink is in progress. Try again in a moment." });
      return;
    }

    unlinking = true;
    try {
      await unlinkPaths(config, [original]);
      res.status(204).end();
    } catch (error) {
      res.status(error instanceof UserError ? 409 : 500).json({ error: (error as Error).message });
    } finally {
      unlinking = false;
    }
  });

  app.get("/ui.js", (_req, res) => {
    res.sendFile(path.join(__dirname, "ui.js"));
  });

  app.get("/", (_req, res) => {
    res.set("X-Frame-Options", "DENY");
    res.sendFile(path.join(__dirname, "ui.html"));
  });

  const server = await listenWithFallback(app, startPort);
  const address = server.address() as import("node:net").AddressInfo;
  origin = `http://${host}:${address.port}`;
  return {
    url: origin,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
