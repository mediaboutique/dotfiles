export type LinkType = "file" | "dir";

export interface DotConfig {
  storageRoot: string;
  repoPath: string;
  remote: string;
}

export interface LinkEntry {
  original: string;
  stored: string;
  type: LinkType;
  linkedAt: string;
}

export type ApplyOutcome = "linked" | "already-linked" | "conflict" | "missing-stored";

export interface ApplyResult {
  entry: LinkEntry;
  outcome: ApplyOutcome;
  details?: string;
}

export type MigrateOutcome = "migrated" | "conflict" | "missing-stored";

export interface MigrateResult {
  entry: LinkEntry;
  outcome: MigrateOutcome;
  details?: string;
}

export type EntryState ="ok" | "broken-link" | "missing-stored" | "conflict";

export interface EntryStatus extends LinkEntry {
  state: EntryState;
  details?: string;
}

export interface StatusReport {
  config: DotConfig;
  entries: EntryStatus[];
  summary: {
    total: number;
    ok: number;
    brokenLink: number;
    missingStored: number;
    conflict: number;
  };
  git: {
    clean: boolean;
    ahead: number;
    behind: number;
    current?: string;
  } | null;
}
