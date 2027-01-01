import { nativeImage, type NativeImage } from "electron";
import type { ConfigStore } from "./store/cached-conf";
import { playerStateStore, type PlayerState, VideoState } from "./player-state-store";
import type { StoreSchema } from "../shared/store/schema";
import { stallTasks } from "./stall-watch";

export type TaskbarDeps = {
  store: ConfigStore<StoreSchema>;
  getMainWindow: () => Electron.BrowserWindow | null;
  sendRemoteCommand: (command: string) => void;
  getControlsIconPath: (icon: string) => string;
};

export type TaskbarButton<TIcon = NativeImage> = Omit<Electron.ThumbarButton, "icon"> & { icon: TIcon };

export type TaskbarIcons<TIcon = NativeImage> = { previous: TIcon; play: TIcon; pause: TIcon; next: TIcon };

type ProgressBarMode = "normal" | "paused";

export type TaskbarWindow<TIcon = NativeImage> = {
  isVisible(): boolean;
  setThumbarButtons(buttons: TaskbarButton<TIcon>[]): boolean;
  setProgressBar(progress: number, options?: { mode: ProgressBarMode }): void;
  on(event: "show", listener: () => void): unknown;
};

export type TaskbarUpdaterDeps<TIcon = NativeImage> = {
  icons: TaskbarIcons<TIcon> | null;
  sendRemoteCommand(command: string): void;
  progressEnabled(): boolean;
};

const PROGRESS_STEPS = 200;

export function progressBarFrame(state: PlayerState): { value: number; mode: ProgressBarMode } {
  const mode: ProgressBarMode = state.trackState === VideoState.Playing ? "normal" : "paused";
  const duration = state.videoDetails?.durationSeconds ?? 0;
  if (!state.videoDetails || !(duration > 0)) return { value: -1, mode };
  const fraction = Math.min(1, Math.max(0, state.videoProgress / duration));
  return { value: Math.round(fraction * PROGRESS_STEPS) / PROGRESS_STEPS, mode };
}

export function createTaskbarUpdater<TIcon = NativeImage>(deps: TaskbarUpdaterDeps<TIcon>) {
  let window: TaskbarWindow<TIcon> | null = null;
  let appliedButtons: string | null = null;
  let appliedProgress: string | null = null;
  let lastState: PlayerState | null = null;

  const buttons = (hasVideo: boolean, isPlaying: boolean, icons: TaskbarIcons<TIcon>): TaskbarButton<TIcon>[] => {
    const flags: Electron.ThumbarButton["flags"] = hasVideo ? [] : ["disabled"];
    return [
      { tooltip: "Previous", icon: icons.previous, flags, click: () => deps.sendRemoteCommand("previous") },
      { tooltip: "Play/Pause", icon: isPlaying ? icons.pause : icons.play, flags, click: () => deps.sendRemoteCommand("playPause") },
      { tooltip: "Next", icon: icons.next, flags, click: () => deps.sendRemoteCommand("next") },
    ];
  };

  const update = (target: TaskbarWindow<TIcon> | null, state: PlayerState) => {
    lastState = state;
    if (!target) return;
    if (target !== window) {
      window = target;
      appliedButtons = null;
      appliedProgress = null;
      target.on("show", () => {
        if (window === target && lastState) {
          appliedProgress = null;
          update(target, lastState);
        }
      });
    }

    const hasVideo = !!state.videoDetails;
    const isPlaying = state.trackState === VideoState.Playing;
    const icons = deps.icons;
    if (icons && target.isVisible()) {
      const key = `${hasVideo}:${isPlaying}`;
      if (key !== appliedButtons) {
        stallTasks.timeSync("taskbar setThumbarButtons", () => target.setThumbarButtons(buttons(hasVideo, isPlaying, icons)));
        appliedButtons = key;
      }
    }

    if (deps.progressEnabled() && target.isVisible()) {
      const frame = progressBarFrame(state);
      const key = `${frame.value}:${frame.mode}`;
      if (key !== appliedProgress) {
        stallTasks.timeSync("taskbar setProgressBar", () => target.setProgressBar(frame.value, { mode: frame.mode }));
        appliedProgress = key;
      }
    }
  };

  const clearProgress = () => {
    if (window?.isVisible()) {
      stallTasks.timeSync("taskbar setProgressBar", () => window?.setProgressBar(-1));
    }
    appliedProgress = null;
  };

  return { update, clearProgress };
}

export function setupTaskbarFeatures(deps: TaskbarDeps): void {
  const { store, getMainWindow, sendRemoteCommand, getControlsIconPath } = deps;

  const icons: TaskbarIcons | null =
    process.platform === "win32"
      ? {
          previous: nativeImage.createFromPath(getControlsIconPath("play-previous-button.png")),
          play: nativeImage.createFromPath(getControlsIconPath("play-button.png")),
          pause: nativeImage.createFromPath(getControlsIconPath("pause-button.png")),
          next: nativeImage.createFromPath(getControlsIconPath("play-next-button.png")),
        }
      : null;

  let isProgressInTaskbar = store.get("playback").progressInTaskbar;
  const updater = createTaskbarUpdater({ icons, sendRemoteCommand, progressEnabled: () => isProgressInTaskbar });

  updater.update(getMainWindow(), playerStateStore.getState());
  playerStateStore.addEventListener((state) => updater.update(getMainWindow(), state));

  store.onDidChange("playback", (newValue) => {
    const isEnabled = newValue?.progressInTaskbar === true;
    if (isEnabled === isProgressInTaskbar) return;
    isProgressInTaskbar = isEnabled;
    if (!isEnabled) updater.clearProgress();
    else updater.update(getMainWindow(), playerStateStore.getState());
  });
}
