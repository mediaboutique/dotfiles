import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { applyEntries, linkPaths, metadataPath, migrateEntries, readEntries, unlinkPaths } from "../src/core/links.js";
import { storedRelativeFor, toPortablePath } from "../src/core/paths.js";
import { buildStatus } from "../src/core/status.js";
import type { DotConfig } from "../src/core/types.js";

const tempRoots: string[] = [];
const originalHome = process.env.HOME;

afterEach(async () => {
  process.env.HOME = originalHome;
  while (tempRoots.length) {
    const target = tempRoots.pop();
    if (target) {
      await fs.remove(target);
    }
  }
});

async function setup(): Promise<{ root: string; config: DotConfig; originalFile: string }> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "dot-test-"));
  tempRoots.push(root);

  const repoPath = path.join(root, "repo");
  const sourcePath = path.join(root, "source");
  const originalFile = path.join(sourcePath, ".zshrc");

  await fs.ensureDir(repoPath);
  await fs.ensureDir(sourcePath);
  await fs.writeFile(originalFile, "export TEST=1\n", "utf8");
  process.env.HOME = sourcePath;

  return {
    root,
    config: {
      storageRoot: root,
      repoPath,
      remote: "git@example.com:test/repo.git",
    },
    originalFile,
  };
}

describe("paths", () => {
  it("stores paths inside home as portable ~/ paths under home/", () => {
    process.env.HOME = "/Users/test";
    expect(toPortablePath("/Users/test/.zshrc")).toBe("~/.zshrc");
    expect(storedRelativeFor("/Users/test/.zshrc")).toBe("home/.zshrc");
  });

  it("keeps paths outside home absolute and stores them under root/", () => {
    process.env.HOME = "/Users/test";
    expect(toPortablePath("/etc/hosts")).toBe("/etc/hosts");
    expect(toPortablePath("/Users/testing/.zshrc")).toBe("/Users/testing/.zshrc");
    expect(storedRelativeFor("/etc/hosts")).toBe("root/etc/hosts");
  });
});

