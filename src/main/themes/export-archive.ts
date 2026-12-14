import fs from "fs";
import path from "path";
import { zipSync } from "fflate";
import { ALLOWED_THEME_EXTENSIONS } from "./allowed-extensions";

function collectFiles(root: string, prefix: string, into: Map<string, Uint8Array>): void {
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const absolute = path.join(root, entry.name);
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      collectFiles(absolute, relative, into);
      continue;
    }
    if (!entry.isFile()) continue;
    if (!ALLOWED_THEME_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    into.set(relative, new Uint8Array(fs.readFileSync(absolute)));
  }
}

export function exportTheme(themeDir: string, destination: string): { exported: true } | { exported: false; reason: string } {
  const id = path.basename(themeDir);
  const files = new Map<string, Uint8Array>();
  try {
    collectFiles(themeDir, id, files);
  } catch (error) {
    return { exported: false, reason: `the theme could not be read: ${String(error)}` };
  }
  if (files.size === 0) return { exported: false, reason: "the theme folder is empty" };

  try {
    fs.writeFileSync(destination, Buffer.from(zipSync(Object.fromEntries(files))));
  } catch (error) {
    return { exported: false, reason: `the archive could not be written: ${String(error)}` };
  }
  return { exported: true };
}
