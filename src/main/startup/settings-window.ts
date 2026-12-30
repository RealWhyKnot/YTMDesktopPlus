import { screen } from "electron";
import path from "path";

import { keepsWindowsOffscreen } from "../test-seams";
import { centerBoundsOnAnchor, installWindowBoundsGuard } from "../windows/window-bounds";
import { createAppWindow, loadWindowEntry } from "../windows/window-factory";

import type { MainContext } from "../index";

export function showSettingsWindow(context: MainContext): void {
  if (context.mainWindow === null) {
    return;
  }

  if (context.settingsWindow !== null) {
    context.settingsWindow.focus();
    return;
  }

  const mainWindowBounds = context.mainWindow.getBounds();
  const settingsBounds = centerBoundsOnAnchor(
    mainWindowBounds,
    { width: 800, height: 600 },
    screen.getAllDisplays().map((display) => display.workArea),
    screen.getPrimaryDisplay().workArea,
    { minWidth: 560, minHeight: 420 }
  );

  context.settingsWindow = createAppWindow({
    width: settingsBounds.width,
    height: settingsBounds.height,
    minWidth: 560,
    minHeight: 420,
    x: settingsBounds.x,
    y: settingsBounds.y,
    minimizable: false,
    maximizable: false,
    resizable: true,
    show: false,
    icon: context.getIconPath("ytmd.png"),
    parent: context.mainWindow,
    modal: !context.isDarwin,
    openExternalUrls: [
      "https://ytmdesktopplus.com/",
      "https://github.com/RealWhyKnot/YTMDesktopPlus",
      "https://github.com/RealWhyKnot/YTMDesktopPlus/blob/main/CHANGELOG.md",
      "https://ytmdesktopplus.com/supporters",
      /^https:\/\/github\.com\/RealWhyKnot\/YTMDesktopPlus\/releases\/tag\/v?\d+(?:\.\d+)*(?:-[0-9A-Za-z.-]+)?$/,
    ],
    webPreferences: {
      preload: path.join(__dirname, `../renderer/windows/settings/preload.cjs`),
      devTools: context.store.get("developer").enableDevTools,
    },
  });
  installWindowBoundsGuard(context.settingsWindow, screen, {
    minWidth: 560,
    minHeight: 420,
    isDisabled: keepsWindowsOffscreen,
  });

  context.settingsWindow.on("maximize", context.sendSettingsWindowStateIpc);
  context.settingsWindow.on("unmaximize", context.sendSettingsWindowStateIpc);
  context.settingsWindow.on("minimize", context.sendSettingsWindowStateIpc);
  context.settingsWindow.on("restore", context.sendSettingsWindowStateIpc);

  context.settingsWindow.webContents.on("will-prevent-unload", () => {
    context.isApplicationQuitting = false;
  });

  context.settingsWindow.once("closed", () => {
    context.settingsWindow = null;
  });

  context.settingsWindow.on("ready-to-show", () => {
    context.requireSettingsWindow().show();

    if (process.env.NODE_ENV === "development") {
      context.requireSettingsWindow().webContents.openDevTools({
        mode: "detach",
      });
    }
  });

  loadWindowEntry(context.settingsWindow, "settings", context.allWindowsViteDevServerUrl);
}
