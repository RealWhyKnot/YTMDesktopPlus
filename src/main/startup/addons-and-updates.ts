import { app, autoUpdater, dialog } from "electron";
import log from "electron-log";
import path from "path";

import { scanExternalAddons } from "../addons/external-loader";
import { watchExternalAddonsForDev } from "../addons/dev-reload";

import { createAppWindow, loadWindowEntry } from "../windows/window-factory";

import { mediaHost } from "../media/media-host";

import type { MainContext } from "../index";

export const LAUNCH_UPDATE_TIMEOUT_MS = 15_000;

export function waitForLaunchUpdateCheck(
  context: Pick<MainContext, "isAppLaunchUpdateCheck" | "waitForLaunchUpdateCheckSettled">,
  checkForUpdates: () => void = () => autoUpdater.checkForUpdates()
): Promise<void> {
  const status = { isSettled: false };
  let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: () => void = () => undefined;
  let resolvePromise: (() => void) | null = null;

  const finish = () => {
    if (status.isSettled) return;
    status.isSettled = true;
    unsubscribe();
    if (timeoutTimer !== null) {
      clearTimeout(timeoutTimer);
      timeoutTimer = null;
    }
    resolvePromise?.();
  };

  unsubscribe = context.waitForLaunchUpdateCheckSettled(finish);

  try {
    checkForUpdates();
  } catch (error) {
    unsubscribe();
    log.warn("Auto-update check failed to start", error);
    context.isAppLaunchUpdateCheck = false;
    return Promise.resolve();
  }

  if (!context.isAppLaunchUpdateCheck || status.isSettled) {
    unsubscribe();
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    resolvePromise = resolve;
    timeoutTimer = setTimeout(() => {
      if (context.isAppLaunchUpdateCheck) {
        log.warn("Launch update check timed out; continuing startup");
        context.isAppLaunchUpdateCheck = false;
      }
      finish();
    }, LAUNCH_UPDATE_TIMEOUT_MS);
  });
}

export async function startAddonsAndUpdates(context: MainContext, externalAddonScans: ReturnType<typeof scanExternalAddons>): Promise<void> {
  mediaHost.provide(() => {
    const window = createAppWindow({
      width: 1,
      height: 1,
      show: false,
      skipTaskbar: true,
      focusable: false,
      webPreferences: {
        preload: path.join(__dirname, "../renderer/windows/media-host/preload.cjs"),
        devTools: context.store.get("developer").enableDevTools,
        backgroundThrottling: false,
      },
    });
    loadWindowEntry(window, "media-host", context.allWindowsViteDevServerUrl);
    return window;
  });

  const addonsBooted = context.addonManager.boot().then(
    () => log.info("Addons booted"),
    (error: unknown) => log.error("Addons failed to boot", error)
  );

  if (process.env.YTMD_ADDON_DEV === "1" && !app.isPackaged) {
    watchExternalAddonsForDev(externalAddonScans, (id) => addonsBooted.then(() => context.addonManager.reloadExternal(id)), log);
    log.info("Addon dev reload is watching the addons directory");
  }

  if (!context.mainWindow) {
    context.createMainWindow();
    log.info("Created main window");
  }

  if (!context.ytmView) {
    context.memoryStore.set("ytmViewLoading", true);
    context.memoryStore.set("ytmViewLoadingStatus", "Checking for updates...");
  }

  if (context.updatesSupported()) {
    if (!context.store.get("updates").firstRunPromptShown) {
      const promptResult = await dialog.showMessageBox({
        type: "question",
        title: "Automatic updates",
        message: "Install updates automatically when the app starts?",
        detail: "You can change this at any time in Settings.",
        buttons: ["Enable automatic updates", "Not now"],
        defaultId: 0,
        cancelId: 1,
      });
      context.store.set({
        "updates.firstRunPromptShown": true,
        "updates.autoUpdateEnabled": promptResult.response === 0,
      });
    }

    if (context.store.get("updates").autoUpdateEnabled) {
      await waitForLaunchUpdateCheck(context);
    } else {
      context.isAppLaunchUpdateCheck = false;
    }
  } else {
    context.isAppLaunchUpdateCheck = false;
  }
}
