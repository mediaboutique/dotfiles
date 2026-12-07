import fs from "fs-extra";
import path from "node:path";
import { simpleGit } from "simple-git";

export interface SecretFinding {
  /** Path relative to the repository root. */
  file: string;
  /** 1-based line number, absent for findings on the file name itself. */
  line?: number;
  rule: string;
  /** Redacted excerpt: enough to find the match, never the whole secret. */
  excerpt?: string;
}

interface ContentRule {
  name: string;
  pattern: RegExp;
}

/** Name of the file in the repository root that lists paths the scan skips. */
export const SECRETS_IGNORE_FILE = ".secretsignore";

/** Files larger than this are not read; dotfiles holding secrets are small. */
const MAX_FILE_BYTES = 1024 * 1024;

/**
 * High-confidence patterns: provider token formats and private keys, plus a
 * generic `password = "literal"` rule that skips variable references.
 */
const CONTENT_RULES: ContentRule[] = [
  { name: "private-key", pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/ },
  { name: "aws-access-key-id", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "github-token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/ },
  { name: "gitlab-token", pattern: /\bglpat-[A-Za-z0-9_-]{20,}/ },
  { name: "slack-token", pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { name: "slack-webhook", pattern: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/]{20,}/ },
  { name: "stripe-live-key", pattern: /\b[rs]k_live_[A-Za-z0-9]{20,}/ },
  { name: "google-api-key", pattern: /\bAIza[0-9A-Za-z_-]{35}/ },
  { name: "anthropic-api-key", pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: "openai-api-key", pattern: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{40,}/ },
  { name: "npm-token", pattern: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { name: "url-credentials", pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"]+:[^\s/@'"$%{<]{3,}@/i },
  {
    name: "generic-secret-assignment",
    pattern:
      /\b[\w.-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key)["']?\s*[:=]\s*["']?(?![$%{<]|\(|process\.env|os\.environ|env\()[^\s"',;]{12,}/i,
  },
];

/** File names that hold credentials by nature, whatever their content. */
const FILE_NAME_RULES: Array<{ name: string; pattern: RegExp }> = [
  { name: "ssh-private-key-file", pattern: /^id_(?:rsa|dsa|ecdsa|ed25519)(?:_sk)?$/ },
  { name: "key-file", pattern: /\.(?:pem|key|p12|pfx|keystore|jks)$/i },
  { name: "env-file", pattern: /^\.env(?:\..+)?$/ },
  { name: "credentials-file", pattern: /^(?:\.netrc|\.pgpass|\.git-credentials|credentials(?:\.json)?|\.credentials\.json)$/ },
];

/** Keeps the first characters of a match so the user can find it, hides the rest. */
function redact(match: string): string {
  const visible = Math.min(6, Math.floor(match.length / 3));
  return `${match.slice(0, visible)}${"*".repeat(Math.min(12, match.length - visible))}`;
}

export function scanContent(file: string, content: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((text, index) => {
    for (const rule of CONTENT_RULES) {
      const match = rule.pattern.exec(text);
      if (match) {
        findings.push({ file, line: index + 1, rule: rule.name, excerpt: redact(match[0]) });
        // One finding per line is enough to locate it.
        break;
      }
    }
  });

  return findings;
}

export function scanFileName(file: string): SecretFinding[] {
  const base = path.basename(file);
  const rule = FILE_NAME_RULES.find((candidate) => candidate.pattern.test(base));
  return rule ? [{ file, rule: rule.name }] : [];
}

/**
 * Patterns from `.secretsignore`: one repository-relative path per line, a
 * trailing `/` matches everything below a directory, `#` starts a comment.
 */
async function readIgnorePatterns(repoPath: string): Promise<string[]> {
  const ignorePath = path.join(repoPath, SECRETS_IGNORE_FILE);
  if (!(await fs.pathExists(ignorePath))) {
    return [];
  }
  const raw = await fs.readFile(ignorePath, "utf8");
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

function isIgnored(file: string, patterns: string[]): boolean {
  return patterns.some((pattern) => (pattern.endsWith("/") ? file.startsWith(pattern) : file === pattern));
}

/** Files `git add -A` would include: tracked files plus untracked, non-ignored ones. */
async function committableFiles(repoPath: string): Promise<string[]> {
  const output = await simpleGit(repoPath).raw(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  return [...new Set(output.split("\0").filter(Boolean))];
}

function isBinary(buffer: Buffer): boolean {
  return buffer.subarray(0, 8000).includes(0);
}

/** Scans every file that a push would publish, skipping paths listed in `.secretsignore`. */
export async function scanRepo(repoPath: string): Promise<SecretFinding[]> {
  const ignore = await readIgnorePatterns(repoPath);
  const findings: SecretFinding[] = [];

  for (const file of await committableFiles(repoPath)) {
    if (file === SECRETS_IGNORE_FILE || isIgnored(file, ignore)) {
      continue;
    }

    findings.push(...scanFileName(file));

    const absolute = path.join(repoPath, file);
    const stat = await fs.lstat(absolute).catch(() => null);
    if (!stat?.isFile() || stat.size > MAX_FILE_BYTES) {
      continue;
    }

    const buffer = await fs.readFile(absolute);
    if (!isBinary(buffer)) {
      findings.push(...scanContent(file, buffer.toString("utf8")));
    }
  }

  return findings;
}

export function formatFinding(finding: SecretFinding): string {
  const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;
  return `${location}  ${finding.rule}${finding.excerpt ? `  ${finding.excerpt}` : ""}`;
}
