import { installYtmViewLifecycle } from "../windows/ytm-view-lifecycle";
import { app, screen, type BrowserWindow } from "electron";
import log from "electron-log";
import path from "path";

import { markWindowMessages, stallTasks } from "../stall-watch";
import { keepsWindowsOffscreen } from "../test-seams";

import { createAppWindow, loadWindowEntry } from "../windows/window-factory";
import { installWindowBoundsGuard, isBoundsEqual, resolveInitialWindowBounds } from "../windows/window-bounds";
import { syncYtmViewBounds } from "../windows/ytm-view-bounds";
import { syncYtmViewVisibility } from "../windows/visibility-trim";

import { coalesce } from "../windows/coalesce";
import { applyLaunchVisibility, startsHidden } from "../windows/launch-visibility";

import type { MainContext } from "../index";

function saveWindowState(context: MainContext, window: BrowserWindow): void {
  context.store.set("state", {
    ...context.store.get("state"),
    windowBounds: window.getNormalBounds(),
    windowMaximized: window.isMaximized(),
  });
}

export function openMainWindow(context: MainContext): void {
  const primaryDisplay = screen.getPrimaryDisplay();
  const scaleFactor = primaryDisplay.scaleFactor;
  const savedWindowBounds = context.store.get("state").windowBounds;
  const resolvedBounds = resolveInitialWindowBounds(
    savedWindowBounds,
    { width: 1280 / scaleFactor, height: 720 / scaleFactor },
    screen.getAllDisplays().map((display) => display.workArea),
    primaryDisplay.workArea,
    { minWidth: 156, minHeight: 180 }
  );
  context.mainWindow = createAppWindow({
    width: resolvedBounds.width,
    height: resolvedBounds.height,
    x: resolvedBounds.x,
    y: resolvedBounds.y,
    minWidth: 156,
    minHeight: 180,
    show: false,
    icon: context.getIconPath("ytmd.png"),
    webPreferences: {
      preload: path.join(__dirname, `../renderer/windows/main/preload.js`),
      devTools: context.store.get("developer").enableDevTools,
    },
  });
  installYtmViewLifecycle(context.mainWindow);
  if (process.platform === "win32") markWindowMessages(context.mainWindow, stallTasks);
  const isWindowMaximized = context.store.get("state").windowMaximized;

  if (savedWindowBounds && !keepsWindowsOffscreen()) {
    context.mainWindow.setBounds(resolvedBounds);
    if (!isBoundsEqual(savedWindowBounds, resolvedBounds)) {
      log.info("Clamped saved main window bounds onto active display", { saved: savedWindowBounds, resolved: resolvedBounds });
      context.store.set("state", {
        ...context.store.get("state"),
        windowBounds: resolvedBounds,
      });
    }
  }
  installWindowBoundsGuard(context.mainWindow, screen, {
    minWidth: 156,
    minHeight: 180,
    isDisabled: keepsWindowsOffscreen,
    onClamped: (nextBounds) => {
      log.info("Moved main window back onto active display", nextBounds);
      syncYtmViewBounds(context.mainWindow, context.ytmView);
      context.store.set("state", {
        ...context.store.get("state"),
        windowBounds: nextBounds,
      });
    },
  });
  applyLaunchVisibility(context.mainWindow, { hidden: startsHidden(context.store.get("general"), process.platform), maximized: isWindowMaximized });

  context.mainWindow.on(
    "resize",
    coalesce(() => {
      syncYtmViewBounds(context.mainWindow, context.ytmView);
    })
  );

  context.mainWindow.on("enter-full-screen", () => {
    setTimeout(() => {
      syncYtmViewBounds(context.mainWindow, context.ytmView);
    });
    context.sendMainWindowStateIpc();
  });
  context.mainWindow.on("leave-full-screen", () => {
    setTimeout(() => {
      syncYtmViewBounds(context.mainWindow, context.ytmView);
    });
    context.sendMainWindowStateIpc();
  });
  context.mainWindow.on("maximize", context.sendMainWindowStateIpc);
  context.mainWindow.on("unmaximize", context.sendMainWindowStateIpc);
  context.mainWindow.on("minimize", () => {
    context.sendMainWindowStateIpc();
    syncYtmViewVisibility(context.mainWindow, context.ytmView);
  });
  context.mainWindow.on("restore", () => {
    context.sendMainWindowStateIpc();
    syncYtmViewVisibility(context.mainWindow, context.ytmView);
  });
  context.mainWindow.on("hide", () => {
    syncYtmViewVisibility(context.mainWindow, context.ytmView);
  });
  context.mainWindow.on("show", () => {
    syncYtmViewVisibility(context.mainWindow, context.ytmView);
  });
  context.mainWindow.on("close", (event) => {
    if (!context.isApplicationQuitting && (context.store.get("general").hideToTrayOnClose || context.isDarwin)) {
      event.preventDefault();
      context.requireMainWindow().hide();
    }

    saveWindowState(context, context.requireMainWindow());
  });
  context.mainWindow.on("session-end", () => {
    context.saveState();
    saveWindowState(context, context.requireMainWindow());
    context.store.flushSync();
  });

  context.mainWindow.once("closed", () => {
    context.mainWindow = null;

    context.ytmView = null;

    if (!context.isApplicationQuitting) {
      app.quit();
    }
  });

  context.mainWindow.on("ready-to-show", () => {
    if (process.env.NODE_ENV === "development") {
      context.requireMainWindow().webContents.openDevTools({
        mode: "detach",
      });
    }
  });
  context.mainWindow.once("ready-to-show", () => {
    context.trayController.createTray();
    log.info("Created tray icon");
  });

  loadWindowEntry(context.mainWindow, "main", context.allWindowsViteDevServerUrl);
}
