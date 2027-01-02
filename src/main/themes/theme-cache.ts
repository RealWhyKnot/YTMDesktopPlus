import fs from "node:fs";
import path from "node:path";
import type { ThemeCss, ThemeDescriptor, ThemeTokens } from "~shared/themes/sdk";
import type { SeasonChoice, Season } from "~shared/themes/seasons";
import { CONTRAST_PAIRS, contrast, resolveToken } from "~shared/themes/contrast";
import { isRecord } from "~shared/unknown";
import { SLEEVE_PREVIEW_TOKENS } from "./scope-css";
import type { ThemeScan } from "./loader";

const THEME_CACHE_VERSION = 2;
const BASE_LAYER_FILES = ["app.css", "ytm-tokens.css", "ytm.user.css", "addon-ui.css"] as const;
const PREVIEW_TOKENS = new Set([
  "--bg",
  "--bg-raised",
  "--bg-control",
  "--bg-control-hover",
  "--text",
  "--accent",
  "--ytmd-highlight",
  "--ytmd-glint",
  ...SLEEVE_PREVIEW_TOKENS,
]);

export function sleeveTokensFor(scan: ThemeScan, tokens: ThemeTokens): ThemeTokens | undefined {
  if (scan.origin !== "bundled" || !tokens["--ytmd-sleeve"]) return undefined;
  return Object.fromEntries(Object.entries(tokens).filter(([name]) => PREVIEW_TOKENS.has(name)));
}

export function swatchFromTokens(base: ThemeTokens, own: ThemeTokens): string[] {
  const pick = (token: string) => own[token] ?? base[token] ?? "transparent";
  return [pick("--bg"), pick("--bg-control"), pick("--accent")];
}

export function contrastWarningsFromTokens(
  scan: ThemeScan,
  baseAppTokens: ThemeTokens,
  baseYtmTokens: ThemeTokens,
  bundleWarnings: string[],
  ownTokens: ThemeTokens
): string[] {
  const warnings = [...(scan.warnings ?? []), ...bundleWarnings];
  if (!scan.manifest) return warnings;

  const tokens: ThemeTokens = { ...baseAppTokens, ...baseYtmTokens, ...ownTokens };
  for (const [foreground, background, minimum] of CONTRAST_PAIRS) {
    const front = resolveToken(tokens, foreground);
    const back = resolveToken(tokens, background);
    if (front === null || back === null) continue;
    const ratio = contrast(front, back);
    if (ratio === null || ratio >= minimum) continue;
    warnings.push(`low contrast: ${foreground} on ${background} = ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`);
  }
  return [...new Set(warnings)];
}

export function applyCachedDescriptor(descriptor: ThemeDescriptor, cached: ThemeCacheEntry, isWatching: boolean): void {
  descriptor.active = true;
  descriptor.watching = isWatching;
  descriptor.warnings = cached.warnings;
  descriptor.swatch = cached.swatch;
  descriptor.previewTokens = cached.previewTokens ?? undefined;
  if (cached.titleBarOverlay) {
    descriptor.manifest = { ...descriptor.manifest, titleBarOverlay: cached.titleBarOverlay };
  }
}

export type TrackedFileStat = {
  path: string;
  mtimeMs: number;
  size: number;
};

export type ThemeCacheOverlay = {
  color: string;
  symbolColor: string;
};

export type ThemeCacheEntry = {
  version: number;
  appVersion: string;
  activeId: string;
  bundledThemesDir: string;
  themeDir: string;
  seasonChoice: SeasonChoice | null;
  seasonCurrent: Season | null;
  files: TrackedFileStat[];
  css: ThemeCss;
  tokens: ThemeTokens;
  warnings: string[];
  swatch: string[];
  previewTokens: ThemeTokens | null;
  titleBarOverlay: ThemeCacheOverlay | null;
};

export type ThemeCacheKey = {
  appVersion: string;
  activeId: string;
  bundledThemesDir: string;
  baseLayerFolder: string;
  themeDir: string;
  seasonChoice: SeasonChoice | null;
  seasonCurrent: Season | null;
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (!isRecord(value)) return false;
  for (const entry of Object.values(value)) {
    if (typeof entry !== "string") return false;
  }
  return true;
}

