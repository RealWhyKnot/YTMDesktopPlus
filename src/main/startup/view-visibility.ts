import { playerStateStore, VideoState } from "../player-state-store";
import { isWindowShown, syncYtmViewVisibility } from "../windows/visibility-trim";
import { setYtmViewParked } from "../windows/ytm-view-lifecycle";

import type { MainContext } from "../index";

export function isPlaybackThrottleProtected(trackState: VideoState): boolean {
  return trackState === VideoState.Playing || trackState === VideoState.Buffering;
}

export function syncMainViewVisibility(context: Pick<MainContext, "mainWindow" | "ytmView">): void {
  const { mainWindow, ytmView } = context;
  if (mainWindow === null || ytmView === null || mainWindow.isDestroyed()) return;
  setYtmViewParked(mainWindow, ytmView, !isWindowShown(mainWindow));
  syncYtmViewVisibility(mainWindow, ytmView, isPlaybackThrottleProtected(playerStateStore.getState().trackState));
}

export type ThrottleSyncContext = {
  mainWindow: { isDestroyed(): boolean; isVisible(): boolean; isMinimized(): boolean } | null;
  ytmView: { webContents: { isDestroyed(): boolean; setBackgroundThrottling(allowed: boolean): void } } | null;
};

export function installPlaybackThrottleSync(context: ThrottleSyncContext): () => void {
  const sync = (trackState: VideoState) => {
    const { mainWindow, ytmView } = context;
    if (mainWindow === null || ytmView === null || mainWindow.isDestroyed() || ytmView.webContents.isDestroyed()) return;
    if (!isWindowShown(mainWindow)) ytmView.webContents.setBackgroundThrottling(!isPlaybackThrottleProtected(trackState));
  };
  let wasPlaybackProtected = isPlaybackThrottleProtected(playerStateStore.getState().trackState);
  sync(playerStateStore.getState().trackState);
  const listener = (state: { trackState: VideoState }) => {
    const isProtected = isPlaybackThrottleProtected(state.trackState);
    if (isProtected === wasPlaybackProtected) return;
    wasPlaybackProtected = isProtected;
    sync(state.trackState);
  };
  playerStateStore.addEventListener(listener);
  return () => playerStateStore.removeEventListener(listener);
}
