import { app, BrowserWindow, dialog, ipcMain, Notification, powerMonitor, shell } from "electron";
import log from "electron-log";
import path from "path";

import { existsSync } from "node:fs";
import fs from "fs/promises";

import { migrateCustomCssSetting } from "../addons/migrate-custom-css";

import { refreshTitleBarOverlays, setTitleBarOverlayProvider } from "../windows/window-factory";
import { ThemeManager } from "../themes/manager";
import { registerThemeIpc } from "../ipc/themes";
import type { PageThemeCss, ThemeCss, WindowThemeCss } from "~shared/themes/sdk";

import type { MainContext } from "../index";

export function initializeThemes(context: MainContext, addonsDirPath: string, isSettingsSender: (sender: Electron.WebContents) => boolean): void {
  const appearanceRaw = context.store.get("appearance");
  const integrationsRaw = context.store.get("integrations");
  const hasLegacyCss = appearanceRaw.customCSSPath !== undefined || appearanceRaw.customCSSEnabled !== undefined;
  const hasLegacyRooms = integrationsRaw.listenAlongRoomsEnabled !== undefined;
  if (hasLegacyCss || hasLegacyRooms) {
    const addonsSection = context.store.get("addons");
    let hasAddonsChange = false;
    if (hasLegacyCss) {
      try {
        const migration = migrateCustomCssSetting(appearanceRaw, addonsDirPath);
        if (migration.migrated && !addonsSection.states[migration.addonId]) {
          addonsSection.states[migration.addonId] = { enabled: migration.enabled, riskAcknowledged: true };
          hasAddonsChange = true;
          log.info(`Custom CSS migrated to addon at ${migration.addonDir}`);
          new Notification({
            title: "Custom CSS is now an addon",
            body: "Your stylesheet moved into the addons folder. Manage it from Settings under Addons.",
          }).show();
        }
      } catch (error) {
        log.error("Custom CSS migration failed", error);
      }
    }
    if (hasLegacyRooms) {
      addonsSection.states.rooms ??= { enabled: integrationsRaw.listenAlongRoomsEnabled === true };
      const roomsSettings = addonsSection.settings.rooms ?? {};
      if (roomsSettings.displayName === undefined) roomsSettings.displayName = integrationsRaw.listenAlongDisplayName ?? null;
      if (roomsSettings.audioStreamEnabled === undefined) roomsSettings.audioStreamEnabled = integrationsRaw.listenAlongAudioStreamEnabled !== false;
      if (roomsSettings.autoRoomEnabled === undefined) roomsSettings.autoRoomEnabled = integrationsRaw.listenAlongAutoRoomEnabled !== false;
      addonsSection.settings.rooms = roomsSettings;
      hasAddonsChange = true;
    }
    const cleanedAppearance = hasLegacyCss ? { ...appearanceRaw } : null;
    if (cleanedAppearance) {
      delete cleanedAppearance.customCSSPath;
      delete cleanedAppearance.customCSSEnabled;
    }
    const cleanedIntegrations = hasLegacyRooms ? { ...integrationsRaw } : null;
    if (cleanedIntegrations) {
      delete cleanedIntegrations.listenAlongRoomsEnabled;
      delete cleanedIntegrations.listenAlongDisplayName;
      delete cleanedIntegrations.listenAlongAudioStreamEnabled;
      delete cleanedIntegrations.listenAlongAutoRoomEnabled;
    }
    const updates = new Map<string, unknown>();
    if (hasAddonsChange) updates.set("addons", addonsSection);
    if (cleanedAppearance) updates.set("appearance", cleanedAppearance);
    if (cleanedIntegrations) updates.set("integrations", cleanedIntegrations);
    if (updates.size > 0) context.store.set(Object.fromEntries(updates));
  }

  const bundledThemesDirPath = process.env.NODE_ENV === "development" ? path.join(app.getAppPath(), "src/themes") : path.join(process.resourcesPath, "themes");
  const userThemesDirPath = path.join(app.getPath("userData"), "themes");
  if (!existsSync(userThemesDirPath)) {
    void fs.mkdir(userThemesDirPath, { recursive: true }).catch((error: unknown) => log.warn("Could not prepare user themes directory", error));
  }

  const stylesFor = (css: ThemeCss, sender: Electron.WebContents): WindowThemeCss | PageThemeCss => {
    const view = context.ytmView;
    if (view?.webContents === sender) return { ytm: css.ytm, isVisible: view.getVisible() };
    return { app: css.app, addonWindow: css.addonWindow };
  };

  const broadcastTheme = (css: ThemeCss) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send("themes:changed", stylesFor(css, window.webContents));
    }
    const player = context.ytmView?.webContents;
    player?.send("themes:changed", stylesFor(css, player));
    refreshTitleBarOverlays();
  };

  const updateCatalog = () => {
    if (context.settingsWindow !== null) context.memoryStore.set("themesRuntime", context.requireThemeManager().descriptors());
  };

  context.themeManager = new ThemeManager({
    bundledThemesDir: bundledThemesDirPath,
    userThemesDir: userThemesDirPath,
    appVersion: app.getVersion(),
    getActiveId: () => context.store.get("themes").active,
    getSeason: () => context.store.get("themes").season,
    setActiveId: (id, season) => {
      const settings = context.store.get("themes");
      context.store.set("themes", { ...settings, active: id, ...(season === undefined ? {} : { season }) });
    },
    onChanged: (css) => {
      broadcastTheme(css);
      updateCatalog();
    },
    onCatalogChanged: updateCatalog,
    log,
    watchBundled: !app.isPackaged,
    cacheFile: path.join(app.getPath("userData"), "theme-cache.json"),
  });

  setTitleBarOverlayProvider(() => context.requireThemeManager().titleBarOverlay());
  context.themeManager.initStartup();
  const checkCalendar = () => context.themeManager?.checkCalendar();
  powerMonitor.on("resume", checkCalendar);
  app.once("will-quit", () => powerMonitor.off("resume", checkCalendar));
  log.info(`Themes loaded (active: ${context.themeManager.activeTheme().id ?? "none"})`);

  registerThemeIpc(ipcMain, {
    descriptors: () => context.requireThemeManager().descriptors(),
    getCss: (sender) => stylesFor(context.requireThemeManager().getCss(), sender),
    rescan: () => context.requireThemeManager().refresh(),
    setActive: (id, season) => context.requireThemeManager().setActive(id, season),
    create: () => context.requireThemeManager().createNew(),
    duplicate: (id) => context.requireThemeManager().duplicate(id),
    exportTo: (id, destination) => context.requireThemeManager().exportTo(id, destination),
    install: (zipPath) => context.requireThemeManager().install(zipPath),
    openThemesFolder: () => {
      void shell.openPath(userThemesDirPath).catch((error: unknown) => log.warn("Could not open the themes folder", error));
    },
    revealPath: (target) => {
      void shell.openPath(target).catch((error: unknown) => log.warn("Could not reveal the theme file", error));
    },
    pickArchive: async () => {
      const result = await dialog.showOpenDialog({
        title: "Install a theme",
        filters: [{ name: "Theme archive", extensions: ["zip"] }],
        properties: ["openFile"],
      });
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    pickExportDestination: async (suggestedName) => {
      const result = await dialog.showSaveDialog({
        title: "Export theme",
        defaultPath: suggestedName,
        filters: [{ name: "Theme archive", extensions: ["zip"] }],
      });
      return result.canceled || !result.filePath ? null : result.filePath;
    },
    isSettingsSender,
  });

  const retiredAddonDataPath = path.join(app.getPath("userData"), "addon-data", "dj");
  if (existsSync(retiredAddonDataPath)) {
    void fs
      .rm(retiredAddonDataPath, { recursive: true })
      .then(() => log.info("Removed data left by the retired dj addon"))
      .catch((error: unknown) => {
        if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
          log.warn("Removing retired dj addon data failed", error);
        }
      });
  }
}
