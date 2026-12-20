import fs from "fs";
import path from "path";
import type { ThemeManifest } from "~shared/themes/sdk";
import { THEME_MANIFEST_NAME } from "./loader";
import { isThemeManifest } from "./validate-manifest";

export type DuplicateResult = { duplicated: true; manifest: ThemeManifest; dir: string } | { duplicated: false; reason: string };
export type CreateResult = { created: true; manifest: ThemeManifest; dir: string } | { created: false; reason: string };

import starterCss from "./starter.css?raw";

export function createTheme(themesDir: string): CreateResult {
  fs.mkdirSync(themesDir, { recursive: true });
  let id = "my-theme";
  let counter = 2;
  while (fs.existsSync(path.join(themesDir, id))) {
    id = `my-theme-${counter}`;
    counter += 1;
  }

  const dir = path.join(themesDir, id);
  const manifest: ThemeManifest = {
    id,
    name: "My theme",
    version: "0.1.0",
    author: "you",
    description: "One sentence about what it looks like.",
    apiVersion: 1,
    styles: ["theme.css"],
  };

  try {
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, THEME_MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    fs.writeFileSync(path.join(dir, "theme.css"), starterCss, "utf8");
  } catch (error) {
    return { created: false, reason: `the theme could not be created: ${String(error)}` };
  }
  return { created: true, manifest, dir };
}

function freeId(themesDir: string, baseId: string): string {
  const stem = baseId.replace(/-copy(-\d+)?$/, "");
  let candidate = `${stem}-copy`;
  let counter = 2;
  while (fs.existsSync(path.join(themesDir, candidate))) {
    candidate = `${stem}-copy-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function duplicateTheme(sourceDir: string, themesDir: string, resolved?: ThemeManifest): DuplicateResult {
  let manifest: unknown;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(sourceDir, THEME_MANIFEST_NAME), "utf8"));
  } catch (error) {
    return { duplicated: false, reason: `${THEME_MANIFEST_NAME} could not be read: ${String(error)}` };
  }

  if (!isThemeManifest(manifest)) return { duplicated: false, reason: `${THEME_MANIFEST_NAME} is invalid` };
  fs.mkdirSync(themesDir, { recursive: true });
  const id = freeId(themesDir, manifest.id);
  const target = path.join(themesDir, id);

  try {
    fs.cpSync(sourceDir, target, { recursive: true });
  } catch (error) {
    return { duplicated: false, reason: `the theme could not be copied: ${String(error)}` };
  }

  const copied: ThemeManifest = { ...(resolved ?? manifest), id, name: `${manifest.name} copy` };
  fs.writeFileSync(path.join(target, THEME_MANIFEST_NAME), `${JSON.stringify(copied, null, 2)}\n`, "utf8");
  return { duplicated: true, manifest: copied, dir: target };
}
