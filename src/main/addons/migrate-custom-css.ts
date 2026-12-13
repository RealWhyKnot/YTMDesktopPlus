import { randomBytes } from "node:crypto";
import fs from "fs";
import path from "path";

export const CUSTOM_CSS_ADDON_ID = "my-custom-css";

export type CustomCssMigrationResult = { migrated: false } | { migrated: true; addonId: string; enabled: boolean; addonDir: string };

export function migrateCustomCssSetting(appearance: Record<string, unknown>, addonsDir: string): CustomCssMigrationResult {
  const cssPath = appearance.customCSSPath;
  if (typeof cssPath !== "string" || cssPath.length === 0) return { migrated: false };
  if (!fs.existsSync(cssPath)) return { migrated: false };

  const addonDir = path.join(addonsDir, CUSTOM_CSS_ADDON_ID);
  if (fs.existsSync(addonDir)) return { migrated: false };

  fs.mkdirSync(addonsDir, { recursive: true });
  const stagingDir = path.join(addonsDir, `.${CUSTOM_CSS_ADDON_ID}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`);
  try {
    fs.mkdirSync(stagingDir, { recursive: true });
    fs.copyFileSync(cssPath, path.join(stagingDir, "styles.css"));
    const manifest = {
      id: CUSTOM_CSS_ADDON_ID,
      name: "My Custom CSS",
      version: "1.0.0",
      author: "you",
      description: "Styles migrated from the old Custom CSS setting",
      styles: ["styles.css"],
    };
    fs.writeFileSync(path.join(stagingDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    fs.renameSync(stagingDir, addonDir);
  } catch (error) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    throw error;
  }

  return { migrated: true, addonId: CUSTOM_CSS_ADDON_ID, enabled: appearance.customCSSEnabled === true, addonDir };
}
