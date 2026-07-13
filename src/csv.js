import fs from "node:fs";

/**
 * Minimal CSV parse (handles quotes and commas inside quotes).
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\r") {
      // ignore; handle \r\n via \n
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}

function normHeader(h) {
  return String(h || "")
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, " ")
    .replace(/\s+/g, " ");
}

const BARCODE_ALIASES = [
  "barcode",
  "bar code",
  "barcodes",
  "upc",
  "ean",
  "scan code",
  "scancode",
];

const NAME_ALIASES = [
  "stencil",
  "name",
  "drive name",
  "label",
  "volume name",
  "unit name",
  "description",
  "serial number", // fallback if stencil missing
  "serial",
];

function findColumnIndex(headers, aliases) {
  const normalized = headers.map(normHeader);
  for (const alias of aliases) {
    const i = normalized.indexOf(alias);
    if (i !== -1) return i;
  }
  // partial contains
  for (let i = 0; i < normalized.length; i++) {
    for (const alias of aliases) {
      if (normalized[i].includes(alias)) return i;
    }
  }
  return -1;
}

/**
 * Load Flex CSV → Map barcode → { barcode, name, raw }
 * Prefers Stencil for the volume label.
 */
export function loadFlexCsv(filePath) {
  const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const rows = parseCsv(text);
  if (rows.length < 2) {
    throw new Error("CSV needs a header row and at least one data row");
  }

  const headers = rows[0];
  let barcodeIdx = findColumnIndex(headers, BARCODE_ALIASES);
  let nameIdx = findColumnIndex(headers, NAME_ALIASES);

  // Prefer stencil over serial if both match NAME_ALIASES order — already ordered
  // If "serial number" won but "stencil" exists, prefer stencil
  const stencilIdx = findColumnIndex(headers, ["stencil"]);
  if (stencilIdx !== -1) nameIdx = stencilIdx;

  if (barcodeIdx === -1) {
    throw new Error(
      `No barcode column found. Headers: ${headers.join(", ")}`
    );
  }
  if (nameIdx === -1) {
    throw new Error(
      `No name/stencil column found. Headers: ${headers.join(", ")}`
    );
  }

  /** @type {Map<string, { barcode: string, name: string }>} */
  const byBarcode = new Map();
  let skipped = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const barcode = String(row[barcodeIdx] ?? "")
      .trim()
      .replace(/\s+/g, "");
    const name = sanitizeVolumeLabel(String(row[nameIdx] ?? "").trim());
    if (!barcode || !name) {
      skipped += 1;
      continue;
    }
    byBarcode.set(barcode, { barcode, name });
  }

  return {
    path: filePath,
    barcodeColumn: headers[barcodeIdx],
    nameColumn: headers[nameIdx],
    count: byBarcode.size,
    skipped,
    byBarcode,
  };
}

/**
 * Volume labels: strip characters that break FAT/NTFS labels.
 * NTFS allows more; FAT is pickier — keep it conservative.
 */
export function sanitizeVolumeLabel(name) {
  return String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32); // NTFS max 32; FAT16/32 often 11 — we still allow 32 and warn on FAT
}

export function lookupBarcode(catalog, scanned) {
  const key = String(scanned || "")
    .trim()
    .replace(/\s+/g, "");
  if (!key) return null;
  return catalog.byBarcode.get(key) || null;
}
