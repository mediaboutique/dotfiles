import fs from "fs-extra";
import path from "node:path";
import { resolveUserPath, storedRelativeFor, toPortablePath } from "./paths.js";
import { UserError } from "./errors.js";
import type { ApplyResult, DotConfig, LinkEntry, LinkType, MigrateResult } from "./types.js";

const METADATA_FILE = ".dotlinks.json";

export function metadataPath(repoPath: string): string {
  return path.join(repoPath, METADATA_FILE);
}

export async function readEntries(repoPath: string): Promise<LinkEntry[]> {
  const filePath = metadataPath(repoPath);
  if (!(await fs.pathExists(filePath))) {
    return [];
  }

  const raw = (await fs.readJson(filePath)) as unknown;
  if (!Array.isArray(raw)) {
    throw new UserError(`Invalid metadata file at ${filePath}.`);
  }

  // Entries written before portable paths hold absolute originals; rewrite the
  // ones inside this machine's home directory so the next write persists `~/...`.
  return (raw as LinkEntry[]).map((entry) => ({ ...entry, original: toPortablePath(resolveUserPath(entry.original)) }));
}

export async function writeEntries(repoPath: string, entries: LinkEntry[]): Promise<void> {
  const filePath = metadataPath(repoPath);
  await fs.writeJson(filePath, entries, { spaces: 2 });
}

export async function detectPathType(target: string): Promise<LinkType> {
  const stat = await fs.stat(target);
  if (stat.isDirectory()) {
    return "dir";
  }
  return "file";
}

export function findEntryByOriginal(entries: LinkEntry[], original: string): LinkEntry | undefined {
  const resolved = resolveUserPath(original);
  return entries.find((entry) => resolveUserPath(entry.original) === resolved);
}

export async function linkOne(config: DotConfig, originalInput: string): Promise<LinkEntry> {
  const original = resolveUserPath(originalInput);

  if (!(await fs.pathExists(original))) {
    throw new UserError(`Cannot link missing path: ${original}`);
  }

  const type = await detectPathType(original);
  const storedRel = storedRelativeFor(original);
  const storedAbs = path.join(config.repoPath, storedRel);

  if (await fs.pathExists(storedAbs)) {
    throw new UserError(`Stored destination already exists: ${storedAbs}`);
  }

  await fs.ensureDir(path.dirname(storedAbs));
  await fs.move(original, storedAbs);

  try {
    await fs.symlink(storedAbs, original);
  } catch (error) {
    await fs.move(storedAbs, original, { overwrite: false });
    throw error;
  }

  return {
    original: toPortablePath(original),
    stored: storedRel,
    type,
    linkedAt: new Date().toISOString(),
  };
}

export async function unlinkOne(config: DotConfig, entry: LinkEntry): Promise<void> {
  const original = resolveUserPath(entry.original);
  const stored = path.resolve(config.repoPath, entry.stored);
  if (!stored.startsWith(path.resolve(config.repoPath) + path.sep)) {
    throw new UserError(`Stored path is outside repo: ${stored}`);
  }

  const existing = await fs.lstat(original).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing) {
    if (!existing.isSymbolicLink()) {
      throw new UserError(`Path is not a symlink: ${original}`);
    }
    const target = await fs.readlink(original);
    if (path.resolve(path.dirname(original), target) !== stored) {
      throw new UserError(`Symlink does not point to the tracked item: ${original}`);
    }
  }

  if (!(await fs.pathExists(stored))) {
    throw new UserError(`Stored path does not exist: ${stored}`);
  }

  if (existing) {
    await fs.unlink(original);
  } else {
    await fs.ensureDir(path.dirname(original));
  }
  await fs.move(stored, original, { overwrite: false });
}

export async function linkPaths(config: DotConfig, inputs: string[]): Promise<LinkEntry[]> {
  const entries = await readEntries(config.repoPath);
  const added: LinkEntry[] = [];

  for (const input of inputs) {
    const original = resolveUserPath(input);
    if (findEntryByOriginal(entries, original)) {
      throw new UserError(`Path is already tracked: ${original}`);
    }

    const entry = await linkOne(config, original);
    entries.push(entry);
    added.push(entry);
    // Persist per path so a later failure cannot orphan links already made on disk.
    await writeEntries(config.repoPath, entries);
  }

  return added;
}

