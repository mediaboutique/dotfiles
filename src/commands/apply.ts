import { loadConfig } from "../core/config.js";
import { UserError } from "../core/errors.js";
import { applyEntries } from "../core/links.js";

interface ApplyOptions {
  config?: string;
}

export async function runApply(options: ApplyOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const results = await applyEntries(config);

  for (const { entry, outcome, details } of results) {
    console.log(`${outcome}: ${entry.original}${details ? ` (${details})` : ""}`);
  }

  const failed = results.filter((r) => r.outcome === "conflict" || r.outcome === "missing-stored");
  if (failed.length > 0) {
    throw new UserError(`${failed.length} of ${results.length} entries could not be applied.`);
  }
}
