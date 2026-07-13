import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const execFileAsync = promisify(execFile);

/**
 * @typedef {{ id: string, label: string, path: string, removable: boolean, platform: string }} DriveInfo
 */

export function platformName() {
  if (process.platform === "win32") return "windows";
  if (process.platform === "darwin") return "macos";
  return process.platform;
}

/** List candidate USB / removable volumes. */
export async function listRemovableDrives() {
  if (process.platform === "win32") return listWindowsRemovable();
  if (process.platform === "darwin") return listMacVolumes();
  return listLinuxMounts();
}

async function listWindowsRemovable() {
  const script = `
$ErrorActionPreference = 'Stop'
Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DriveType -eq 2 } | ForEach-Object {
  $letter = $_.DeviceID.TrimEnd(':')
  $vol = Get-Volume -DriveLetter $letter -ErrorAction SilentlyContinue
  $label = if ($vol -and $vol.FileSystemLabel) { $vol.FileSystemLabel } else { '(no label)' }
  $removable = [int]($_.DriveType -eq 2)
  Write-Output ("$letter|$label|$($_.DeviceID)\\|$removable")
}
`.trim();

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-Command", script],
      { windowsHide: true, maxBuffer: 2 * 1024 * 1024 }
    );
    return stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [letter, label, drivePath, rem] = line.split("|");
        return {
          id: letter,
          label: label || "(no label)",
          path: drivePath || `${letter}:\\`,
          removable: rem === "1",
          platform: "windows",
        };
      });
  } catch (err) {
    throw new Error(`Could not list Windows drives: ${err.message}`);
  }
}

async function listMacVolumes() {
  const root = "/Volumes";
  let names = [];
  try {
    names = fs.readdirSync(root);
  } catch {
    return [];
  }

  const skip = new Set(["Macintosh HD", "Macintosh HD - Data"]);
  /** @type {DriveInfo[]} */
  const drives = [];

  for (const name of names) {
    if (name.startsWith(".")) continue;
    if (skip.has(name)) continue;
    const mount = path.join(root, name);
    let removable = true;
    try {
      // Best-effort: diskutil info
      const { stdout } = await execFileAsync("diskutil", ["info", mount]);
      if (/Protocol:\s+Disk Image/i.test(stdout)) continue;
      if (/Internal:\s+Yes/i.test(stdout) && /Solid State|Fixed/i.test(stdout)) {
        // keep internal externals? skip true internal system
        if (/Mount Point:\s+\/$/m.test(stdout)) continue;
      }
      removable = /Removable Media:\s+Removable|Protocol:\s+USB/i.test(stdout);
    } catch {
      // still list
    }
    drives.push({
      id: name,
      label: name,
      path: mount,
      removable,
      platform: "macos",
    });
  }

  return drives.filter((d) => d.removable || drives.length <= 3);
}

async function listLinuxMounts() {
  const media = ["/media/" + os.userInfo().username, "/run/media/" + os.userInfo().username];
  /** @type {DriveInfo[]} */
  const drives = [];
  for (const base of media) {
    if (!fs.existsSync(base)) continue;
    for (const name of fs.readdirSync(base)) {
      drives.push({
        id: name,
        label: name,
        path: path.join(base, name),
        removable: true,
        platform: "linux",
      });
    }
  }
  return drives;
}

/**
 * Snapshot key set for "which drive just appeared?"
 * @param {DriveInfo[]} drives
 */
export function driveKeySet(drives) {
  return new Set(drives.map((d) => d.path.toLowerCase()));
}

export function findNewDrives(before, after) {
  const prev = driveKeySet(before);
  return after.filter((d) => !prev.has(d.path.toLowerCase()));
}

/**
 * Rename a volume label.
 * @param {DriveInfo} drive
 * @param {string} newLabel
 * @param {{ labelMode?: 'full'|'short'|'number' }} [opts]
 */
export async function renameDrive(drive, newLabel, opts = {}) {
  let label = String(newLabel).trim();
  if (!label) throw new Error("Empty volume label");

  if (process.platform === "win32") {
    const letter = drive.id.replace(/:$/, "");
    const fsName = await windowsFileSystem(letter);
    label = fitLabelForFs(label, fsName, opts.labelMode || "auto");
    const ps = `Set-Volume -DriveLetter '${letter.replace(/'/g, "''")}' -NewFileSystemLabel '${label.replace(/'/g, "''")}'`;
    try {
      await execFileAsync("powershell.exe", ["-NoProfile", "-Command", ps], {
        windowsHide: true,
      });
    } catch (err) {
      throw new Error(
        `Windows rename failed for ${letter}: (${fsName || "fs?"}). ${err.stderr || err.message}`
      );
    }
    return { ...drive, label, fileSystem: fsName };
  }

  if (process.platform === "darwin") {
    label = fitLabelForFs(label, "APFS", opts.labelMode || "auto");
    try {
      await execFileAsync("diskutil", ["rename", drive.path, label]);
    } catch (err) {
      throw new Error(
        `macOS rename failed for ${drive.path}: ${err.stderr || err.message}`
      );
    }
    return {
      ...drive,
      label,
      path: path.join("/Volumes", label),
      id: label,
    };
  }

  throw new Error(
    `Rename not implemented on ${process.platform} yet. Use Windows or macOS.`
  );
}

async function windowsFileSystem(letter) {
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `(Get-Volume -DriveLetter '${letter}').FileSystemType`,
      ],
      { windowsHide: true }
    );
    return stdout.trim();
  } catch {
    return "";
  }
}

/**
 * FAT/exFAT volume labels are short (often 11 chars). NTFS allows 32.
 * "USB Drive - 040" is 16 chars — too long for FAT.
 */
export function fitLabelForFs(name, fsName, mode = "auto") {
  const clean = String(name).trim();
  const fs = String(fsName || "").toUpperCase();
  const max =
    fs.includes("NTFS") || fs.includes("APFS") || fs.includes("HFS")
      ? 32
      : fs.includes("EXFAT")
        ? 15
        : fs.includes("FAT")
          ? 11
          : 32;

  if (mode === "number") {
    const m = clean.match(/(\d+)\s*$/);
    return (m ? m[1] : clean).slice(0, max);
  }
  if (mode === "short") {
    const m = clean.match(/^(.*?)[\s-]+(\d+)\s*$/);
    if (m) {
      const prefix = m[1].replace(/\s+/g, "").slice(0, Math.max(0, max - m[2].length - 1));
      return `${prefix}-${m[2]}`.slice(0, max);
    }
    return clean.replace(/\s+/g, "-").slice(0, max);
  }

  // auto
  if (clean.length <= max) return clean;
  const m = clean.match(/^(.*?)[\s-]+(\d+)\s*$/);
  if (m) {
    // Prefer USB-040 style to fit FAT11
    const num = m[2];
    const prefix = m[1]
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .toUpperCase(); // "USB Drive" → "UD"
    const short = `${prefix}-${num}`;
    if (short.length <= max) return short;
    return num.slice(0, max);
  }
  return clean.slice(0, max);
}
