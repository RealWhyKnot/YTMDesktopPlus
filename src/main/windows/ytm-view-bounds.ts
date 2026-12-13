import type { Rectangle } from "electron";
import { DEFAULT_TITLE_BAR_OVERLAY } from "./title-bar-overlay";

export type BoundsHostWindow = {
  isDestroyed(): boolean;
  getContentBounds(): Pick<Rectangle, "width" | "height">;
  readonly fullScreen: boolean;
};

export type BoundsTargetView = {
  readonly webContents: { isDestroyed(): boolean };
  setBounds(bounds: Rectangle): void;
};

export function ytmViewBoundsFor(contentBounds: Pick<Rectangle, "width" | "height">, isFullScreen: boolean): Rectangle {
  if (isFullScreen) {
    return {
      x: 0,
      y: 0,
      width: Math.max(0, contentBounds.width),
      height: Math.max(0, contentBounds.height),
    };
  }
  return {
    x: 0,
    y: DEFAULT_TITLE_BAR_OVERLAY.height,
    width: Math.max(0, contentBounds.width),
    height: Math.max(0, contentBounds.height - DEFAULT_TITLE_BAR_OVERLAY.height),
  };
}

export function syncYtmViewBounds(mainWindow: BoundsHostWindow | null, ytmView: BoundsTargetView | null): void {
  if (!mainWindow || mainWindow.isDestroyed() || !ytmView || ytmView.webContents.isDestroyed()) return;
  ytmView.setBounds(ytmViewBoundsFor(mainWindow.getContentBounds(), mainWindow.fullScreen));
}
