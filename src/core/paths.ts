import envPaths from "env-paths";
import path from "node:path";
import os from "node:os";

export function defaultPaths(toolName = "dotfiles"): { configPath: string; storageRoot: string } {
  const paths = envPaths(toolName, { suffix: "" });

  return {
    configPath: path.join(paths.config, "config.json"),
    storageRoot: paths.data,
  };
}

export function expandHome(inputPath: string): string {
  if (inputPath.startsWith("~/")) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  if (inputPath === "~") {
    return os.homedir();
  }
  return inputPath;
}

export function resolveUserPath(inputPath: string): string {
  return path.resolve(expandHome(inputPath));
}

export function mirroredRelativeFromAbsolute(absolutePath: string): string {
  const normalized = path.resolve(absolutePath);
  const relative = normalized.replace(/^\/+/, "");
  if (!relative) {
    throw new Error(`Cannot mirror path: ${absolutePath}`);
  }
  return relative;
}
