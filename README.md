# Dotfiles management, but user-friendly.

CLI tool to manage files and directories via symlinks, backed by your own Git repository.

## Features

- `init`: configure a remote Git repository and create local storage/config.
- `link`: move files/directories into storage and place a symlink at the original path.
- `unlink`: restore files/directories to their original path and remove the symlink.
- `apply`: create the symlinks for all tracked paths, for example on a new machine.
- `migrate`: move items stored by older versions to the current `home/` or `root/` layout.
- `status`: show current state (including Git status).
- `push`: scan for secrets, then commit and push pending changes to the remote repository.
- `scan`: check the files a push would publish for secrets.
- `doctor`: verify setup health (config, paths, Git remote).
- `reset`: restore all tracked files and remove dotfiles storage and config entirely.
- `ui` or `status --web`: start a local control panel to inspect and unlink tracked paths.

## Requirements

- Node.js 20+
- macOS or Linux

## Installation

The package is published to GitHub Packages as `@arnehendriksen/dotfiles`,
not to the public npm registry (where `dotfiles` is an unrelated package).
Point the scope at GitHub Packages once, and log in with a GitHub token that
has the `read:packages` scope; GitHub Packages requires it even for public
packages:

```bash
npm config set @arnehendriksen:registry https://npm.pkg.github.com
npm login --scope=@arnehendriksen --auth-type=legacy --registry=https://npm.pkg.github.com
```

### Global install via npm

```bash
npm install -g @arnehendriksen/dotfiles
```

This installs the `dotfiles` command.

### One-off run via npx

```bash
npx @arnehendriksen/dotfiles --help
```

For local development in this repository:

```bash
npm install
npm run build
```

Then run locally with:

```bash
npx . --help
```

## Initial setup

Provide your own Git remote during setup:

```bash
dotfiles init --remote git@github.com:username/dotfiles-backup.git
```

Optional paths:

```bash
dotfiles init --remote <git-url> --storage <path> --config <path>
```

Defaults:

- Config: platform-specific via `env-paths` (for example Linux `~/.config/dotfiles/config.json`)
- Storage: platform-specific via `env-paths` (for example Linux `~/.local/share/dotfiles`)
- Repository: `<storage>/repo`

When using a custom `--config` path, `init` prints an export hint so you do not have to pass `--config` on every subsequent command:

```
To avoid passing --config on every command, add to your shell config:
  export DOTFILES_CONFIG=/path/to/config.json
```

All commands respect the `DOTFILES_CONFIG` environment variable as a fallback between `--config` and the default path.

## Usage

### Link files or directories

```bash
dotfiles link ~/.zshrc ~/.gitconfig
```

Per path this will:

1. Move the item into the repository: `<repo>/home/<path>` for paths inside your home directory, `<repo>/root/<absolute-path>` for anything else.
2. Create a symlink at the original location to that new location.
3. Register the item in `.dotlinks.json` inside the repository, with the original path as `~/...` when it is inside your home directory.

Because `.dotlinks.json` stores home paths as `~/...`, the same repository works on machines with a different home directory (for example `/Users/arne` on macOS and `/home/arne` on Linux). Entries created by older versions hold absolute paths; they keep working as-is and are rewritten to `~/...` on the next `link`, `unlink` or `push`. Their files stay at their old location in the repository (for example `Users/arne/.zshrc`) until you run `dotfiles migrate`.

### Unlink files or directories

```bash
dotfiles unlink ~/.zshrc
```

Per path this will:

1. If the original path exists, verify it is a symlink to the tracked item.
2. Verify the stored item exists inside the storage repository.
3. Move the item back to the original location, even if the symlink is missing.
4. Remove the entry from `.dotlinks.json`.

### Set up a new machine

```bash
dotfiles init --remote git@github.com:username/dotfiles-backup.git
dotfiles apply
```

`apply` creates a symlink for every entry in `.dotlinks.json`. Per entry it reports:

- `linked`: the symlink was created (missing parent directories included).
- `already-linked`: the symlink already points to the stored item.
- `conflict`: something else already exists at the original path; it is left untouched.
- `missing-stored`: the stored item is not in the repository.

It never overwrites. If any entry is a conflict or missing, it exits with code `1` after processing the others. Move the conflicting file aside and run `apply` again.

### Migrate items stored by older versions

```bash
dotfiles migrate
```

Older versions stored items under their absolute path, for example `<repo>/Users/arne/.zshrc`. `migrate` moves each such item to the current location (`<repo>/home/.zshrc`, or `<repo>/root/...` outside your home directory), repoints its symlink and updates `.dotlinks.json`. Directories it leaves empty are removed. Entries already in the current layout are skipped. Per entry it reports:

- `migrated`: the item was moved and its symlink repointed.
- `conflict`: the new location is already taken, or the original path is something other than the symlink to the stored item; the entry is left untouched.
- `missing-stored`: the stored item is not in the repository.

It never overwrites. If any entry fails, it exits with code `1` after processing the others. Run `dotfiles push` afterwards to commit the moves.

### View status

```bash
dotfiles status
dotfiles status --json
```

### Push changes to remote

```bash
dotfiles push
dotfiles push --message "add work config"
```

