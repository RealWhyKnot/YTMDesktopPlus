import path from "node:path";
import log from "electron-log";
import { BrowserWindow, shell, type BrowserWindowConstructorOptions } from "electron";
import { stallTasks } from "../stall-watch";
import { keepsWindowsOffscreen } from "../test-seams";

import { DEFAULT_TITLE_BAR_OVERLAY, type TitleBarOverlay } from "./title-bar-overlay";

let titleBarOverlayProvider: () => TitleBarOverlay = () => DEFAULT_TITLE_BAR_OVERLAY;

export function setTitleBarOverlayProvider(provider: () => TitleBarOverlay): void {
  titleBarOverlayProvider = provider;
}

export function refreshTitleBarOverlays(): void {
  if (process.platform !== "win32") return;
  const overlay = titleBarOverlayProvider();
  for (const window of BrowserWindow.getAllWindows()) {
    try {
      window.setTitleBarOverlay(overlay);
    } catch (error) {
      log.debug("Window does not carry a title bar overlay", error);
    }
  }
}

export function isDevServerUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" && parsed.hostname === "localhost";
  } catch {
    return false;
  }
}

export function isAllowedExternalUrl(url: string, allowed: readonly (string | RegExp)[] | undefined): boolean {
  if (!allowed || allowed.length === 0) return false;
  return allowed.some((entry) => (typeof entry === "string" ? entry === url : entry.test(url)));
}

type AppWindowOptions = BrowserWindowConstructorOptions & {
  openExternalUrls?: readonly (string | RegExp)[];
};

export function createAppWindow(options: AppWindowOptions): BrowserWindow {
  const { openExternalUrls, webPreferences, ...rest } = options;
  const isOffscreen = keepsWindowsOffscreen();
  const window = stallTasks.timeSync(
    "BrowserWindow create",
    () =>
      new BrowserWindow({
        frame: false,
        titleBarStyle: "hidden",
        titleBarOverlay: titleBarOverlayProvider(),
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          v8CacheOptions: "bypassHeatCheck",
          spellcheck: false,
          enableWebSQL: false,
          webgl: false,
          navigateOnDragDrop: false,
          plugins: false,
          ...webPreferences,
        },
        ...rest,
        ...(isOffscreen ? { show: false } : {}),
      })
  );
  if (isOffscreen && rest.show !== false) window.show();

  window.webContents.setWindowOpenHandler((details) => {
    if (isAllowedExternalUrl(details.url, openExternalUrls)) {
      void shell.openExternal(details.url).catch((error: unknown) => log.warn("createAppWindow failed", error));
    }
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event) => {
    if (process.env.NODE_ENV === "development" && isDevServerUrl(event.url)) return;

    event.preventDefault();
  });

  return window;
}

export function loadWindowEntry(window: BrowserWindow, entry: string, devServerUrl: string | undefined): void {
  if (devServerUrl) void window.loadURL(`${devServerUrl}/windows/${entry}/index.html`).catch((error: unknown) => log.warn("loadWindowEntry failed", error));
  else
    void window.loadFile(path.join(__dirname, `../renderer/windows/${entry}/index.html`)).catch((error: unknown) => log.warn("loadWindowEntry failed", error));
}
