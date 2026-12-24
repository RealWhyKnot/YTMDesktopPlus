import { syncYtmViewVisibility } from "../windows/visibility-trim";
import { setYtmViewParked } from "../windows/ytm-view-lifecycle";

import type { MainContext } from "../index";

export function syncMainViewVisibility(context: Pick<MainContext, "mainWindow" | "ytmView">): void {
  const { mainWindow, ytmView } = context;
  if (mainWindow === null || ytmView === null || mainWindow.isDestroyed()) return;
  setYtmViewParked(mainWindow, ytmView, !mainWindow.isVisible() || mainWindow.isMinimized());
  syncYtmViewVisibility(mainWindow, ytmView);
}
