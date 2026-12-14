import { powerMonitor, screen, app, BrowserWindow, nativeTheme, safeStorage, session } from "electron";
import log from "electron-log";
import path from "path";

import { scanExternalAddons } from "../addons/external-loader";

import { switchLogFileToSync } from "../logging";
import { markSystemEvents, stallTasks } from "../stall-watch";

import { cancelCue } from "../playback";

import { setupTaskbarFeatures } from "../taskbar";
import { enableIntegrationsAtBoot } from "../integrations/lifecycle";

import { migrateV1Settings } from "../startup/migrate-v1-settings";
import { installApplicationIpc } from "../startup/ipc";
import { initializeThemes } from "../startup/themes";

import { startAddonsAndUpdates } from "../startup/addons-and-updates";
import { CACHE_FILE_NAME } from "../integrations/ad-blocker/cache";
import { tuneSession } from "./electron-tuning";
import type { MainContext } from "../index";

export function installLifecycle(context: MainContext): void {
  const onReady = async () => {
    log.info("Application ready");
    markSystemEvents({ screen, powerMonitor }, stallTasks, (label) => log.info(`System event: ${label}`));

    const ytmSession = session.fromPartition(app.isPackaged ? "persist:ytmview" : "persist:ytmview-dev");
    tuneSession(session.defaultSession);
    tuneSession(ytmSession, {
      preconnectUrls: [
        { url: "https://music.youtube.com", numSockets: 4 },
        { url: "https://s.ytimg.com", numSockets: 2 },
        { url: "https://www.gstatic.com", numSockets: 2 },
      ],
    });

    await migrateV1Settings(context);

    const { isSettingsSender, addonsDirPath } = installApplicationIpc(context);

    context.adBlocker.provide(ytmSession, path.join(app.getPath("userData"), CACHE_FILE_NAME));
    if (context.store.get("playback").adBlockerEnabled) {
      context.adBlocker.enable();
    }

    initializeThemes(context, addonsDirPath, isSettingsSender);

    context.ytmViewIntegrationScripts.set("ratioVolume", new Map(context.ratioVolume.getYTMScripts().map(({ name, script }) => [name, script])));
    context.ytmViewIntegrationScripts.set("nonStop", new Map(context.nonStop.getYTMScripts().map(({ name, script }) => [name, script])));
    context.ytmViewIntegrationScripts.set("adBlock", new Map(context.adBlocker.getYTMScripts().map(({ name, script }) => [name, script])));

    const updates = context.store.get("updates");
    const isUpdateCheckBlocking = context.updatesSupported() && (!updates.firstRunPromptShown || updates.autoUpdateEnabled);

    if (!isUpdateCheckBlocking) {
      context.createYTMView();
      log.info("Created YTM view");
    }

    if (!safeStorage.isEncryptionAvailable()) {
      context.memoryStore.set("safeStorageAvailable", false);
    } else {
      context.memoryStore.set("safeStorageAvailable", true);
    }

    context.registerShortcuts();

    const externalAddonScans = scanExternalAddons(addonsDirPath);
    context.addonManager.registerExternal(externalAddonScans);

    await startAddonsAndUpdates(context, externalAddonScans);

    if (isUpdateCheckBlocking) {
      context.createYTMView();
      log.info("Created YTM view");
    }

    setupTaskbarFeatures({
      store: context.store,
      getMainWindow: () => context.mainWindow,
      sendRemoteCommand: context.sendRemoteCommand,
      getControlsIconPath: context.getControlsIconPath,
    });
    log.info("Setup taskbar features");

    if (context.store.get("appearance").zoom) {
      log.info("Integration update: Zoom Factor");
      context.requireYtmView().webContents.setZoomFactor(context.store.get("appearance").zoom / 100);
    }

    log.info("Starting enabled integrations");

    enableIntegrationsAtBoot(context.integrationRegistrations, context.store.store);

    nativeTheme.on("updated", () => context.trayController.setTrayIcon());
  };
  app.on("ready", () => {
    void onReady().catch((error: unknown) => log.error("Application startup failed", error));
  });

  let isAddonShutdownSettled = false;
  let isShutdownInProgress = false;
  app.on("before-quit", (event) => {
    if (isAddonShutdownSettled) return;
    event.preventDefault();
    if (isShutdownInProgress) return;
    isShutdownInProgress = true;
    switchLogFileToSync();
    log.info("Application quitting\n\n");
    context.isApplicationQuitting = true;
    context.clearUpdateCheckTimers();
    if (context.stateSaverInterval !== null) {
      clearInterval(context.stateSaverInterval);
      context.stateSaverInterval = null;
    }
    if (context.ytmViewLoadTimeout !== null) {
      clearTimeout(context.ytmViewLoadTimeout);
      context.ytmViewLoadTimeout = null;
    }
    context.themeManager?.dispose();
    context.adBlocker.disable();
    cancelCue();
    context.saveState();
    context.store.flushSync();
    let shutdownTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (shutdownTimer !== null) {
        clearTimeout(shutdownTimer);
        shutdownTimer = null;
      }
      isAddonShutdownSettled = true;
      app.quit();
    };
    const timeout = new Promise<void>((resolve) => {
      shutdownTimer = setTimeout(resolve, 3000);
    });
    void Promise.race([Promise.all([context.addonManager.shutdown(), context.store.flush()]), timeout])
      .then(finish, finish)
      .catch((error: unknown) => log.warn("installLifecycle failed", error));
  });

  app.on("open-url", (_, url) => {
    context.deepLinks.handleProtocol(url);
  });

  app.on("window-all-closed", () => {
    if (!context.isDarwin) {
      app.quit();
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      context.createMainWindow();
      context.createYTMView();
    }
  });
}
