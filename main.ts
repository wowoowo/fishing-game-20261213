// Entry dossier for the fishing game.
//
// Running `node main.ts` walks the static game files and the screenshot
// folder, then prints a compact summary: every file with its size, the
// screenshot names, and the total byte count. It exists so a reviewer can
// see exactly what ships in this entry without opening the game first.

import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

interface EntryFile {
  path: string;
  bytes: number;
}

function collectFiles(dir: string): EntryFile[] {
  const found: EntryFile[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) {
      found.push(...collectFiles(full));
    } else {
      found.push({ path: relative(rootDir, full), bytes: info.size });
    }
  }
  return found;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function printSection(title: string, files: EntryFile[]): number {
  console.log(`\n${title}`);
  let subtotal = 0;
  for (const file of files) {
    console.log(`  ${file.path.padEnd(28)} ${formatBytes(file.bytes).padStart(10)}`);
    subtotal += file.bytes;
  }
  console.log(`  ${"subtotal".padEnd(28)} ${formatBytes(subtotal).padStart(10)}`);
  return subtotal;
}

const gameFiles = collectFiles(join(rootDir, "game"));
const screenshots = collectFiles(join(rootDir, "screenshots"));

console.log("Fishing game entry dossier");
console.log(`game files: ${gameFiles.length}, screenshots: ${screenshots.length}`);

const gameBytes = printSection("Static game (game/)", gameFiles);
const shotBytes = printSection("Screenshots (screenshots/)", screenshots);

console.log("\nScreenshot names:");
for (const shot of screenshots) {
  console.log(`  - ${shot.path.split("/").pop()}`);
}

const total = gameBytes + shotBytes;
console.log(`\nTotal entry payload: ${total} bytes (${formatBytes(total)})`);

const largest = [...gameFiles, ...screenshots].sort((a, b) => b.bytes - a.bytes)[0];
if (largest) {
  const share = ((largest.bytes / total) * 100).toFixed(1);
  console.log(`Largest file: ${largest.path} (${formatBytes(largest.bytes)}, ${share}% of payload)`);
}