Rewrites legacy absolute paths in `.dotlinks.json` to `~/...`, then stages all changes in the repository, commits, and pushes to the configured remote. If the repository is already clean, it exits without doing anything.

Before committing, `push` runs the same check as `dotfiles scan` and aborts with exit code `1` if it finds a possible secret. `--no-scan` skips that check.

### Check for secrets

```bash
dotfiles scan
```

Checks every file a push would publish: files tracked in the repository plus untracked files that `.gitignore` does not exclude. Per finding it prints the file, the line, the rule and a redacted excerpt. It exits with code `1` if it finds anything.

It looks for:

- Private keys and provider tokens: AWS, GitHub, GitLab, Slack, Stripe, Google, Anthropic, OpenAI and npm.
- Credentials in URLs, such as `https://user:password@host`.
- Literal values assigned to names containing `password`, `secret`, `token`, `api_key` or `access_key`. Values read from a variable or command (`$VAR`, `${VAR}`, `$(...)`, `process.env`) are not reported.
- Files that hold credentials by name: `id_rsa` and other SSH private keys, `*.pem`, `*.key`, `.env`, `.netrc`, `credentials.json`.

Files larger than 1 MiB and binary files are only checked by name.

To fix a finding, move the secret out of the tracked file, for example into an untracked file your shell sources, or exclude the path in the repository's `.gitignore`. For a false positive, add the path to `.secretsignore` in the repository root: one repository-relative path per line, a trailing `/` covers a whole directory, `#` starts a comment.

```
# example tokens in documentation
home/.config/tool/README.md
home/notes/
```

The scan only covers the current files. A secret that was pushed before stays in the remote's Git history: revoke and replace it.

### Check setup health

```bash
dotfiles doctor
```

Verifies:

- Config source (flag, `$DOTFILES_CONFIG`, or default)
- Config file exists and is valid
- Storage root directory exists
- Repo directory exists
- Repo is a valid Git repository
- Git remote matches the configured value

For symlink health, use `dotfiles status`.

### Remove dotfiles entirely

```bash
dotfiles reset
```

Without `--yes`, prints a preview of what would happen and exits. To proceed:

```bash
dotfiles reset --yes
```

This will:

1. Restore all tracked files to their original paths.
2. Remove the storage root (including the Git repository).
3. Remove the config file.

If any file cannot be restored, the operation aborts before removing storage or config.

### Open control panel

```bash
dotfiles ui
# or
dotfiles status --web
```

The server starts on port `4321` by default, with fallback to the next available port.
Use the **Unlink** button in a tracked item's row, then confirm, to restore the item and stop tracking it.
The toggle in the header switches the color scheme between System, Light and Dark; the browser remembers the choice.

## Commands

- `dotfiles init --remote <git-url> [--storage <path>] [--config <path>]`
- `dotfiles link <paths...> [--config <path>]`
- `dotfiles unlink <paths...> [--config <path>]`
- `dotfiles apply [--config <path>]`
- `dotfiles migrate [--config <path>]`
- `dotfiles status [--json] [--web] [--config <path>]`
- `dotfiles push [--message <msg>] [--no-scan] [--config <path>]`
- `dotfiles scan [--config <path>]`
- `dotfiles doctor [--config <path>]`
- `dotfiles reset [--yes] [--config <path>]`
- `dotfiles ui [--config <path>]`
- `dotfiles version`

## Exit codes

- `0`: success
- `1`: user error (for example invalid path or conflict)
- `2`: operational error (for example Git/IO/permission failure)

## Conflict policy

This version is strict:

- If the storage destination already exists during `link`, the operation fails.
- If a path already exists during `apply` and is not the expected symlink, that entry is reported as a conflict and skipped.
- Unlink fails if the original path is occupied by anything other than the expected symlink, or if the stored item is missing.

No automatic overwrite or backup rename is performed.

## Development

```bash
npm install
npm run typecheck
npm run test
npm run build
```

Important directories:

- `src/commands`: CLI commands
- `src/core`: core logic (config, link/unlink, status, git, secret scan)
- `src/web`: local control panel server (status and unlink API, serves the built UI)
- `ui`: control panel front end
- `test`: unit tests

### Control panel front end

The control panel in `ui/` is a Vite + Vue 3 app, styled with Tailwind CSS v4 and built on the unstyled [ui-sdk](https://ui-sdk.dev/) components (`@ui-sdk/vue`). ui-sdk is in beta, so `@ui-sdk/vue` and `@ui-sdk/core` are pinned to an exact version: upgrade them together and re-check the dialog and toasts.

`npm run build` compiles it to `dist/ui`, which the server serves. The server resolves that folder from the package root, so `npm run dev -- ui` also serves the last build: run `npm run build:ui` first.

To work on it with hot reload:

1. Start the server: `npm run dev -- ui`. It prints the URL it listens on, `http://127.0.0.1:4321` unless that port was taken.
2. In a second terminal, start Vite: `npm run dev:ui`, and open the URL Vite prints.

Vite proxies `/api` to `http://127.0.0.1:4321`. If the server fell back to another port, pass it: `DOTFILES_API_URL=http://127.0.0.1:4322 npm run dev:ui`. The proxy rewrites the `Origin` header to the server's own, because `POST /api/unlink` rejects requests from any other origin.
