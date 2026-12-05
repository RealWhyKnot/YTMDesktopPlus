import path from "node:path";
import log from "electron-log";
import { BrowserWindow, shell, type BrowserWindowConstructorOptions } from "electron";
import { stallTasks } from "../stall-watch";
import { keepsWindowsOffscreen } from "../test-seams";

export const TITLE_BAR_OVERLAY = {
  color: "#000000",
  symbolColor: "#BBBBBB",
  height: 36,
};

type TitleBarOverlay = { color: string; symbolColor: string; height: number };

let titleBarOverlayProvider: () => TitleBarOverlay = () => TITLE_BAR_OVERLAY;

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

type AppWindowOptions = BrowserWindowConstructorOptions & {
  openExternalUrls?: string[];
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
    if (openExternalUrls?.includes(details.url)) {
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
