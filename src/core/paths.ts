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

function homeRelative(absolutePath: string): string | undefined {
  const relative = path.relative(os.homedir(), path.resolve(absolutePath));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    return undefined;
  }
  return relative;
}

/**
 * Machine-independent form of a path for `.dotlinks.json`: `~/...` inside the
 * home directory, absolute otherwise. Resolve it back with `resolveUserPath`.
 */
export function toPortablePath(absolutePath: string): string {
  const relative = homeRelative(absolutePath);
  return relative ? `~/${relative}` : path.resolve(absolutePath);
}

/**
 * Location inside the repository: `home/<path>` for paths inside the home
 * directory, `root/<absolute path>` for everything else.
 */
export function storedRelativeFor(absolutePath: string): string {
  const relative = homeRelative(absolutePath);
  if (relative) {
    return path.join("home", relative);
  }

  const fromRoot = path.resolve(absolutePath).replace(/^\/+/, "");
  if (!fromRoot) {
    throw new Error(`Cannot store path: ${absolutePath}`);
  }
  return path.join("root", fromRoot);
}
