import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseCsv,
  loadFlexCsv,
  lookupBarcode,
  sanitizeVolumeLabel,
} from "../src/csv.js";
import { fitLabelForFs } from "../src/drives.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sample = path.join(__dirname, "fixtures/sample-flex.csv");

describe("parseCsv", () => {
  it("parses simple rows", () => {
    const rows = parseCsv("a,b\n1,2\n");
    assert.deepEqual(rows, [
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("handles quoted commas", () => {
    const rows = parseCsv('name,note\n"USB Drive - 022","St Louis, MO"\n');
    assert.equal(rows[1][0], "USB Drive - 022");
    assert.equal(rows[1][1], "St Louis, MO");
  });
});

describe("loadFlexCsv", () => {
  it("maps barcode to stencil from sample Flex export", () => {
    const catalog = loadFlexCsv(sample);
    assert.equal(catalog.count, 5);
    assert.equal(catalog.barcodeColumn, "Barcode");
    assert.equal(catalog.nameColumn, "Stencil");
    assert.deepEqual(lookupBarcode(catalog, "1017048"), {
      barcode: "1017048",
      name: "USB Drive - 040",
    });
    assert.equal(lookupBarcode(catalog, "999"), null);
  });
});

describe("sanitizeVolumeLabel", () => {
  it("strips illegal path characters and trims", () => {
    assert.equal(sanitizeVolumeLabel("  USB Drive - 022<>  "), "USB Drive - 022");
  });
});

describe("fitLabelForFs", () => {
  it("keeps full name on NTFS", () => {
    assert.equal(fitLabelForFs("USB Drive - 040", "NTFS"), "USB Drive - 040");
  });

  it("shortens for FAT32", () => {
    assert.equal(fitLabelForFs("USB Drive - 040", "FAT32"), "UD-040");
  });
});
