import { syncYtmViewBounds, type BoundsHostWindow, type BoundsTargetView } from "./ytm-view-bounds";

export const MEMORY_TRIM_CHANNEL = "app:trimMemory";

export type TrimmableContents = {
  isDestroyed(): boolean;
  send(channel: string): void;
  setBackgroundThrottling?: (allowed: boolean) => void;
};

export type VisibilityWindow = BoundsHostWindow & {
  isVisible(): boolean;
  isMinimized(): boolean;
  readonly webContents: TrimmableContents;
};

export type VisibilityView = BoundsTargetView & {
  setVisible(visible: boolean): void;
  readonly webContents: TrimmableContents;
};

export function trimWebContentsMemory(contents: TrimmableContents | null | undefined): void {
  if (!contents || contents.isDestroyed()) return;
  contents.send(MEMORY_TRIM_CHANNEL);
}

export function isWindowShown(window: Pick<VisibilityWindow, "isVisible" | "isMinimized">): boolean {
  return window.isVisible() && !window.isMinimized();
}

export function syncYtmViewVisibility(mainWindow: VisibilityWindow | null, ytmView: VisibilityView | null, isPlaybackActive = true): void {
  if (mainWindow === null || ytmView === null || mainWindow.isDestroyed() || ytmView.webContents.isDestroyed()) return;
  const isShown = isWindowShown(mainWindow);
  ytmView.setVisible(isShown);
  ytmView.webContents.setBackgroundThrottling?.(!isShown && !isPlaybackActive);
  if (isShown) {
    syncYtmViewBounds(mainWindow, ytmView);
  } else {
    trimWebContentsMemory(mainWindow.webContents);
    trimWebContentsMemory(ytmView.webContents);
  }
}
