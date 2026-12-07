import fs from "fs-extra";
import path from "node:path";
import { readEntries } from "./links.js";
import { getGitStatus } from "./git.js";
import { resolveUserPath } from "./paths.js";
import type { DotConfig, EntryStatus, StatusReport } from "./types.js";

export async function buildStatus(config: DotConfig): Promise<StatusReport> {
  const entries = await readEntries(config.repoPath);
  const entryStatuses: EntryStatus[] = [];

  for (const entry of entries) {
    const original = resolveUserPath(entry.original);
    const storedAbs = path.resolve(config.repoPath, entry.stored);

    const existing = await fs.lstat(original).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
    if (existing) {
      if (!existing.isSymbolicLink()) {
        entryStatuses.push({ ...entry, state: "conflict", details: "Original path is no longer a symlink." });
        continue;
      }

      const linkTarget = await fs.readlink(original);
      const resolvedTarget = path.resolve(path.dirname(original), linkTarget);
      if (resolvedTarget !== storedAbs) {
        entryStatuses.push({ ...entry, state: "conflict", details: `Symlink points elsewhere: ${resolvedTarget}` });
        continue;
      }
    }

    if (!(await fs.pathExists(storedAbs))) {
      entryStatuses.push({ ...entry, state: "missing-stored", details: "Stored file is missing." });
      continue;
    }

    entryStatuses.push(existing
      ? { ...entry, state: "ok" }
      : { ...entry, state: "broken-link", details: "Original symlink path is missing." });
  }

  const summary = {
    total: entryStatuses.length,
    ok: entryStatuses.filter((e) => e.state === "ok").length,
    brokenLink: entryStatuses.filter((e) => e.state === "broken-link").length,
    missingStored: entryStatuses.filter((e) => e.state === "missing-stored").length,
    conflict: entryStatuses.filter((e) => e.state === "conflict").length,
  };

  const git = await getGitStatus(config.repoPath);

  return {
    config,
    entries: entryStatuses,
    summary,
    git,
  };
}
