import fs from "fs-extra";

export async function ensurePathMissing(targetPath: string): Promise<void> {
  if (await fs.pathExists(targetPath)) {
    throw new Error(`Path already exists: ${targetPath}`);
  }
}
