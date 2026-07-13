const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const RED = "\x1b[31m";

export { RESET, BOLD, DIM, CYAN, GREEN, YELLOW, RED };

export function printBanner() {
  console.log(`
${BOLD}${CYAN}╔══════════════════════════════════════════════╗
║         Flex Drive Renamer  /flexdr          ║
║   CSV barcodes → scan stick → rename volume  ║
╚══════════════════════════════════════════════╝${RESET}
`);
}

export function renderStatus({
  csvName,
  catalogCount,
  platform,
  done,
  lastBarcode,
  lastName,
  phase,
  recent = [],
}) {
  const recentBlock =
    recent.length === 0
      ? `  ${DIM}(none yet)${RESET}`
      : recent
          .slice(-6)
          .map((r) => `  ${GREEN}✓${RESET} ${r.barcode} → ${r.name}`)
          .join("\n");

  return [
    "",
    `${BOLD}${CYAN}┌─ Flex Drive Renamer ────────────────────────${RESET}`,
    `  ${DIM}${"CSV".padEnd(12)}${RESET}${csvName || "—"}`,
    `  ${DIM}${"Barcodes".padEnd(12)}${RESET}${catalogCount}`,
    `  ${DIM}${"Platform".padEnd(12)}${RESET}${platform}`,
    `  ${DIM}${"Renamed".padEnd(12)}${RESET}${done}`,
    `  ${DIM}${"Last".padEnd(12)}${RESET}${
      lastBarcode ? `${lastBarcode} → ${lastName}` : "—"
    }`,
    `  ${DIM}${"Status".padEnd(12)}${RESET}${YELLOW}${phase}${RESET}`,
    `${BOLD}${CYAN}├─ Recent ────────────────────────────────────${RESET}`,
    recentBlock,
    `${BOLD}${CYAN}└─────────────────────────────────────────────${RESET}`,
    "",
  ].join("\n");
}

export function showStatus(state) {
  if (process.stdout.isTTY) console.clear();
  console.log(renderStatus(state));
}