function isTrackedFileStat(value: unknown): value is TrackedFileStat {
  return (
    isRecord(value) &&
    typeof value.path === "string" &&
    typeof value.mtimeMs === "number" &&
    Number.isFinite(value.mtimeMs) &&
    typeof value.size === "number" &&
    Number.isFinite(value.size)
  );
}

function isOverlay(value: unknown): value is ThemeCacheOverlay {
  return isRecord(value) && typeof value.color === "string" && typeof value.symbolColor === "string";
}

function isThemeCss(value: unknown): value is ThemeCss {
  return isRecord(value) && typeof value.app === "string" && typeof value.ytm === "string" && typeof value.addonWindow === "string";
}

function isPathInside(rootDir: string, candidatePath: string): boolean {
  const relative = path.relative(rootDir, candidatePath);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function isCacheEntry(value: unknown): value is ThemeCacheEntry {
  return (
    isRecord(value) &&
    value.version === THEME_CACHE_VERSION &&
    typeof value.appVersion === "string" &&
    typeof value.activeId === "string" &&
    typeof value.bundledThemesDir === "string" &&
    typeof value.themeDir === "string" &&
    (value.seasonChoice === null || typeof value.seasonChoice === "string") &&
    (value.seasonCurrent === null || typeof value.seasonCurrent === "string") &&
    Array.isArray(value.files) &&
    value.files.length > 0 &&
    value.files.every(isTrackedFileStat) &&
    isThemeCss(value.css) &&
    isStringRecord(value.tokens) &&
    isStringArray(value.warnings) &&
    isStringArray(value.swatch) &&
    (value.previewTokens === null || isStringRecord(value.previewTokens)) &&
    (value.titleBarOverlay === null || isOverlay(value.titleBarOverlay))
  );
}

export function statTrackedFiles(paths: Iterable<string>): TrackedFileStat[] | null {
  const unique = [...new Set([...paths].map((filePath) => path.resolve(filePath)))];
  const stats: TrackedFileStat[] = [];
  for (const filePath of unique) {
    try {
      const info = fs.statSync(filePath);
      if (!info.isFile()) return null;
      stats.push({ path: filePath, mtimeMs: info.mtimeMs, size: info.size });
    } catch {
      return null;
    }
  }
  return stats;
}

export function readThemeCache(cacheFile: string, expected: ThemeCacheKey): ThemeCacheEntry | null {
  if (!fs.existsSync(cacheFile)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
  } catch {
    return null;
  }
  if (!isCacheEntry(parsed)) return null;
  const expectedBundledDir = path.resolve(expected.bundledThemesDir);
  const expectedBaseDir = path.resolve(expectedBundledDir, expected.baseLayerFolder);
  const expectedThemeDir = path.resolve(expected.themeDir);
  if (
    parsed.appVersion !== expected.appVersion ||
    parsed.activeId !== expected.activeId ||
    parsed.bundledThemesDir !== expectedBundledDir ||
    parsed.themeDir !== expectedThemeDir ||
    parsed.seasonChoice !== expected.seasonChoice ||
    parsed.seasonCurrent !== expected.seasonCurrent
  ) {
    return null;
  }
  const trackedPaths = new Set<string>();
  for (const file of parsed.files) {
    const resolvedPath = path.resolve(file.path);
    if (resolvedPath !== file.path) return null;
    if (!isPathInside(expectedBaseDir, resolvedPath) && !isPathInside(expectedThemeDir, resolvedPath)) return null;
    trackedPaths.add(resolvedPath);
  }
  const requiredPaths = [path.resolve(expectedThemeDir, "theme.json"), ...BASE_LAYER_FILES.map((name) => path.resolve(expectedBaseDir, name))];
  for (const requiredPath of requiredPaths) {
    if (fs.existsSync(requiredPath) && !trackedPaths.has(requiredPath)) return null;
  }
  for (const file of parsed.files) {
    try {
      const info = fs.statSync(file.path);
      if (!info.isFile() || info.mtimeMs !== file.mtimeMs || info.size !== file.size) return null;
    } catch {
      return null;
    }
  }
  return parsed;
}

export function writeThemeCache(cacheFile: string, entry: Omit<ThemeCacheEntry, "version">): void {
  const payload: ThemeCacheEntry = { version: THEME_CACHE_VERSION, ...entry };
  const dir = path.dirname(cacheFile);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const staging = `${cacheFile}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(staging, JSON.stringify(payload), "utf8");
    fs.renameSync(staging, cacheFile);
  } catch {
    try {
      if (fs.existsSync(staging)) fs.unlinkSync(staging);
    } catch {
      return;
    }
  }
}

export function buildThemeTrackedPaths(bundledThemesDir: string, baseLayerFolder: string, themeDir: string, stylePaths: readonly string[]): string[] {
  const baseDir = path.join(bundledThemesDir, baseLayerFolder);
  return [
    path.join(baseDir, "app.css"),
    path.join(baseDir, "ytm-tokens.css"),
    path.join(baseDir, "ytm.user.css"),
    path.join(baseDir, "addon-ui.css"),
    path.join(themeDir, "theme.json"),
    ...stylePaths,
  ];
}

export function defaultPageTokensFromBase(appTokens: ThemeTokens, ytmTokens: ThemeTokens): string {
  const tokens = { ...appTokens, ...ytmTokens };
  const declarations: string[] = [];
  for (const name of Object.keys(ytmTokens)) {
    if (!name.startsWith("--ytmd-")) continue;
    const value = resolveToken(tokens, name);
    if (value !== null) declarations.push(`${name}: ${value};`);
  }
  return `:root { ${declarations.join(" ")} }`;
}

export function tryLoadActiveThemeCache(options: {
  cacheFile: string | undefined;
  bundledThemesDir: string;
  baseLayerFolder: string;
  themeDir: string;
  appVersion: string;
  activeId: string | null;
  descriptor: ThemeDescriptor | undefined;
  isWatching: boolean;
}): ThemeCacheEntry | null {
  if (!options.cacheFile || options.activeId === null || options.descriptor?.state !== "ok") return null;
  const cached = readThemeCache(options.cacheFile, {
    appVersion: options.appVersion,
    activeId: options.activeId,
    bundledThemesDir: options.bundledThemesDir,
    baseLayerFolder: options.baseLayerFolder,
    themeDir: options.themeDir,
    seasonChoice: options.descriptor.seasonal?.choice ?? null,
    seasonCurrent: options.descriptor.seasonal?.current ?? null,
  });
  if (!cached) return null;
  applyCachedDescriptor(options.descriptor, cached, options.isWatching);
  return cached;
}

export function isSafeThemeFolderId(id: string): boolean {
  return id.length > 0 && !id.startsWith("_") && !id.startsWith(".") && !id.includes("/") && !id.includes("\\") && !id.includes("..");
}

export function previewDataUrlFor(scan: ThemeScan, inlineAssetFn: (filePath: string) => string | null): string | undefined {
  if (!scan.manifest?.preview) return undefined;
  try {
    return inlineAssetFn(path.resolve(scan.dir, scan.manifest.preview)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function persistActiveThemeCache(options: {
  cacheFile: string;
  bundledThemesDir: string;
  baseLayerFolder: string;
  appVersion: string;
  themeDir: string;
  descriptor: ThemeDescriptor;
  stylePaths: readonly string[];
  css: ThemeCss;
  tokens: ThemeTokens;
}): void {
  const files = statTrackedFiles(buildThemeTrackedPaths(options.bundledThemesDir, options.baseLayerFolder, options.themeDir, options.stylePaths));
  if (files === null) return;
  writeThemeCache(options.cacheFile, {
    appVersion: options.appVersion,
    activeId: options.descriptor.manifest.id,
    bundledThemesDir: path.resolve(options.bundledThemesDir),
    themeDir: path.resolve(options.themeDir),
    seasonChoice: options.descriptor.seasonal?.choice ?? null,
    seasonCurrent: options.descriptor.seasonal?.current ?? null,
    files,
    css: options.css,
    tokens: options.tokens,
    warnings: options.descriptor.warnings,
    swatch: options.descriptor.swatch,
    previewTokens: options.descriptor.previewTokens ?? null,
    titleBarOverlay: options.descriptor.manifest.titleBarOverlay ?? null,
  });
}