describe("link/unlink", () => {
  it("links and unlinks file paths", async () => {
    const { config, originalFile } = await setup();

    const linked = await linkPaths(config, [originalFile]);
    expect(linked).toHaveLength(1);

    const originalLstat = await fs.lstat(originalFile);
    expect(originalLstat.isSymbolicLink()).toBe(true);

    const storedPath = path.join(config.repoPath, linked[0].stored);
    expect(await fs.pathExists(storedPath)).toBe(true);

    const entriesAfterLink = await readEntries(config.repoPath);
    expect(entriesAfterLink).toHaveLength(1);

    const unlinked = await unlinkPaths(config, [originalFile]);
    expect(unlinked).toHaveLength(1);

    const finalStat = await fs.lstat(originalFile);
    expect(finalStat.isSymbolicLink()).toBe(false);
    expect(await fs.pathExists(storedPath)).toBe(false);

    const entriesAfterUnlink = await readEntries(config.repoPath);
    expect(entriesAfterUnlink).toHaveLength(0);
  });

  it("fails when stored destination already exists", async () => {
    const { config, originalFile } = await setup();

    const storedRel = storedRelativeFor(originalFile);
    const storedAbs = path.join(config.repoPath, storedRel);
    await fs.ensureDir(path.dirname(storedAbs));
    await fs.writeFile(storedAbs, "existing\n", "utf8");

    await expect(linkPaths(config, [originalFile])).rejects.toThrow(/Stored destination already exists/);
  });

  it("restores a tracked path with spaces when its symlink is missing", async () => {
    const { config, root } = await setup();
    const original = path.join(root, "source", "Application Support", "mcp.json");
    await fs.outputFile(original, "{}\n");
    const [entry] = await linkPaths(config, [original]);
    await fs.unlink(original);
    await fs.rmdir(path.dirname(original));

    expect((await buildStatus(config)).entries[0].state).toBe("broken-link");
    await unlinkPaths(config, [entry.original]);

    expect((await fs.lstat(original)).isFile()).toBe(true);
    expect(await fs.readFile(original, "utf8")).toBe("{}\n");
    expect(await readEntries(config.repoPath)).toEqual([]);
    expect(await fs.pathExists(path.join(config.repoPath, entry.stored))).toBe(false);
  });

  it("leaves a symlink to a different stored item in place", async () => {
    const { config, originalFile } = await setup();
    const [entry] = await linkPaths(config, [originalFile]);
    const other = path.join(config.repoPath, "other");
    await fs.writeFile(other, "different\n");
    await fs.unlink(originalFile);
    await fs.symlink(other, originalFile);

    await expect(unlinkPaths(config, [originalFile])).rejects.toThrow(/does not point to the tracked item/);
    expect(await fs.readlink(originalFile)).toBe(other);
    expect(await fs.pathExists(path.join(config.repoPath, entry.stored))).toBe(true);
    expect(await readEntries(config.repoPath)).toEqual([entry]);
  });

  it("reports a missing stored item and preserves the dangling symlink", async () => {
    const { config, originalFile } = await setup();
    const [entry] = await linkPaths(config, [originalFile]);
    const stored = path.join(config.repoPath, entry.stored);
    await fs.unlink(stored);

    expect((await buildStatus(config)).entries[0].state).toBe("missing-stored");
    await expect(unlinkPaths(config, [originalFile])).rejects.toThrow(/Stored path does not exist/);
    expect(await fs.readlink(originalFile)).toBe(stored);
    expect(await readEntries(config.repoPath)).toEqual([entry]);
  });

  it("registers paths linked before a later path fails", async () => {
    const { root, config, originalFile } = await setup();
    const missing = path.join(root, "source", ".missing");

    await expect(linkPaths(config, [originalFile, missing])).rejects.toThrow(/Cannot link missing path/);

    expect((await fs.lstat(originalFile)).isSymbolicLink()).toBe(true);
    expect(await readEntries(config.repoPath)).toHaveLength(1);
  });

  it("deregisters paths unlinked before a later path fails", async () => {
    const { root, config, originalFile } = await setup();
    await linkPaths(config, [originalFile]);
    const untracked = path.join(root, "source", ".untracked");

    await expect(unlinkPaths(config, [originalFile, untracked])).rejects.toThrow(/Path is not tracked/);

    expect((await fs.lstat(originalFile)).isSymbolicLink()).toBe(false);
    expect(await readEntries(config.repoPath)).toHaveLength(0);
  });
});

describe("portable metadata", () => {
  it("records originals inside home as ~/ paths", async () => {
    const { config, originalFile } = await setup();

    await linkPaths(config, [originalFile]);

    const raw = await fs.readJson(metadataPath(config.repoPath));
    expect(raw[0]).toMatchObject({ original: "~/.zshrc", stored: "home/.zshrc" });
  });

  it("reads legacy absolute originals as ~/ paths and keeps their stored location", async () => {
    const { config, originalFile } = await setup();
    await fs.writeJson(metadataPath(config.repoPath), [
      { original: originalFile, stored: "legacy/.zshrc", type: "file", linkedAt: "2026-01-01T00:00:00.000Z" },
    ]);

    const [entry] = await readEntries(config.repoPath);
    expect(entry).toMatchObject({ original: "~/.zshrc", stored: "legacy/.zshrc" });
  });
});

