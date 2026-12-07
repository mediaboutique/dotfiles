import type { EntryState, EntryStatus, StatusReport } from "../../src/core/types.js";

export type { EntryState, EntryStatus, StatusReport };

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Request failed (${response.status}).`);
  }
  return response;
}

export async function fetchStatus(): Promise<StatusReport> {
  return (await request("/api/status")).json();
}

export async function unlinkPath(original: string): Promise<void> {
  await request("/api/unlink", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ original }),
  });
}

export function displayPath(path: string, type: EntryStatus["type"]): string {
  return type === "dir" ? `${path}/` : path;
}

/** Only these states can be unlinked; see unlinkPaths in src/core/links.ts. */
export function canUnlink(entry: EntryStatus): boolean {
  return entry.state === "ok" || entry.state === "broken-link";
}
