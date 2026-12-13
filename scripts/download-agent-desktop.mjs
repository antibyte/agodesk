import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const ARCHIVE_NAME = "agent-desktop-v1.3.1-x86_64-pc-windows-msvc.tar.gz";
const RELEASE_URL = `https://github.com/vercel-labs/agent-desktop/releases/download/v1.3.1/${ARCHIVE_NAME}`;
const DEST_EXE_NAME = "agent-desktop-x86_64-pc-windows-msvc.exe";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const binDir = join(root, "src-tauri", "bin");
const pinPath = join(binDir, "agent-desktop.sha256");
const destExe = join(binDir, DEST_EXE_NAME);
const exeSumPath = join(binDir, "agent-desktop.exe.sha256");

function fail(message) {
  const error = new Error(message);
  error.exitCode = 1;
  throw error;
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const input = createReadStream(filePath);
    input.on("error", reject);
    input.on("data", (chunk) => hash.update(chunk));
    input.on("end", () => resolve(hash.digest("hex")));
  });
}

function nonemptyLines(filePath) {
  return readFileSync(filePath, "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function readPinnedArchiveHash() {
  if (!existsSync(pinPath)) {
    fail(`Missing pin file: ${pinPath}`);
  }
  const lines = nonemptyLines(pinPath);
  if (lines.length !== 1) {
    fail(`Expected exactly one pin line in ${pinPath}`);
  }
  const match = /^([a-f0-9]{64})  (\S+)$/i.exec(lines[0]);
  if (!match) {
    fail(`Pin line must be "<sha256>  <filename>" with two spaces: ${pinPath}`);
  }
  if (match[2] !== ARCHIVE_NAME) {
    fail(`Pin filename ${match[2]} does not match ${ARCHIVE_NAME}`);
  }
  return match[1].toLowerCase();
}

function readInstalledExeHash() {
  if (!existsSync(exeSumPath)) return null;
  const lines = nonemptyLines(exeSumPath);
  if (lines.length !== 1) return null;
  const match = /^exe ([a-f0-9]{64})$/i.exec(lines[0]);
  return match ? match[1].toLowerCase() : null;
}

async function isCurrent() {
  if (!existsSync(destExe)) return false;
  const expected = readInstalledExeHash();
  if (!expected) return false;
  return (await sha256File(destExe)) === expected;
}

function assertTarAvailable() {
  const probe = spawnSync("tar", ["--version"], { encoding: "utf8", windowsHide: true });
  if (probe.error || probe.status !== 0) {
    fail("tar is required to extract agent-desktop (Windows 10+ includes tar.exe)");
  }
}

function listArchive(archivePath) {
  const result = spawnSync("tar", ["-tzf", archivePath], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.error) {
    fail(`Failed to run tar: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`tar -tzf failed (${result.status}): ${(result.stderr || "").trim()}`);
  }
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function isAgentDesktopExeEntry(entry) {
  const normalized = entry.replace(/\\/g, "/");
  if (normalized.endsWith("/")) return false;
  return basename(normalized) === "agent-desktop.exe";
}

function entryToPath(extractDir, entry) {
  const normalized = entry
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .replace(/^\/+/, "");
  return join(extractDir, ...normalized.split("/").filter(Boolean));
}

function findExtractedExes(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findExtractedExes(full));
    } else if (entry.isFile() && entry.name === "agent-desktop.exe") {
      found.push(full);
    }
  }
  return found;
}

function extractArchive(archivePath, destDir) {
  const result = spawnSync("tar", ["-xzf", archivePath, "-C", destDir], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.error) {
    fail(`Failed to run tar: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`tar -xzf failed (${result.status}): ${(result.stderr || "").trim()}`);
  }
}

async function download(url, destination) {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(5 * 60 * 1000),
    headers: { "user-agent": "agodesk-download-agent-desktop" },
  });
  if (!response.ok || !response.body) {
    fail(`Download failed (${response.status} ${response.statusText}): ${url}`);
  }
  await pipeline(response.body, createWriteStream(destination));
}

async function main() {
  if (process.platform !== "win32") {
    console.log("agent-desktop sidecar is Windows-only; skip download");
    return;
  }
  if (await isCurrent()) {
    console.log(`agent-desktop sidecar up to date: ${destExe}`);
    return;
  }

  const expectedHash = readPinnedArchiveHash();
  assertTarAvailable();

  const work = mkdtempSync(join(tmpdir(), "agent-desktop-"));
  const archivePath = join(work, ARCHIVE_NAME);
  const extractDir = join(work, "extract");
  try {
    mkdirSync(extractDir);
    console.log(`Downloading ${RELEASE_URL}`);
    await download(RELEASE_URL, archivePath);

    const actualHash = await sha256File(archivePath);
    if (actualHash !== expectedHash) {
      rmSync(archivePath, { force: true });
      fail(`SHA-256 mismatch for ${ARCHIVE_NAME}: expected ${expectedHash}, got ${actualHash}`);
    }
    console.log(`SHA-256 matched ${expectedHash}`);

    const exeEntries = listArchive(archivePath).filter(isAgentDesktopExeEntry);
    if (exeEntries.length !== 1) {
      const listed = exeEntries.length ? `: ${exeEntries.join(", ")}` : "";
      fail(
        `Expected exactly one archive entry ending in agent-desktop.exe, found ${exeEntries.length}${listed}`,
      );
    }

    extractArchive(archivePath, extractDir);
    let source = entryToPath(extractDir, exeEntries[0]);
    if (!existsSync(source) || !statSync(source).isFile()) {
      const found = findExtractedExes(extractDir);
      if (found.length !== 1) {
        fail(
          `Extracted archive did not contain exactly one agent-desktop.exe (found ${found.length})`,
        );
      }
      source = found[0];
    }

    mkdirSync(binDir, { recursive: true });
    copyFileSync(source, destExe);
    const exeHash = await sha256File(destExe);
    writeFileSync(exeSumPath, `exe ${exeHash}\n`, "utf8");
    console.log(`Installed ${destExe}`);
    console.log(`Wrote ${exeSumPath}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
