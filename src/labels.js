/** Fogarty Services Inc — drive volume prefix */
export const DEFAULT_LABEL_PREFIX = "FSI_D_";

/**
 * Volume labels: strip characters that break FAT/NTFS labels.
 */
export function sanitizeVolumeLabel(name) {
  return String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32);
}

/**
 * Pull trailing number from a Flex stencil ("USB Drive - 040" → "040").
 */
export function extractDriveNumber(stencil) {
  const m = String(stencil || "").trim().match(/(\d+)\s*$/);
  return m ? m[1] : null;
}

/**
 * Build volume label: FSI_D_040 from stencil "USB Drive - 040".
 * Fits FAT32 (11 chars) and NTFS.
 *
 * @param {string} stencil
 * @param {{ prefix?: string, pad?: number }} [opts]
 */
export function buildVolumeLabel(
  stencil,
  { prefix = DEFAULT_LABEL_PREFIX, pad = 3 } = {}
) {
  const raw = extractDriveNumber(stencil);
  if (!raw) {
    return sanitizeVolumeLabel(stencil);
  }
  const num = raw.padStart(Math.max(pad, raw.length), "0");
  return sanitizeVolumeLabel(`${prefix}${num}`);
}
