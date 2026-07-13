import fs from "node:fs";
import {
  buildVolumeLabel,
  DEFAULT_LABEL_PREFIX,
  sanitizeVolumeLabel,
} from "./labels.js";

export {
  buildVolumeLabel,
  DEFAULT_LABEL_PREFIX,
  sanitizeVolumeLabel,
} from "./labels.js";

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
 * Load Flex CSV → Map barcode → { barcode, name, label }
 * name = Stencil from Flex; label = volume name (default FSI_D_040).
 */
export function loadFlexCsv(filePath, { labelPrefix = DEFAULT_LABEL_PREFIX } = {}) {
  const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const rows = parseCsv(text);
  if (rows.length < 2) {
    throw new Error("CSV needs a header row and at least one data row");
  }

  const headers = rows[0];
  let barcodeIdx = findColumnIndex(headers, BARCODE_ALIASES);
  let nameIdx = findColumnIndex(headers, NAME_ALIASES);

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

  /** @type {Map<string, { barcode: string, name: string, label: string }>} */
  const byBarcode = new Map();
  let skipped = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const barcode = normalizeBarcode(row[barcodeIdx] ?? "");
    const name = sanitizeVolumeLabel(String(row[nameIdx] ?? "").trim());
    if (!barcode || !name) {
      skipped += 1;
      continue;
    }
    const label = buildVolumeLabel(name, { prefix: labelPrefix });
    byBarcode.set(barcode, { barcode, name, label });
  }

  return {
    path: filePath,
    barcodeColumn: headers[barcodeIdx],
    nameColumn: headers[nameIdx],
    labelPrefix,
    count: byBarcode.size,
    skipped,
    byBarcode,
  };
}

/**
 * Normalize a barcode from Flex CSV or a wedge scanner.
 * Flex scanners often prefix with * and send Enter after a good scan
 * (Enter is handled by the terminal; we strip * here).
 */
export function normalizeBarcode(value) {
  return String(value || "")
    .trim()
    .replace(/^\*+/, "")
    .replace(/\*+$/, "")
    .replace(/\s+/g, "");
}

/**
 * Normalize a path pasted/dropped onto the terminal.
 * Handles quotes and macOS backslash-escaped spaces.
 */
export function normalizeDroppedPath(input) {
  let p = String(input || "").trim();
  if (!p) return p;

  // Strip matching quotes
  if (
    (p.startsWith('"') && p.endsWith('"')) ||
    (p.startsWith("'") && p.endsWith("'"))
  ) {
    p = p.slice(1, -1);
  }

  // macOS Terminal drag-drop: /Users/me/My\ File.csv
  p = p.replace(/\\(.)/g, "$1");

  return p.trim();
}

export function lookupBarcode(catalog, scanned) {
  const key = normalizeBarcode(scanned);
  if (!key) return null;
  return catalog.byBarcode.get(key) || null;
}
