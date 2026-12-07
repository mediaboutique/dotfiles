import type { EntryState } from "./api";

/** Label and dot color per entry state, shared by the summary and the table. */
export const states: Record<EntryState, { label: string; dot: string }> = {
  ok: { label: "Linked", dot: "bg-ok" },
  "broken-link": { label: "Broken link", dot: "bg-broken" },
  "missing-stored": { label: "Missing in repo", dot: "bg-missing" },
  conflict: { label: "Conflict", dot: "bg-conflict" },
};
