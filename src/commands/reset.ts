import fs from "fs-extra";
import path from "node:path";
import { loadConfig, resolveConfigPath } from "../core/config.js";
import { readEntries, unlinkOne } from "../core/links.js";
import { OperationalError } from "../core/errors.js";

interface ResetOptions {
  config?: string;
  yes?: boolean;
}

export async function runReset(options: ResetOptions): Promise<void> {
  const configPath = resolveConfigPath(options.config);
  const { config } = await loadConfig(options.config);
  const entries = await readEntries(config.repoPath);

  // Preview
  console.log("The following actions will be performed:\n");
  if (entries.length > 0) {
    console.log("  Restore tracked files:");
    for (const entry of entries) {
      const storedAbs = path.join(config.repoPath, entry.stored);
      console.log(`    ${storedAbs}  ->  ${entry.original}`);
    }
    console.log();
  } else {
    console.log("  No tracked files to restore.\n");
  }
  console.log(`  Remove storage: ${config.storageRoot}`);
  console.log(`  Remove config:  ${configPath}`);

  if (!options.yes) {
    console.log("\nRun with --yes to proceed.");
    return;
  }

  console.log();

  // 1. Restore all tracked files
  const failed: Array<{ original: string; error: string }> = [];
  for (const entry of entries) {
    try {
      await unlinkOne(config, entry.original);
      console.log(`Restored: ${entry.original}`);
    } catch (error) {
      failed.push({ original: entry.original, error: (error as Error).message });
      console.error(`Failed to restore ${entry.original}: ${(error as Error).message}`);
    }
  }

  if (failed.length > 0) {
    throw new OperationalError(
      `Reset aborted: ${failed.length} file(s) could not be restored. Storage and config were not removed.`,
    );
  }

  // 2. Remove storage root
  try {
    await fs.remove(config.storageRoot);
    console.log(`Removed storage: ${config.storageRoot}`);
  } catch (error) {
    throw new OperationalError(`Failed to remove storage: ${(error as Error).message}`);
  }

  // 3. Remove config file
  try {
    await fs.remove(configPath);
    console.log(`Removed config: ${configPath}`);
  } catch (error) {
    throw new OperationalError(`Failed to remove config: ${(error as Error).message}`);
  }

  console.log("\nReset complete. dotfiles is no longer active.");
}
