import { loadConfig } from "../core/config.js";
import { UserError } from "../core/errors.js";
import { migrateEntries } from "../core/links.js";

interface MigrateOptions {
  config?: string;
}

export async function runMigrate(options: MigrateOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const results = await migrateEntries(config);

  if (results.length === 0) {
    console.log("Nothing to migrate, all entries use the current layout.");
    return;
  }

  for (const { entry, outcome, details } of results) {
    console.log(`${outcome}: ${entry.original} -> ${entry.stored}${details ? ` (${details})` : ""}`);
  }

  const failed = results.filter((r) => r.outcome !== "migrated");
  if (failed.length > 0) {
    throw new UserError(`${failed.length} of ${results.length} entries could not be migrated.`);
  }
}
