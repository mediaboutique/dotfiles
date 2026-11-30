import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { linkPaths, readEntries, unlinkPaths } from "../src/core/links.js";
import { mirroredRelativeFromAbsolute } from "../src/core/paths.js";
import type { DotConfig } from "../src/core/types.js";

const tempRoots: string[] = [];

afterEach(async () => {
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
  it("mirrors absolute paths without leading slash", () => {
    expect(mirroredRelativeFromAbsolute("/Users/test/.zshrc")).toBe("Users/test/.zshrc");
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

    const storedRel = mirroredRelativeFromAbsolute(originalFile);
    const storedAbs = path.join(config.repoPath, storedRel);
    await fs.ensureDir(path.dirname(storedAbs));
    await fs.writeFile(storedAbs, "existing\n", "utf8");

    await expect(linkPaths(config, [originalFile])).rejects.toThrow(/Stored destination already exists/);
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
