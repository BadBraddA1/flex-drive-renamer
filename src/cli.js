#!/usr/bin/env node

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadFlexCsv, lookupBarcode, normalizeDroppedPath } from "./csv.js";
import {
  listRemovableDrives,
  findNewDrives,
  renameDrive,
  platformName,
} from "./drives.js";
import {
  printBanner,
  showStatus,
  BOLD,
  DIM,
  CYAN,
  GREEN,
  YELLOW,
  RED,
  RESET,
} from "./status.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function printHelp() {
  console.log(`
Flex Drive Renamer — load a Flex CSV, scan a drive barcode, rename the USB volume.

Works on Windows and macOS.

Usage:
  flexdr                         Interactive walkthrough
  flexdr --csv path\\to\\flex.csv
  flexdr --csv file.csv --dry-run

Workflow:
  1. Export CSV from Flex (needs Barcode + Stencil columns)
  2. Run flexdr — drag the CSV onto the terminal when asked (or pass --csv)
  3. Plug in a USB drive
  4. Scan its barcode (Flex scanners send *CODE then Enter — we strip the *)
  5. We match → FSI_D_## and rename the volume
  6. Unplug, next drive — rinse and repeat

Options:
  --csv <path>     Flex export CSV
  --prefix <str>   Volume prefix (default: FSI_D_ → FSI_D_040)
  --dry-run        Look up only; do not rename
  --drive <id>     Force drive (Windows letter e.g. E, or macOS volume name)
  --help, -h
`);
}

