import { loadConfig } from "../core/config.js";
import { UserError } from "../core/errors.js";
import { formatFinding, scanRepo, SECRETS_IGNORE_FILE } from "../core/secrets.js";

interface ScanOptions {
  config?: string;
}

export async function runScan(options: ScanOptions): Promise<void> {
  const { config } = await loadConfig(options.config);
  const findings = await scanRepo(config.repoPath);

  if (findings.length === 0) {
    console.log("No secrets found.");
    return;
  }

  for (const finding of findings) {
    console.log(formatFinding(finding));
  }
  throw new UserError(
    `${findings.length} possible secret(s) found. Remove them, or list a false positive in ${SECRETS_IGNORE_FILE}.`,
  );
}