describe("apply", () => {
  it("recreates symlinks under a different home directory", async () => {
    const { root, config, originalFile } = await setup();
    const [entry] = await linkPaths(config, [originalFile]);

    const newHome = path.join(root, "new-home");
    await fs.ensureDir(newHome);
    process.env.HOME = newHome;

    const results = await applyEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["linked"]);
    const newOriginal = path.join(newHome, ".zshrc");
    expect(await fs.readlink(newOriginal)).toBe(path.join(config.repoPath, entry.stored));
    expect(await fs.readFile(newOriginal, "utf8")).toBe("export TEST=1\n");
  });

  it("leaves correct symlinks alone", async () => {
    const { config, originalFile } = await setup();
    await linkPaths(config, [originalFile]);

    const results = await applyEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["already-linked"]);
  });

  it("reports a conflict instead of overwriting an existing file", async () => {
    const { config, originalFile } = await setup();
    await linkPaths(config, [originalFile]);
    await fs.remove(originalFile);
    await fs.writeFile(originalFile, "local\n", "utf8");

    const results = await applyEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["conflict"]);
    expect(await fs.readFile(originalFile, "utf8")).toBe("local\n");
  });

  it("reports entries whose stored path is missing", async () => {
    const { config, originalFile } = await setup();
    const [entry] = await linkPaths(config, [originalFile]);
    await fs.remove(originalFile);
    await fs.remove(path.join(config.repoPath, entry.stored));

    const results = await applyEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["missing-stored"]);
    expect(await fs.pathExists(originalFile)).toBe(false);
  });
});

describe("migrate", () => {
  async function setupLegacy(): Promise<{ config: DotConfig; originalFile: string; legacyStored: string }> {
    const { config, originalFile } = await setup();
    const legacyRel = path.resolve(originalFile).replace(/^\/+/, "");
    const legacyStored = path.join(config.repoPath, legacyRel);
    await fs.ensureDir(path.dirname(legacyStored));
    await fs.move(originalFile, legacyStored);
    await fs.symlink(legacyStored, originalFile);
    await fs.writeFile(path.join(config.repoPath, legacyRel.split(path.sep)[0], ".DS_Store"), "", "utf8");
    await fs.writeJson(metadataPath(config.repoPath), [
      { original: originalFile, stored: legacyRel, type: "file", linkedAt: "2026-01-01T00:00:00.000Z" },
    ]);
    return { config, originalFile, legacyStored };
  }

  it("moves a legacy stored item under home/ and repoints its symlink", async () => {
    const { config, originalFile, legacyStored } = await setupLegacy();

    const results = await migrateEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["migrated"]);
    const newStored = path.join(config.repoPath, "home/.zshrc");
    expect(await fs.readlink(originalFile)).toBe(newStored);
    expect(await fs.readFile(originalFile, "utf8")).toBe("export TEST=1\n");
    expect(await fs.readJson(metadataPath(config.repoPath))).toMatchObject([{ original: "~/.zshrc", stored: "home/.zshrc" }]);
    expect(await fs.readdir(config.repoPath)).toEqual([".dotlinks.json", "home"]);
    expect(await fs.pathExists(legacyStored)).toBe(false);
  });

  it("skips entries already in the current layout", async () => {
    const { config, originalFile } = await setup();
    await linkPaths(config, [originalFile]);

    expect(await migrateEntries(config)).toEqual([]);
  });

  it("reports a conflict when the new location is taken and changes nothing", async () => {
    const { config, originalFile, legacyStored } = await setupLegacy();
    await fs.outputFile(path.join(config.repoPath, "home/.zshrc"), "other\n", "utf8");

    const results = await migrateEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["conflict"]);
    expect(await fs.readlink(originalFile)).toBe(legacyStored);
    expect(await fs.readFile(legacyStored, "utf8")).toBe("export TEST=1\n");
  });

  it("reports a conflict when the original path is not the tracked symlink", async () => {
    const { config, originalFile, legacyStored } = await setupLegacy();
    await fs.remove(originalFile);
    await fs.writeFile(originalFile, "local\n", "utf8");

    const results = await migrateEntries(config);

    expect(results.map((r) => r.outcome)).toEqual(["conflict"]);
    expect(await fs.pathExists(legacyStored)).toBe(true);
  });
});
