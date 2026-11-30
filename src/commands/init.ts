import fs from "fs-extra";
import path from "node:path";
import { simpleGit } from "simple-git";
import { resolveConfigPath, resolveStorageRoot, saveConfig } from "../core/config.js";
import { OperationalError, UserError } from "../core/errors.js";
import { readEntries, writeEntries } from "../core/links.js";
import type { DotConfig } from "../core/types.js";

interface InitOptions {
  remote: string;
  storage?: string;
  config?: string;
}

export async function runInit(options: InitOptions): Promise<void> {
  const configPath = resolveConfigPath(options.config);
  const storageRoot = resolveStorageRoot(options.storage);
  const repoPath = path.join(storageRoot, "repo");

  await fs.ensureDir(storageRoot);

  if (await fs.pathExists(repoPath)) {
    const files = await fs.readdir(repoPath);
    if (files.length > 0) {
      throw new UserError(`Repo path already exists and is not empty: ${repoPath}`);
    }
  }

  try {
    const git = simpleGit();
    await git.clone(options.remote, repoPath);
  } catch (error) {
    throw new OperationalError(`Failed to clone remote repository: ${(error as Error).message}`);
  }

  const cfg: DotConfig = {
    storageRoot,
    repoPath,
    remote: options.remote,
  };

  const entries = await readEntries(repoPath);
  await writeEntries(repoPath, entries);

  await saveConfig(cfg, configPath);

  console.log(`Initialized dotfiles.`);
  console.log(`Config: ${configPath}`);
  console.log(`Storage: ${storageRoot}`);
  console.log(`Repo: ${repoPath}`);

  if (entries.length > 0) {
    console.log(`\nThe repository tracks ${entries.length} path(s). Run \`dotfiles apply\` to create their symlinks.`);
  }

  if (options.config) {
    console.log(`\nTo avoid passing --config on every command, add to your shell config:`);
    console.log(`  export DOTFILES_CONFIG=${configPath}`);
  }
}
