import { loadConfig } from "../core/config.js";
import { unlinkPaths } from "../core/links.js";

interface UnlinkOptions {
  config?: string;
}

export async function runUnlink(paths: string[], options: UnlinkOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const unlinked = await unlinkPaths(config, paths);

  for (const item of unlinked) {
    console.log(`Unlinked: ${item.original}`);
  }
}