export async function unlinkPaths(config: DotConfig, inputs: string[]): Promise<LinkEntry[]> {
  const entries = await readEntries(config.repoPath);
  const removed: LinkEntry[] = [];

  for (const input of inputs) {
    const original = resolveUserPath(input);
    const existing = findEntryByOriginal(entries, original);
    if (!existing) {
      throw new UserError(`Path is not tracked: ${original}`);
    }

    await unlinkOne(config, existing);
    const index = entries.indexOf(existing);
    if (index >= 0) {
      removed.push(entries[index]);
      entries.splice(index, 1);
    }
    await writeEntries(config.repoPath, entries);
  }

  return removed;
}

/**
 * Creates the symlink for every tracked entry, e.g. after `init` on a new machine.
 * Never overwrites: an existing path that is not already the right symlink is a conflict.
 */
export async function applyEntries(config: DotConfig): Promise<ApplyResult[]> {
  const entries = await readEntries(config.repoPath);
  const results: ApplyResult[] = [];

  for (const entry of entries) {
    const original = resolveUserPath(entry.original);
    const storedAbs = path.resolve(config.repoPath, entry.stored);

    if (!(await fs.pathExists(storedAbs))) {
      results.push({ entry, outcome: "missing-stored", details: `Stored path does not exist: ${storedAbs}` });
      continue;
    }

    const existing = await fs.lstat(original).catch(() => undefined);
    if (existing) {
      const pointsToStored =
        existing.isSymbolicLink() && path.resolve(path.dirname(original), await fs.readlink(original)) === storedAbs;
      results.push(
        pointsToStored
          ? { entry, outcome: "already-linked" }
          : { entry, outcome: "conflict", details: `Path already exists: ${original}` },
      );
      continue;
    }

    await fs.ensureDir(path.dirname(original));
    await fs.symlink(storedAbs, original);
    results.push({ entry, outcome: "linked" });
  }

  return results;
}

/**
 * Moves items stored by older versions under their absolute path (e.g.
 * `Users/<name>/.zshrc`) to the current layout (`home/...` or `root/...`) and
 * repoints their symlinks. Entries already at their current location are skipped
 * and left out of the results. Never overwrites: an occupied destination, or an
 * original path that is not the tracked symlink, is reported as a conflict.
 */
export async function migrateEntries(config: DotConfig): Promise<MigrateResult[]> {
  const entries = await readEntries(config.repoPath);
  const results: MigrateResult[] = [];

  for (const entry of entries) {
    const original = resolveUserPath(entry.original);
    const target = storedRelativeFor(original);
    if (path.normalize(entry.stored) === target) {
      continue;
    }

    const oldAbs = path.resolve(config.repoPath, entry.stored);
    const newAbs = path.join(config.repoPath, target);

    if (!(await fs.pathExists(oldAbs))) {
      results.push({ entry, outcome: "missing-stored", details: `Stored path does not exist: ${oldAbs}` });
      continue;
    }
    if (await fs.pathExists(newAbs)) {
      results.push({ entry, outcome: "conflict", details: `Stored destination already exists: ${newAbs}` });
      continue;
    }

    const existing = await fs.lstat(original).catch(() => undefined);
    const linked =
      existing?.isSymbolicLink() === true && path.resolve(path.dirname(original), await fs.readlink(original)) === oldAbs;
    if (existing && !linked) {
      results.push({ entry, outcome: "conflict", details: `Path is not a symlink to the tracked item: ${original}` });
      continue;
    }

    await fs.ensureDir(path.dirname(newAbs));
    await fs.move(oldAbs, newAbs);
    entry.stored = target;
    // Persist before repointing, so a failure below leaves a consistent entry that `apply` can relink.
    await writeEntries(config.repoPath, entries);

    if (linked) {
      await fs.unlink(original);
      await fs.symlink(newAbs, original);
    }
    await pruneEmptyDirs(config.repoPath, path.dirname(oldAbs));
    results.push({ entry, outcome: "migrated" });
  }

  return results;
}

/** Removes `dir` and its parents up to (not including) `root` while they hold nothing but `.DS_Store`. */
async function pruneEmptyDirs(root: string, dir: string): Promise<void> {
  const rootAbs = path.resolve(root);
  let current = path.resolve(dir);

  while (current.startsWith(rootAbs + path.sep)) {
    const names = await fs.readdir(current).catch(() => undefined);
    if (!names || names.some((name) => name !== ".DS_Store")) {
      return;
    }
    await fs.remove(current);
    current = path.dirname(current);
  }
}
