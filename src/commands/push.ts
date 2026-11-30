import { simpleGit } from "simple-git";
import { loadConfig } from "../core/config.js";
import { OperationalError } from "../core/errors.js";
import { readEntries, writeEntries } from "../core/links.js";

interface PushOptions {
  config?: string;
  message?: string;
}

export async function runPush(options: PushOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const git = simpleGit(config.repoPath);

  // Rewrites legacy absolute paths to `~/...` before they leave this machine.
  await writeEntries(config.repoPath, await readEntries(config.repoPath));

  const status = await git.status();

  if (status.isClean()) {
    console.log("Nothing to commit, repo is clean.");
    return;
  }

  const message = options.message ?? `Update dotfiles ${new Date().toISOString()}`;

  try {
    await git.add("-A");
    await git.commit(message);
    console.log(`Committed: ${message}`);
  } catch (error) {
    throw new OperationalError(`Failed to commit: ${(error as Error).message}`);
  }

  try {
    await git.push();
    console.log(`Pushed to ${config.remote}`);
  } catch (error) {
    throw new OperationalError(`Failed to push: ${(error as Error).message}`);
  }
}
