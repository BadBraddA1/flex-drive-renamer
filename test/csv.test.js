import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseCsv,
  loadFlexCsv,
  lookupBarcode,
  sanitizeVolumeLabel,
  buildVolumeLabel,
  normalizeBarcode,
  normalizeDroppedPath,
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

describe("normalizeBarcode", () => {
  it("strips Flex scanner leading *", () => {
    assert.equal(normalizeBarcode("*1017048"), "1017048");
    assert.equal(normalizeBarcode("**1017048*"), "1017048");
    assert.equal(normalizeBarcode("  *1017048  "), "1017048");
  });
});

describe("normalizeDroppedPath", () => {
  it("unwraps quotes and macOS escaped spaces", () => {
    assert.equal(
      normalizeDroppedPath("'/Users/me/My File.csv'"),
      "/Users/me/My File.csv"
    );
    assert.equal(
      normalizeDroppedPath("/Users/me/My\\ File.csv"),
      "/Users/me/My File.csv"
    );
  });
});

describe("buildVolumeLabel", () => {
  it("builds FSI_D_040 from Flex stencil", () => {
    assert.equal(buildVolumeLabel("USB Drive - 040"), "FSI_D_040");
    assert.equal(buildVolumeLabel("USB Drive - 022"), "FSI_D_022");
    assert.equal(buildVolumeLabel("USB Drive - 7"), "FSI_D_007");
  });
});

describe("loadFlexCsv", () => {
  it("maps barcode to FSI_D_ label and accepts * scans", () => {
    const catalog = loadFlexCsv(sample);
    assert.equal(catalog.count, 5);
    assert.deepEqual(lookupBarcode(catalog, "*1017048"), {
      barcode: "1017048",
      name: "USB Drive - 040",
      label: "FSI_D_040",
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
  it("keeps FSI_D_040 on FAT32 (9 chars)", () => {
    assert.equal(fitLabelForFs("FSI_D_040", "FAT32"), "FSI_D_040");
  });
});
