import { runStatus } from "./status.js";

interface UiOptions {
  config?: string;
}

export async function runUi(options: UiOptions): Promise<void> {
  await runStatus({ ...options, web: true });
}
