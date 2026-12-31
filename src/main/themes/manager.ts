import fs from "fs";
import path from "path";
import type { ActiveTheme, ThemeCss, ThemeDescriptor, ThemeManifest, ThemeTokens } from "~shared/themes/sdk";
import { CONTRAST_PAIRS, contrast, resolveToken } from "~shared/themes/contrast";
import { isSeasonChoice, seasonOn, untilMidnight, type SeasonChoice } from "~shared/themes/seasons";
import { bundleThemeCss, bundleThemeFile, hasBundleDirectives, inlineAsset, type BundledCss } from "./css-bundle";
import { scopeThemeCss, SLEEVE_PREVIEW_TOKENS } from "./scope-css";
import { BASE_LAYER_FOLDER, scanThemeFolder, scanThemes, type ThemeScan } from "./loader";
import { themeApiSupported, themeSatisfiesApp } from "./validate-manifest";
import { createTheme, duplicateTheme } from "./scaffold";
import { DEFAULT_TITLE_BAR_OVERLAY, type TitleBarOverlay } from "../windows/title-bar-overlay";

const ROOT_BLOCK = /:root\s*\{([^}]*)\}/g;
const TOKEN_DECLARATION = /--([a-zA-Z0-9-]+)\s*:\s*((?:[^;"']|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')+)/g;
const WATCH_DEBOUNCE_MS = 120;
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
type CachedBundle = { mtimeMs: number; size: number; raw: string; bundled: BundledCss };

function sleeveTokens(scan: ThemeScan, tokens: ThemeTokens): ThemeTokens | undefined {
  if (scan.origin !== "bundled" || !tokens["--ytmd-sleeve"]) return undefined;
  return Object.fromEntries(Object.entries(tokens).filter(([name]) => PREVIEW_TOKENS.has(name)));
}

type StyleField = "styles" | "appStyles" | "ytmStyles";

export type ThemeManagerServices = {
  bundledThemesDir: string;
  userThemesDir: string;
  appVersion: string;
  getActiveId(): string | null;
  getSeason?(): SeasonChoice | undefined;
  setActiveId(id: string | null, season?: SeasonChoice): void;
  onChanged(css: ThemeCss, active: ActiveTheme): void;
  onCatalogChanged?(): void;
  log: { info(...args: unknown[]): void; warn(...args: unknown[]): void };
  watchBundled?: boolean;
};

type LoadedTheme = {
  scan: ThemeScan;
  descriptor: ThemeDescriptor;
  isDescribed: boolean;
  isPreviewLoaded: boolean;
};

type BaseLayerCache = {
  appCss: string;
  ytmTokensCss: string;
  ytmUserCss: string | null;
  addonUiCss: string | null;
  appTokens: ThemeTokens;
  ytmTokens: ThemeTokens;
};

export function parseTokens(css: string): ThemeTokens {
  const tokens: ThemeTokens = {};
  for (const block of css.matchAll(ROOT_BLOCK)) {
    const body = block[1];
    if (body === undefined) continue;
    for (const declaration of body.matchAll(TOKEN_DECLARATION)) {
      const name = declaration[1];
      const value = declaration[2];
      if (name === undefined || value === undefined) continue;
      tokens["--" + name] = value.trim();
    }
  }
  return tokens;
}

function defaultPageTokens(base: BaseLayerCache): string {
  const tokens = { ...base.appTokens, ...base.ytmTokens };
  const declarations: string[] = [];
  for (const name of Object.keys(base.ytmTokens)) {
    if (!name.startsWith("--ytmd-")) continue;
    const value = resolveToken(tokens, name);
    if (value !== null) declarations.push(`${name}: ${value};`);
  }
  return `:root { ${declarations.join(" ")} }`;
}

export class ThemeManager {
  private themes: LoadedTheme[] = [];
  private isCatalogScanned = false;
  private baseLayerCache: BaseLayerCache | null = null;
  private css: ThemeCss = { app: "", ytm: "", addonWindow: "" };
  private tokens: ThemeTokens = {};
  private watchers: fs.FSWatcher[] = [];
  private rebuildTimer: NodeJS.Timeout | null = null;
  private calendarTimer?: NodeJS.Timeout;
  private listeners = new Set<(theme: ActiveTheme) => void>();
  private bundledFileCache = new Map<string, CachedBundle>();

  private services: ThemeManagerServices;
  constructor(services: ThemeManagerServices) {
    this.services = services;
  }

  public initStartup(): void {
    const baseLayer = this.loadBaseLayer();
    this.baseLayerCache = baseLayer;
    this.themes = [];
    this.isCatalogScanned = false;

    const activeId = this.services.getActiveId();
    if (activeId !== null && this.isSafeFolderId(activeId)) {
      const scan = this.scanSingleTheme(activeId);
      if (scan !== null) {
        this.themes.push({ scan, descriptor: this.baseDescriptor(scan), isDescribed: false, isPreviewLoaded: false });
      }
    }

    this.rebuild(baseLayer);
  }

  private isSafeFolderId(id: string): boolean {
    return id.length > 0 && !id.startsWith("_") && !id.startsWith(".") && !id.includes("/") && !id.includes("\\") && !id.includes("..");
  }

  private scanSingleTheme(id: string): ThemeScan | null {
    const bundledDir = path.join(this.services.bundledThemesDir, id);
    if (fs.existsSync(bundledDir)) {
      return scanThemeFolder(bundledDir, "bundled");
    }
    const userDir = path.join(this.services.userThemesDir, id);
    if (fs.existsSync(userDir)) {
      return scanThemeFolder(userDir, "user");
    }
    return null;
  }

  private ensureCatalog(): void {
    if (this.isCatalogScanned) return;
    this.refresh();
  }

  public refresh(): void {
    this.bundledFileCache.clear();
    const bundled = scanThemes(this.services.bundledThemesDir, "bundled");
    const user = scanThemes(this.services.userThemesDir, "user");
    const seen = new Set<string>();
    const baseLayer = this.loadBaseLayer();
    this.baseLayerCache = baseLayer;
    this.isCatalogScanned = true;

    this.themes = [];
    for (const scan of [...bundled, ...user]) {
      const id = scan.manifest?.id ?? scan.folderName;
      if (seen.has(id)) {
        this.themes.push({ scan, descriptor: this.baseDescriptor(scan, "id conflicts with an installed theme"), isDescribed: false, isPreviewLoaded: false });
        continue;
      }
      seen.add(id);
      this.themes.push({ scan, descriptor: this.baseDescriptor(scan), isDescribed: false, isPreviewLoaded: false });
    }

    this.rebuild(baseLayer);
  }

  private loadBaseLayer(): BaseLayerCache {
    const appCss = this.baseFile("app.css");
    const ytmTokensCss = this.baseFile("ytm-tokens.css");
    return {
      appCss,
      ytmTokensCss,
      ytmUserCss: null,
      addonUiCss: null,
      appTokens: parseTokens(appCss),
      ytmTokens: parseTokens(ytmTokensCss),
    };
  }

  private readCachedBundle(themeDir: string, relativePath: string, isInliningAssets: boolean, isCacheable: boolean): { raw: string; bundled: BundledCss } {
    const absolute = path.resolve(themeDir, relativePath);
    if (path.relative(themeDir, absolute).startsWith("..")) {
      return { raw: "", bundled: { css: "", warnings: [`stylesheet must stay inside the theme folder: ${relativePath}`] } };
    }
    const key = `${isInliningAssets ? "1" : "0"}:${absolute}`;
    try {
      if (isCacheable) {
        const stats = fs.statSync(absolute);
        const cached = this.bundledFileCache.get(key);
        if (cached?.mtimeMs === stats.mtimeMs && cached.size === stats.size) return { raw: cached.raw, bundled: cached.bundled };
        const raw = fs.readFileSync(absolute, "utf8");
        const bundled = bundleThemeCss(raw, themeDir, { inlineAssets: isInliningAssets });
        this.bundledFileCache.set(key, { mtimeMs: stats.mtimeMs, size: stats.size, raw, bundled });
        return { raw, bundled };
      }
      const raw = fs.readFileSync(absolute, "utf8");
      const bundled = bundleThemeCss(raw, themeDir, { inlineAssets: isInliningAssets });
      return { raw, bundled };
    } catch {
      this.bundledFileCache.delete(key);
      return { raw: "", bundled: { css: "", warnings: [`stylesheet is missing: ${relativePath}`] } };
    }
  }

  private bundleThemeFields(scan: ThemeScan, fields: readonly StyleField[]): { tokens: ThemeTokens; warnings: string[] } {
    const tokens: ThemeTokens = {};
    const warnings: string[] = [];
    if (!scan.manifest) return { tokens, warnings };
    const isCacheable = scan.origin === "bundled" && this.services.watchBundled !== true;
    for (const field of fields) {
      for (const relative of scan.manifest[field] ?? []) {
        const entry = this.readCachedBundle(scan.dir, relative, false, isCacheable);
        warnings.push(...entry.bundled.warnings);
        Object.assign(tokens, parseTokens(entry.bundled.css));
      }
    }
    return { tokens, warnings };
  }

  private baseDescriptor(scan: ThemeScan, conflict?: string): ThemeDescriptor {
    const fallback: ThemeManifest = { id: scan.folderName, name: scan.folderName, version: "0.0.0", author: "", description: "" };
    const manifest = scan.manifest ?? fallback;
    const error = conflict ?? scan.error;
    let state: ThemeDescriptor["state"] = error ? "error" : "ok";
    let message = error;

    if (!error && scan.manifest) {
      if (!themeApiSupported(scan.manifest)) {
        state = "incompatible";
        message = "theme targets a newer theme API than this app serves";
      } else if (!themeSatisfiesApp(scan.manifest, this.services.appVersion)) {
        state = "incompatible";
        message = `theme needs app version ${String(scan.manifest.minAppVersion)} or newer`;
      }
    }

    return {
      manifest,
      origin: scan.origin,
      active: false,
      state,
      error: message,
      warnings: scan.warnings ?? [],
      previewDataUrl: undefined,
      swatch: [],
      previewTokens: undefined,
      watching: false,
    };
  }

  private ensureDescribed(theme: LoadedTheme, baseLayer: BaseLayerCache): void {
    if (theme.isDescribed) return;
    theme.isDescribed = true;
    const { scan, descriptor } = theme;
    const appAndShared = this.bundleThemeFields(scan, ["styles", "appStyles"]);
    if (descriptor.state === "ok") {
      const ytm = this.bundleThemeFields(scan, ["ytmStyles"]);
      descriptor.warnings = this.warningsFromTokens(scan, baseLayer, [...appAndShared.warnings, ...ytm.warnings], { ...appAndShared.tokens, ...ytm.tokens });
    }
    this.applyPalette(theme, baseLayer, appAndShared.tokens);
  }

  private applyPalette(theme: LoadedTheme, base: BaseLayerCache, tokens: ThemeTokens): void {
    const { descriptor, scan } = theme;
    descriptor.swatch = this.swatchFromTokens(base.appTokens, tokens);
    descriptor.previewTokens = sleeveTokens(scan, tokens);
    const color = tokens["--bg"];
    const symbolColor = tokens["--titlebar-symbol"];
    if (descriptor.seasonal && color && symbolColor) {
      descriptor.manifest = { ...descriptor.manifest, titleBarOverlay: { color, symbolColor } };
    }
  }

  private warningsFromTokens(scan: ThemeScan, baseLayer: BaseLayerCache, bundleWarnings: string[], ownTokens: ThemeTokens): string[] {
    const warnings = [...(scan.warnings ?? []), ...bundleWarnings];
    if (!scan.manifest) return warnings;

    const tokens: ThemeTokens = {
      ...baseLayer.appTokens,
      ...baseLayer.ytmTokens,
      ...ownTokens,
    };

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

  private swatchFromTokens(base: ThemeTokens, own: ThemeTokens): string[] {
    const pick = (token: string) => own[token] ?? base[token] ?? "transparent";
    return [pick("--bg"), pick("--bg-control"), pick("--accent")];
  }

  private previewFor(scan: ThemeScan): string | undefined {
    if (!scan.manifest?.preview) return undefined;
    try {
      return inlineAsset(path.resolve(scan.dir, scan.manifest.preview)) ?? undefined;
    } catch {
      return undefined;
    }
  }

  private baseFile(name: string): string {
    const baseDir = path.join(this.services.bundledThemesDir, BASE_LAYER_FOLDER);
    const absolute = path.resolve(baseDir, name);
    try {
      const raw = fs.readFileSync(absolute, "utf8");
      if (!hasBundleDirectives(raw)) return raw;
    } catch {
      return "";
    }
    return bundleThemeFile(baseDir, name).css;
  }

  private collect(theme: LoadedTheme | null, fields: StyleField[]): { css: string; rawCss: string; rawParts: string[]; warnings: string[] } {
    if (!theme?.scan.manifest) return { css: "", rawCss: "", rawParts: [], warnings: [] };
    const parts: string[] = [];
    const rawParts: string[] = [];
    const warnings: string[] = [];
    const isCacheable = theme.scan.origin === "bundled" && this.services.watchBundled !== true;
    for (const field of fields) {
      for (const relative of theme.scan.manifest[field] ?? []) {
        const entry = this.readCachedBundle(theme.scan.dir, relative, true, isCacheable);
        parts.push(entry.bundled.css);
        rawParts.push(entry.raw);
        warnings.push(...entry.bundled.warnings);
      }
    }
    return { css: parts.join("\n"), rawCss: rawParts.join("\n"), rawParts, warnings };
  }

  private scheduleCalendar(now: Date): void {
    clearTimeout(this.calendarTimer);
    this.calendarTimer = setTimeout(() => this.checkCalendar(), untilMidnight(now));
    this.calendarTimer.unref();
  }

  public checkCalendar(): void {
    const theme = this.themes.find(({ descriptor }) => descriptor.seasonal)?.descriptor;
    if (theme?.seasonal?.choice !== "auto") return;
    const now = new Date();
    if (theme.seasonal.current === seasonOn(now)) {
      this.scheduleCalendar(now);
    } else if (theme.active) {
      this.rebuild();
    } else {
      this.resolveSeasonalTheme();
      this.services.onCatalogChanged?.();
    }
  }

  private resolveSeasonalTheme(): void {
    clearTimeout(this.calendarTimer);
    const theme = this.themes.find(({ scan }) => scan.origin === "bundled" && scan.manifest?.id === "seasonal");
    if (!theme?.scan.manifest || theme.descriptor.state !== "ok") return;
    const saved = this.services.getSeason?.();
    const choice = isSeasonChoice(saved) ? saved : "auto";
    const now = new Date();
    const current = choice === "auto" ? seasonOn(now) : choice;
    if (choice === "auto") this.scheduleCalendar(now);
    const previous = theme.descriptor.seasonal;
    if (previous?.choice === choice && previous.current === current) return;
    const styles = [current === "winter" ? "theme.css" : `${current}.css`];
    const ytmStyles = theme.scan.manifest.ytmStyles?.map((file) => (file.startsWith("art/") ? `art/${current}.css` : file));
    const manifest = { ...theme.scan.manifest, styles, ytmStyles };
    theme.scan = { ...theme.scan, manifest };
    theme.descriptor = { ...theme.descriptor, manifest, seasonal: { choice, current } };
    theme.isDescribed = false;
  }

  private rebuild(baseLayer?: BaseLayerCache): void {
    this.resolveSeasonalTheme();
    const activeId = this.services.getActiveId();
    const active = this.themes.find((theme) => theme.descriptor.manifest.id === activeId && theme.descriptor.state === "ok") ?? null;

    for (const theme of this.themes) {
      theme.descriptor.active = theme === active;
      theme.descriptor.watching = false;
    }

    const base = baseLayer ?? this.baseLayerCache ?? this.loadBaseLayer();
    this.baseLayerCache = base;
    const shared = this.collect(active, ["styles"]);
    const app = this.collect(active, ["appStyles"]);
    const ytm = this.collect(active, ["ytmStyles"]);

    let ytmUserCss = "";
    let sharedForYtm = shared.css;
    let sharedForApp = shared.css;
    let ytmForPage = ytm.css;
    if (active) {
      const appAndSharedTokens: ThemeTokens = {
        ...parseTokens(shared.css),
        ...parseTokens(app.css),
      };
      const ownTokens: ThemeTokens = {
        ...appAndSharedTokens,
        ...parseTokens(ytm.css),
      };
      active.descriptor.warnings = this.warningsFromTokens(active.scan, base, [...shared.warnings, ...app.warnings, ...ytm.warnings], ownTokens);
      this.applyPalette(active, base, appAndSharedTokens);
      active.descriptor.watching = active.descriptor.origin === "user" || this.services.watchBundled === true;
      active.isDescribed = true;

      const rawYtmUserCss = (base.ytmUserCss ??= this.baseFile("ytm.user.css"));
      ({ ytmUserCss, sharedForYtm, sharedForApp, ytmForPage } = scopeThemeCss({
        baseAppCss: base.appCss,
        baseYtmTokensCss: base.ytmTokensCss,
        rawYtmUserCss,
        sharedCss: shared.css,
        sharedRawCss: shared.rawCss,
        sharedRawParts: shared.rawParts,
        appRawCss: app.rawCss,
        appRawParts: app.rawParts,
        ytmCss: ytm.css,
        ytmRawCss: ytm.rawCss,
        ytmRawParts: ytm.rawParts,
      }));
    }

    const addonUiCss = (base.addonUiCss ??= this.baseFile("addon-ui.css"));
    this.css = {
      app: [base.appCss, sharedForApp, app.css].filter(Boolean).join("\n"),
      ytm: active ? [base.appCss, base.ytmTokensCss, ytmUserCss, sharedForYtm, ytmForPage].filter(Boolean).join("\n") : defaultPageTokens(base),
      addonWindow: [base.appCss, addonUiCss, sharedForApp, app.css].filter(Boolean).join("\n"),
    };
    this.tokens = parseTokens(this.css.app);

    this.watchActive(active);
    const resolved = this.activeTheme();
    this.services.onChanged(this.css, resolved);
    for (const listener of this.listeners) {
      try {
        listener(resolved);
      } catch (error) {
        this.services.log.warn("A theme listener threw", error);
      }
    }
  }

  public onChange(listener: (theme: ActiveTheme) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private watchActive(active: LoadedTheme | null): void {
    this.stopWatching();
    if (!active) return;
    if (active.descriptor.origin !== "user" && this.services.watchBundled !== true) return;

    const schedule = () => {
      if (this.rebuildTimer) clearTimeout(this.rebuildTimer);
      this.rebuildTimer = setTimeout(() => {
        this.rebuildTimer = null;
        this.bundledFileCache.clear();
        this.rebuild();
      }, WATCH_DEBOUNCE_MS);
    };

    try {
      this.watchers.push(fs.watch(active.scan.dir, { recursive: true }, schedule));
      return;
    } catch {
      this.services.log.warn("Recursive watch unavailable, falling back to per file watching");
    }

    const manifest = active.scan.manifest;
    const declared = [...(manifest?.styles ?? []), ...(manifest?.appStyles ?? []), ...(manifest?.ytmStyles ?? [])];
    for (const relative of declared) {
      try {
        this.watchers.push(fs.watch(path.resolve(active.scan.dir, relative), {}, schedule));
      } catch {
        this.services.log.warn("Could not watch " + relative + " for live reload");
      }
    }
  }

  private stopWatching(): void {
    for (const watcher of this.watchers) watcher.close();
    this.watchers = [];
  }

  public getCss(): ThemeCss {
    return this.css;
  }

  public count(): number {
    this.ensureCatalog();
    return this.themes.length;
  }

  public descriptors(): ThemeDescriptor[] {
    this.ensureCatalog();
    const baseLayer = this.baseLayerCache ?? this.loadBaseLayer();
    this.baseLayerCache = baseLayer;
    return this.themes.map((theme) => {
      this.ensureDescribed(theme, baseLayer);
      if (!theme.isPreviewLoaded) {
        theme.isPreviewLoaded = true;
        theme.descriptor.previewDataUrl = this.previewFor(theme.scan);
      }
      return theme.descriptor;
    });
  }

  public activeTheme(): ActiveTheme {
    const active = this.themes.find((theme) => theme.descriptor.active);
    return { id: active?.descriptor.manifest.id ?? null, name: active?.descriptor.manifest.name ?? "None", tokens: this.tokens };
  }

  public titleBarOverlay(): TitleBarOverlay {
    const active = this.themes.find((theme) => theme.descriptor.active);
    const overlay = active?.descriptor.manifest.titleBarOverlay;
    if (!overlay) return DEFAULT_TITLE_BAR_OVERLAY;
    return { color: overlay.color, symbolColor: overlay.symbolColor, height: DEFAULT_TITLE_BAR_OVERLAY.height };
  }

  public setActive(id: string | null, season?: SeasonChoice): { ok: true } | { ok: false; reason: string } {
    if (season !== undefined && (id !== "seasonal" || !isSeasonChoice(season))) return { ok: false, reason: "invalid season" };
    if (id !== null) {
      let target = this.themes.find((theme) => theme.descriptor.manifest.id === id);
      if (!target && !this.isCatalogScanned) {
        this.ensureCatalog();
        target = this.themes.find((theme) => theme.descriptor.manifest.id === id);
      }
      if (!target) return { ok: false, reason: "that theme is not installed" };
      if (season !== undefined && !target.descriptor.seasonal) return { ok: false, reason: "this theme has no seasons" };
      if (target.descriptor.state !== "ok") return { ok: false, reason: target.descriptor.error ?? "that theme cannot be applied" };
    }
    this.services.setActiveId(id, season);
    this.rebuild();
    this.services.log.info("Theme set to " + (id ?? "none"));
    return { ok: true };
  }

  public createNew(): { ok: true; id: string; dir: string } | { ok: false; reason: string } {
    const result = createTheme(this.services.userThemesDir);
    if ("reason" in result) return { ok: false, reason: result.reason };
    this.refresh();
    this.setActive(result.manifest.id);
    return { ok: true, id: result.manifest.id, dir: result.dir };
  }

  public duplicate(id: string): { ok: true; id: string; dir: string } | { ok: false; reason: string } {
    this.ensureCatalog();
    const source = this.themes.find((theme) => theme.descriptor.manifest.id === id);
    if (!source) return { ok: false, reason: "that theme is not installed" };
    const result = duplicateTheme(source.scan.dir, this.services.userThemesDir, source.descriptor.seasonal ? source.descriptor.manifest : undefined);
    if ("reason" in result) return { ok: false, reason: result.reason };
    this.refresh();
    this.setActive(result.manifest.id);
    return { ok: true, id: result.manifest.id, dir: result.dir };
  }

  public async exportTo(id: string, destination: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    this.ensureCatalog();
    const source = this.themes.find((theme) => theme.descriptor.manifest.id === id);
    if (!source) return { ok: false, reason: "that theme is not installed" };
    const { exportTheme } = await import("./export-archive");
    const result = exportTheme(source.scan.dir, destination, source.descriptor.seasonal ? source.descriptor.manifest : undefined);
    if ("reason" in result) return { ok: false, reason: result.reason };
    return { ok: true };
  }

  public async install(zipPath: string): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
    fs.mkdirSync(this.services.userThemesDir, { recursive: true });
    const { installThemeFromZip } = await import("./install");
    const result = installThemeFromZip(zipPath, this.services.userThemesDir);
    if ("reason" in result) return { ok: false, reason: result.reason };
    this.refresh();
    return { ok: true, id: result.manifest.id };
  }

  public dispose(): void {
    clearTimeout(this.calendarTimer);
    if (this.rebuildTimer) clearTimeout(this.rebuildTimer);
    this.rebuildTimer = null;
    this.stopWatching();
  }
}
