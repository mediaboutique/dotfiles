import { simpleGit } from "simple-git";
import { loadConfig } from "../core/config.js";
import { OperationalError, UserError } from "../core/errors.js";
import { readEntries, writeEntries } from "../core/links.js";
import { formatFinding, scanRepo, SECRETS_IGNORE_FILE } from "../core/secrets.js";

interface PushOptions {
  config?: string;
  message?: string;
  scan?: boolean;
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

  // Commander sets `scan` to false for --no-scan.
  if (options.scan !== false) {
    const findings = await scanRepo(config.repoPath);
    if (findings.length > 0) {
      for (const finding of findings) {
        console.error(formatFinding(finding));
      }
      throw new UserError(
        `Push aborted: ${findings.length} possible secret(s) found. Remove them, list a false positive in ${SECRETS_IGNORE_FILE}, or push with --no-scan.`,
      );
    }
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
