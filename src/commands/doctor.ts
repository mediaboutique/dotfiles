import fs from "fs-extra";
import path from "node:path";
import { simpleGit } from "simple-git";
import { resolveConfigPath } from "../core/config.js";

interface DoctorOptions {
  config?: string;
}

interface Check {
  label: string;
  value: string;
  ok: boolean;
  detail?: string;
}

function configSource(configOption?: string): string {
  if (configOption) return "--config flag";
  if (process.env.DOTFILES_CONFIG) return "$DOTFILES_CONFIG";
  return "default";
}

export async function runDoctor(options: DoctorOptions): Promise<void> {
  const checks: Check[] = [];
  let allOk = true;

  // 1. Config source
  const source = configSource(options.config);
  const configPath = resolveConfigPath(options.config);
  checks.push({ label: "Config source", value: source, ok: true });

  // 2. Config file exists
  const configExists = await fs.pathExists(configPath);
  checks.push({
    label: "Config path",
    value: configPath,
    ok: configExists,
    detail: configExists ? undefined : "File not found. Run \"dotfiles init --remote <git-url>\" first.",
  });

  let storageRoot: string | undefined;
  let repoPath: string | undefined;
  let remote: string | undefined;

  if (configExists) {
    // 3. Config is valid JSON with required fields
    let configValid = false;
    let configDetail: string | undefined;

    try {
      const raw = (await fs.readJson(configPath)) as Partial<{ storageRoot: string; repoPath: string; remote: string }>;
      if (raw.storageRoot && raw.repoPath && raw.remote) {
        storageRoot = path.resolve(raw.storageRoot);
        repoPath = path.resolve(raw.repoPath);
        remote = raw.remote;
        configValid = true;
      } else {
        configDetail = "Missing required fields: storageRoot, repoPath, remote.";
      }
    } catch {
      configDetail = "File is not valid JSON.";
    }

    checks.push({ label: "Config valid", value: configValid ? "ok" : "invalid", ok: configValid, detail: configDetail });

    if (storageRoot) {
      // 4. Storage root exists
      const storageExists = await fs.pathExists(storageRoot);
      checks.push({
        label: "Storage root",
        value: storageRoot,
        ok: storageExists,
        detail: storageExists ? undefined : "Directory not found.",
      });
    }

    if (repoPath) {
      // 5. Repo path exists
      const repoExists = await fs.pathExists(repoPath);
      checks.push({
        label: "Repo path",
        value: repoPath,
        ok: repoExists,
        detail: repoExists ? undefined : "Directory not found.",
      });

      if (repoExists) {
        // 6. Is a git repo
        const gitDir = path.join(repoPath, ".git");
        const isGitRepo = await fs.pathExists(gitDir);
        checks.push({
          label: "Git repo",
          value: repoPath,
          ok: isGitRepo,
          detail: isGitRepo ? undefined : "No .git directory found.",
        });

        if (isGitRepo && remote) {
          // 7. Remote matches config
          try {
            const git = simpleGit(repoPath);
            const remotes = await git.getRemotes(true);
            const origin = remotes.find((r) => r.name === "origin");
            const actualRemote = origin?.refs?.fetch ?? origin?.refs?.push;
            const remoteMatches = actualRemote === remote;
            checks.push({
              label: "Git remote",
              value: actualRemote ?? "(none)",
              ok: remoteMatches,
              detail: remoteMatches ? undefined : `Config expects: ${remote}`,
            });
          } catch {
            checks.push({ label: "Git remote", value: "(error)", ok: false, detail: "Could not read git remotes." });
          }
        }
      }
    }
  }

  // Render
  const labelWidth = Math.max(...checks.map((c) => c.label.length)) + 2;

  console.log("Checking dotfiles setup...\n");
  for (const check of checks) {
    const icon = check.ok ? "✓" : "✗";
    const label = `${check.label}:`.padEnd(labelWidth);
    const line = `  ${icon}  ${label} ${check.value}`;
    console.log(line);
    if (!check.ok && check.detail) {
      console.log(`        ${" ".repeat(labelWidth)} ${check.detail}`);
    }
    if (!check.ok) allOk = false;
  }

  console.log();
  if (allOk) {
    console.log("All checks passed. Run \"dotfiles status\" to check symlink health.");
  } else {
    console.log("One or more checks failed.");
    process.exit(1);
  }
}
