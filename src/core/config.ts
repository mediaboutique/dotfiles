import fs from "fs-extra";
import path from "node:path";
import { defaultPaths, resolveUserPath } from "./paths.js";
import { OperationalError, UserError } from "./errors.js";
import type { DotConfig } from "./types.js";

export function resolveConfigPath(inputPath?: string): string {
  if (inputPath) {
    return resolveUserPath(inputPath);
  }
  if (process.env.DOTFILES_CONFIG) {
    return resolveUserPath(process.env.DOTFILES_CONFIG);
  }
  return defaultPaths().configPath;
}

export function resolveStorageRoot(inputPath?: string): string {
  if (inputPath) {
    return resolveUserPath(inputPath);
  }
  return defaultPaths().storageRoot;
}

export async function loadConfig(configPath?: string): Promise<{ config: DotConfig; configPath: string }> {
  const resolvedConfigPath = resolveConfigPath(configPath);

  if (!(await fs.pathExists(resolvedConfigPath))) {
    throw new UserError(
      `Config not found at ${resolvedConfigPath}. Run \"dotfiles init --remote <git-url>\" first.`,
    );
  }

  let raw: unknown;
  try {
    raw = await fs.readJson(resolvedConfigPath);
  } catch (error) {
    throw new OperationalError(`Failed reading config: ${(error as Error).message}`);
  }

  const config = raw as Partial<DotConfig>;
  if (!config.storageRoot || !config.repoPath || !config.remote) {
    throw new OperationalError(`Config at ${resolvedConfigPath} is invalid.`);
  }

  return {
    config: {
      storageRoot: path.resolve(config.storageRoot),
      repoPath: path.resolve(config.repoPath),
      remote: config.remote,
    },
    configPath: resolvedConfigPath,
  };
}

export async function saveConfig(config: DotConfig, configPath?: string): Promise<string> {
  const resolvedConfigPath = resolveConfigPath(configPath);
  await fs.ensureDir(path.dirname(resolvedConfigPath));
  await fs.writeJson(resolvedConfigPath, config, { spaces: 2 });
  return resolvedConfigPath;
}
