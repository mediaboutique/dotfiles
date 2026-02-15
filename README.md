# dot

CLI tool to manage files and directories via symlinks, backed by your own Git repository.

## Features

- `init`: configure a remote Git repository and create local storage/config.
- `link`: move files/directories into storage and place a symlink at the original path.
- `unlink`: restore files/directories to their original path and remove the symlink.
- `status`: show current state (including Git status).
- `ui` or `status --web`: start a local, read-only control panel in the browser.

## Requirements

- Node.js 20+
- macOS or Linux

## Installation

### Global install via npm

```bash
npm install -g dot
```

### One-off run via npx

```bash
npx dot --help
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
dot init --remote git@github.com:username/dotfiles-backup.git
```

Optional paths:

```bash
dot init --remote <git-url> --storage <path> --config <path>
```

Defaults:

- Config: platform-specific via `env-paths` (for example Linux `~/.config/dot/config.json`)
- Storage: platform-specific via `env-paths` (for example Linux `~/.local/share/dot`)
- Repository: `<storage>/repo`

## Usage

### Link files or directories

```bash
dot link ~/.zshrc ~/.gitconfig
```

Per path this will:

1. Move the item to `<repo>/<absolute-path-without-leading-slash>`.
2. Create a symlink at the original location to that new location.
3. Register the item in `.dotlinks.json` inside the repository.

### Unlink files or directories

```bash
dot unlink ~/.zshrc
```

Per path this will:

1. Verify the original location is a symlink.
2. Verify the symlink target is inside the storage repository.
3. Move the item back to the original location.
4. Remove the entry from `.dotlinks.json`.

### View status

```bash
dot status
dot status --json
```

### Open control panel

```bash
dot ui
# or
dot status --web
```

The server starts on port `4321` by default, with fallback to the next available port.

## Commands

- `dot init --remote <git-url> [--storage <path>] [--config <path>]`
- `dot link <paths...> [--config <path>]`
- `dot unlink <paths...> [--config <path>]`
- `dot status [--json] [--web] [--config <path>]`
- `dot ui [--config <path>]`
- `dot version`

## Exit codes

- `0`: success
- `1`: user error (for example invalid path or conflict)
- `2`: operational error (for example Git/IO/permission failure)

## Conflict policy

This version is strict:

- If the storage destination already exists during `link`, the operation fails.
- If a path does not match unlink expectations (not a symlink, target outside repo, missing target), the operation fails.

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
- `src/core`: core logic (config, link/unlink, status, git)
- `src/web`: local control panel
- `test`: unit tests
