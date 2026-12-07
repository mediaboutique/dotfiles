import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { simpleGit } from "simple-git";
import { afterEach, describe, expect, it } from "vitest";
import { scanContent, scanFileName, scanRepo } from "../src/core/secrets.js";

// Fake tokens are assembled at runtime so this file itself never matches a scanner.
const githubToken = "ghp_" + "A1b2C3d4E5".repeat(4);
const awsKeyId = "AKIA" + "ABCDEFGHIJKLMNOP";

const tempRoots: string[] = [];

afterEach(async () => {
  while (tempRoots.length) {
    await fs.remove(tempRoots.pop()!);
  }
});

describe("scanContent", () => {
  it("finds provider tokens and reports the line", () => {
    const findings = scanContent("home/.zshrc", `alias ll='ls -la'\nexport GITHUB_TOKEN=${githubToken}\n`);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ file: "home/.zshrc", line: 2, rule: "github-token" });
  });

  it("redacts the excerpt", () => {
    const [finding] = scanContent("f", `key ${awsKeyId}`);
    expect(finding.rule).toBe("aws-access-key-id");
    expect(finding.excerpt).not.toContain(awsKeyId);
  });

  it("finds private keys and literal secret assignments", () => {
    const content = ["-----BEGIN OPENSSH PRIVATE KEY-----", 'db_password = "hunter2hunter2"'].join("\n");
    expect(scanContent("f", content).map((f) => f.rule)).toEqual(["private-key", "generic-secret-assignment"]);
  });

  it("ignores secrets read from variables or commands", () => {
    const content = [
      "export API_KEY=$(security find-generic-password -s api -w)",
      'export GITHUB_TOKEN="${GH_TOKEN}"',
      "password: process.env.DB_PASSWORD",
      "token_cache_dir = ~/.cache",
    ].join("\n");
    expect(scanContent("f", content)).toEqual([]);
  });
});

describe("scanFileName", () => {
  it("flags credential files by name", () => {
    expect(scanFileName("home/.ssh/id_ed25519")[0]?.rule).toBe("ssh-private-key-file");
    expect(scanFileName("home/project/.env")[0]?.rule).toBe("env-file");
    expect(scanFileName("home/.ssh/id_ed25519.pub")).toEqual([]);
  });
});

describe("scanRepo", () => {
  async function repo(): Promise<string> {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "dot-secrets-"));
    tempRoots.push(root);
    await simpleGit(root).init();
    return root;
  }

  it("scans tracked and untracked files but skips git-ignored ones", async () => {
    const root = await repo();
    await fs.outputFile(path.join(root, "home/.zshrc"), `export T=${githubToken}\n`);
    await fs.outputFile(path.join(root, "home/.cache/token"), `${githubToken}\n`);
    await fs.outputFile(path.join(root, ".gitignore"), "home/.cache/\n");

    const findings = await scanRepo(root);
    expect(findings.map((f) => f.file)).toEqual(["home/.zshrc"]);
  });

  it("skips paths listed in .secretsignore", async () => {
    const root = await repo();
    await fs.outputFile(path.join(root, "home/.zshrc"), `export T=${githubToken}\n`);
    await fs.outputFile(path.join(root, "home/docs/example.md"), `token: ${githubToken}\n`);
    await fs.outputFile(path.join(root, ".secretsignore"), "# examples\nhome/docs/\n");

    const findings = await scanRepo(root);
    expect(findings.map((f) => f.file)).toEqual(["home/.zshrc"]);
  });
});
