import { loadConfig } from "../core/config.js";
import { linkPaths } from "../core/links.js";

interface LinkOptions {
  config?: string;
}

export async function runLink(paths: string[], options: LinkOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const linked = await linkPaths(config, paths);

  for (const item of linked) {
    console.log(`Linked: ${item.original} -> ${item.stored}`);
  }
}
