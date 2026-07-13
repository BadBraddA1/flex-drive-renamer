# Flex Drive Renamer (`/flexdr`)

TUI tool: load a **Flex CSV** (Barcode + Stencil/name), plug in a USB stick, **scan the barcode**, and rename the volume to the matching drive name (e.g. `USB Drive - 040`).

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
flexdr
# or
flexdr --csv "C:\Users\you\Downloads\flex-export.csv"
```

3. Plug in the USB drive and wait for Windows/macOS to mount it.
4. Scan the barcode on the drive (keyboard wedge → digits + Enter).
5. Confirm the match → volume is renamed.
6. Unplug, next stick — keep scanning.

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

## FAT label length note

Many USB sticks are **FAT32/exFAT** and only allow short volume names (~11–15 characters).  
`USB Drive - 040` is 16 characters, so on FAT the tool **auto-shortens** (e.g. `UD-040`).  
**NTFS** keeps the full stencil name (up to 32 chars).

## Flags

| Flag | Meaning |
|------|---------|
| `--csv <path>` | Flex export path |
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

## Repo

https://github.com/BadBraddA1/flex-drive-renamer
