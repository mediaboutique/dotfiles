#!/usr/bin/env node

import { Command } from "commander";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runApply } from "./commands/apply.js";
import { runInit } from "./commands/init.js";
import { runMigrate } from "./commands/migrate.js";
import { runLink } from "./commands/link.js";
import { runUnlink } from "./commands/unlink.js";
import { runStatus } from "./commands/status.js";
import { runUi } from "./commands/ui.js";
import { runDoctor } from "./commands/doctor.js";
import { runReset } from "./commands/reset.js";
import { runPush } from "./commands/push.js";
import { runScan } from "./commands/scan.js";
import { OperationalError, UserError } from "./core/errors.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function pkgVersion(): Promise<string> {
  const packageJsonPath = path.join(__dirname, "..", "package.json");
  try {
    const raw = await readFile(packageJsonPath, "utf8");
    const json = JSON.parse(raw) as { version?: string };
    return json.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function withHandler(fn: (...args: any[]) => Promise<void>): (...args: any[]) => Promise<void> {
  return async (...args: any[]) => {
    try {
      await fn(...args);
    } catch (error) {
      if (error instanceof UserError || error instanceof OperationalError) {
        console.error(error.message);
        process.exit(error.exitCode);
      }

      console.error((error as Error).message);
      process.exit(2);
    }
  };
}

async function main(): Promise<void> {
  const program = new Command();
  program
    .name("dotfiles")
    .description("Manage linked dotfiles backed by your own git repository")
    .version(await pkgVersion(), "-v, --version", "show version");

  program.command("version").action(
    withHandler(async () => {
      console.log(await pkgVersion());
    }),
  );

  program
    .command("init")
    .requiredOption("--remote <git-url>", "git remote URL")
    .option("--storage <path>", "custom storage root")
    .option("--config <path>", "custom config path")
    .action(withHandler(runInit));

  program
    .command("link")
    .argument("<paths...>", "paths to link")
    .option("--config <path>", "custom config path")
    .action(withHandler(runLink));

  program
    .command("unlink")
    .argument("<paths...>", "paths to unlink")
    .option("--config <path>", "custom config path")
    .action(withHandler(runUnlink));

  program
    .command("apply")
    .description("create symlinks for all tracked paths, e.g. on a new machine")
    .option("--config <path>", "custom config path")
    .action(withHandler(runApply));

  program
    .command("migrate")
    .description("move items stored by older versions to home/ or root/ and repoint their symlinks")
    .option("--config <path>", "custom config path")
    .action(withHandler(runMigrate));

  program
    .command("status")
    .option("--config <path>", "custom config path")
    .option("--json", "print json status")
    .option("--web", "open web control panel")
    .action(withHandler(runStatus));

  program
    .command("ui")
    .option("--config <path>", "custom config path")
    .action(withHandler(runUi));

  program
    .command("doctor")
    .option("--config <path>", "custom config path")
    .action(withHandler(runDoctor));

  program
    .command("reset")
    .description("restore all tracked files and remove dotfiles storage and config")
    .option("--config <path>", "custom config path")
    .option("--yes", "confirm destructive reset without prompt")
    .action(withHandler(runReset));

  program
    .command("push")
    .description("commit and push pending changes in the dotfiles repository")
    .option("--config <path>", "custom config path")
    .option("--message <msg>", "commit message")
    .option("--no-scan", "skip the secret scan before committing")
    .action(withHandler(runPush));

  program
    .command("scan")
    .description("check the files a push would publish for secrets")
    .option("--config <path>", "custom config path")
    .action(withHandler(runScan));

  await program.parseAsync(process.argv);
}

await main();