function parseArgs(argv) {
  const args = {
    csv: null,
    dryRun: false,
    drive: null,
    prefix: "FSI_D_",
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value after ${a}`);
      return v;
    };
    switch (a) {
      case "--help":
      case "-h":
        args.help = true;
        break;
      case "--dry-run":
        args.dryRun = true;
        break;
      case "--csv":
        args.csv = next();
        break;
      case "--drive":
        args.drive = next();
        break;
      case "--prefix":
        args.prefix = next();
        break;
      default:
        throw new Error(`Unknown argument: ${a}`);
    }
  }
  return args;
}

async function ask(rl, label, { defaultValue } = {}) {
  const hint =
    defaultValue != null && String(defaultValue) !== ""
      ? ` ${DIM}[${defaultValue}]${RESET}`
      : "";
  const raw = (await rl.question(`${CYAN}?${RESET} ${label}${hint}: `)).trim();
  return raw === "" ? defaultValue : raw;
}

async function pickCsv(rl, provided) {
  if (provided) {
    const resolved = path.resolve(normalizeDroppedPath(provided));
    if (!fs.existsSync(resolved)) throw new Error(`CSV not found: ${resolved}`);
    return resolved;
  }

  printBanner();
  console.log(`${BOLD}Step 1 — Flex CSV${RESET}`);
  console.log(
    `${DIM}Export from Flex with Barcode + Stencil columns.${RESET}`
  );
  console.log(
    `${DIM}Tip: drag the CSV file onto this terminal window to paste its path.${RESET}\n`
  );

  const sample = path.join(__dirname, "../test/fixtures/sample-flex.csv");
  const typed = await ask(rl, "CSV path (or drop file here)", {
    defaultValue: fs.existsSync(sample) ? sample : "",
  });
  if (!typed) throw new Error("CSV path required");
  const resolved = path.resolve(normalizeDroppedPath(typed));
  if (!fs.existsSync(resolved)) throw new Error(`CSV not found: ${resolved}`);
  return resolved;
}

async function pickTargetDrive(rl, { forcedId, beforeSnapshot }) {
  let drives = await listRemovableDrives();

  if (forcedId) {
    const hit = drives.find(
      (d) =>
        d.id.toLowerCase() === forcedId.toLowerCase() ||
        d.label.toLowerCase() === forcedId.toLowerCase() ||
        d.path.toLowerCase().includes(forcedId.toLowerCase())
    );
    if (!hit) throw new Error(`Drive not found: ${forcedId}`);
    return hit;
  }

  if (beforeSnapshot) {
    const newcomers = findNewDrives(beforeSnapshot, drives);
    if (newcomers.length === 1) return newcomers[0];
    if (newcomers.length > 1) {
      console.log(`${YELLOW}Several new drives appeared:${RESET}`);
      newcomers.forEach((d, i) =>
        console.log(`  ${CYAN}${i + 1}${RESET}) ${d.label}  ${DIM}${d.path}${RESET}`)
      );
      const pick = await ask(rl, "Which drive?", { defaultValue: "1" });
      const idx = Number(pick) - 1;
      if (!newcomers[idx]) throw new Error("Invalid drive choice");
      return newcomers[idx];
    }
  }

  // Prefer single removable
  const removable = drives.filter((d) => d.removable);
  const pool = removable.length ? removable : drives;

  if (pool.length === 0) {
    throw new Error(
      "No removable drives found. Plug in the USB, wait for it to mount, scan again."
    );
  }
  if (pool.length === 1) return pool[0];

  console.log(`${BOLD}Select the USB to rename:${RESET}`);
  pool.forEach((d, i) =>
    console.log(
      `  ${CYAN}${i + 1}${RESET}) ${d.label}  ${DIM}${d.path}${d.removable ? " (removable)" : ""}${RESET}`
    )
  );
  const pick = await ask(rl, "Drive number", { defaultValue: "1" });
  const idx = Number(pick) - 1;
  if (!pool[idx]) throw new Error("Invalid drive choice");
  return pool[idx];
}

async function runSession(rl, { catalog, dryRun, drive: forcedDrive }) {
  const recent = [];
  let done = 0;
  const platform = platformName();

  const base = (phase) => ({
    csvName: path.basename(catalog.path),
    catalogCount: catalog.count,
    platform,
    done,
    lastBarcode: recent.at(-1)?.barcode || null,
    lastName: recent.at(-1)?.name || null,
    phase,
    recent,
  });

  showStatus(
    base("Plug in a USB, then scan its barcode (or type it and press Enter)")
  );

  console.log(`${DIM}Columns: ${catalog.barcodeColumn} → ${catalog.nameColumn}${RESET}`);
  console.log(`${DIM}q + Enter to quit${RESET}\n`);

  while (true) {
    // Snapshot before scan so a newly plugged drive is obvious
    let before = [];
    try {
      before = await listRemovableDrives();
    } catch {
      before = [];
    }

    showStatus(base("Waiting for barcode scan…"));
    const scanned = (
      await rl.question(
        `${YELLOW}▸${RESET} Scan barcode (Flex *CODE + Enter is OK)… `
      )
    ).trim();

    if (!scanned || scanned.toLowerCase() === "q" || scanned.toLowerCase() === "quit") {
      console.log("Bye.");
      break;
    }

    const match = lookupBarcode(catalog, scanned);
    if (!match) {
      console.log(
        `${RED}No match for barcode “${scanned}” in CSV (${catalog.count} rows).${RESET}`
      );
      await rl.question(`${DIM}Enter to continue…${RESET} `);
      continue;
    }

    console.log(
      `${GREEN}Match:${RESET} ${BOLD}${match.barcode}${RESET} → stencil ${DIM}${match.name}${RESET} → volume ${BOLD}${match.label}${RESET}`
    );

    let target;
    try {
      // Give the OS a moment if the stick was just plugged in
      await new Promise((r) => setTimeout(r, 400));
      target = await pickTargetDrive(rl, {
        forcedId: forcedDrive,
        beforeSnapshot: before,
      });
    } catch (err) {
      console.log(`${RED}${err.message}${RESET}`);
      await rl.question(`${DIM}Enter to continue…${RESET} `);
      continue;
    }

    console.log(
      `${DIM}Target:${RESET} ${target.label}  ${DIM}${target.path}${RESET}`
    );

    if (dryRun) {
      console.log(
        `${YELLOW}Dry run:${RESET} would rename → ${BOLD}${match.label}${RESET}`
      );
      recent.push({ barcode: match.barcode, name: match.label });
      done += 1;
      await rl.question(`${DIM}Enter for next…${RESET} `);
      continue;
    }

    const confirm = (
      await ask(rl, `Rename to “${match.label}”? (y/n)`, { defaultValue: "y" })
    ).toLowerCase();
    if (confirm !== "y" && confirm !== "yes") {
      console.log("Skipped.");
      continue;
    }

    try {
      const updated = await renameDrive(target, match.label, {
        labelMode: "full",
      });
      done += 1;
      recent.push({ barcode: match.barcode, name: match.label });
      showStatus(base(`Renamed → ${updated.label || match.label}`));
      console.log(
        `${GREEN}${BOLD}Done.${RESET} ${target.path} is now ${BOLD}${updated.label || match.label}${RESET}`
      );
      console.log(`${DIM}Unplug and grab the next drive when ready.${RESET}\n`);
    } catch (err) {
      console.log(`${RED}Rename failed: ${err.message}${RESET}`);
      if (process.platform === "win32") {
        console.log(
          `${DIM}Tip: close File Explorer windows on that drive, or run the terminal as Administrator if needed.${RESET}`
        );
      }
      await rl.question(`${DIM}Enter to continue…${RESET} `);
    }
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    printHelp();
    process.exit(1);
  }

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  const rl = readline.createInterface({ input, output });

  try {
    const csvPath = await pickCsv(rl, args.csv);
    const catalog = loadFlexCsv(csvPath, { labelPrefix: args.prefix });

    console.log(
      `${GREEN}Loaded ${catalog.count} barcodes${RESET} from ${path.basename(csvPath)}` +
        ` ${DIM}(labels like ${args.prefix}040)${RESET}` +
        (catalog.skipped ? ` ${DIM}(${catalog.skipped} rows skipped)${RESET}` : "")
    );

    if (args.dryRun && args.csv && !process.stdin.isTTY) {
      console.log("Dry-run catalog OK.");
      for (const [, row] of [...catalog.byBarcode.entries()].slice(0, 5)) {
        console.log(`  ${row.barcode} → ${row.name} → ${row.label}`);
      }
      return;
    }

    await runSession(rl, {
      catalog,
      dryRun: args.dryRun,
      drive: args.drive,
    });
  } catch (err) {
    console.error(`${RED}${err.message}${RESET}`);
    process.exit(1);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
