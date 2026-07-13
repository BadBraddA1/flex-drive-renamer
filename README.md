# Flex Drive Renamer (`/flexdr` · `/flexdrive`)

Part of **[Flex Fleet](https://github.com/BadBraddA1/flex-fleet)** — Fogarty Services Inc tooling for Flex.

TUI tool: load a **Flex CSV** (Barcode + Stencil/name), plug in a USB stick, **scan the barcode**, and rename the volume to **`FSI_D_040`** (Fogarty Services Inc + drive number from the stencil).

**Windows and macOS.**

## Install

### Windows

1. Install [Node.js 18+](https://nodejs.org/)
2. Clone this repo
3. Double-click `bin\install-windows.cmd` (or run it from Command Prompt)
4. Add the printed folder to your User **PATH**, open a **new** terminal
5. Run `flexdr`

```bat
git clone https://github.com/BadBraddA1/flex-drive-renamer.git
cd flex-drive-renamer
bin\install-windows.cmd
flexdr --help
```

### macOS

```bash
git clone https://github.com/BadBraddA1/flex-drive-renamer.git ~/flex-drive-renamer
~/flex-drive-renamer/bin/install-shell.sh
# new tab:
/flexdr --help
```

## Workflow

1. In Flex, export a CSV that includes **Barcode** and **Stencil** (or Name).
2. Run:

```bash
/flexdr
# or
/flexdrive
```

3. When asked for the CSV, **drag the file onto the terminal** (path pastes in) and press Enter — or pass `--csv path`.
4. Plug in the USB drive and wait for it to mount.
5. Scan the barcode. Flex scanners send `*1017048` then Enter — we strip the `*` automatically.
6. Confirm → volume becomes `FSI_D_040`. Unplug and scan the next stick.

Dry run (no rename):

```bash
flexdr --csv test/fixtures/sample-flex.csv --dry-run
```

## CSV columns

| Column (any of these) | Used for |
|----------------------|----------|
| `Barcode`, `Bar Code`, `UPC` | Lookup key from the scanner |
| `Stencil`, `Name`, `Label` | Volume label to apply |

Sample row:

```csv
Barcode,Stencil
1017048,USB Drive - 040
```

## Volume label format

Fogarty Services Inc drives are renamed:

```text
USB Drive - 040  →  FSI_D_040
USB Drive - 022  →  FSI_D_022
```

Override the prefix if needed: `--prefix FSI_D_`

`FSI_D_040` is 9 characters, so it fits **FAT32** and **NTFS**.

## Flags

| Flag | Meaning |
|------|---------|
| `--csv <path>` | Flex export path |
| `--prefix <str>` | Volume prefix (default `FSI_D_`) |
| `--dry-run` | Match only; don’t rename |
| `--drive <id>` | Force target (`E` on Windows, volume name on macOS) |
| `--help` | Help |

## How it works

1. Parses the CSV into barcode → stencil map.
2. Waits for a scan (or typed barcode + Enter).
3. Lists removable drives; prefers a drive that **just appeared** after you plugged in.
4. Renames via PowerShell `Set-Volume` (Windows) or `diskutil rename` (macOS).

## Tests

```bash
npm test
npm run demo
```

## Flex Fleet

```bash
~/flex-fleet/bin/install-fleet.sh
```

| Command | Tool |
|---------|------|
| `/flexac` | [flex-auto-counter](https://github.com/BadBraddA1/flex-auto-counter) — stencil auto counter |
| `/flexdr` / `/flexdrive` | This tool — barcode → `FSI_D_040` |

Hub: https://github.com/BadBraddA1/flex-fleet

## Repo

https://github.com/BadBraddA1/flex-drive-renamer
