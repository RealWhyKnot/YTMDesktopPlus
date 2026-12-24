import { syncYtmViewVisibility } from "../windows/visibility-trim";
import { setYtmViewParked } from "../windows/ytm-view-lifecycle";

import type { MainContext } from "../index";

export function syncMainViewVisibility(context: Pick<MainContext, "mainWindow" | "ytmView">): void {
  const { mainWindow, ytmView } = context;
  if (mainWindow === null || ytmView === null || mainWindow.isDestroyed() || ytmView.webContents.isDestroyed()) return;
  const isVisible = mainWindow.isVisible() && !mainWindow.isMinimized();
  setYtmViewParked(mainWindow, ytmView, !isVisible);
  ytmView.webContents.send("ytmView:visibility", isVisible);
  syncYtmViewVisibility(mainWindow, ytmView);
}
