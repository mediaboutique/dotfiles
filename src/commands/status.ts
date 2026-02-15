import open from "open";
import { loadConfig } from "../core/config.js";
import { buildStatus } from "../core/status.js";
import { startStatusServer } from "../web/server.js";

interface StatusOptions {
  config?: string;
  json?: boolean;
  web?: boolean;
}

export async function runStatus(options: StatusOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const report = await buildStatus(config);

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Config: ${config.repoPath}`);
    console.log(`Tracked: ${report.summary.total}`);
    console.log(`OK: ${report.summary.ok}`);
    console.log(`Broken links: ${report.summary.brokenLink}`);
    console.log(`Missing stored: ${report.summary.missingStored}`);
    console.log(`Conflicts: ${report.summary.conflict}`);
    if (report.git) {
      console.log(
        `Git: ${report.git.clean ? "clean" : "dirty"} (ahead ${report.git.ahead}, behind ${report.git.behind}, branch ${report.git.current ?? "n/a"})`,
      );
    } else {
      console.log("Git: unavailable");
    }
  }

  if (options.web) {
    const server = await startStatusServer(report);
    await open(server.url);
    console.log(`Control panel: ${server.url}`);
    process.on("SIGINT", async () => {
      await server.close();
      process.exit(0);
    });
  }
}
