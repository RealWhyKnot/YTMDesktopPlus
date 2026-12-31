import { VideoState, type PlayerEventMap, type PlayerEventName, type PlayerQueue, type PlayerState } from "~shared/addons/sdk";

export const SEEK_JUMP_SECONDS = 1.5;

export function queuesEqual(left: PlayerQueue | null, right: PlayerQueue | null): boolean {
  if (left === right) return true;
  if (left === null || right === null) return false;
  if (
    left.selectedItemIndex !== right.selectedItemIndex ||
    left.repeatMode !== right.repeatMode ||
    left.automixItems.length !== right.automixItems.length ||
    left.items.length !== right.items.length
  ) {
    return false;
  }
  for (let index = 0; index < left.items.length; index++) {
    const leftId = left.items[index]?.videoId ?? "";
    const rightId = right.items[index]?.videoId ?? "";
    if (leftId !== rightId) return false;
  }
  return true;
}

export function createPlayerEventDeriver(emit: <K extends PlayerEventName>(event: K, payload: PlayerEventMap[K]) => void): {
  next(state: PlayerState): void;
} {
  let previous: PlayerState | null = null;

  return {
    next(state) {
      const prev = previous;
      previous = state;
      if (!prev) return;

      const previousId = prev.videoDetails?.id ?? null;
      const currentId = state.videoDetails?.id ?? null;
      const isTrackSwitched = previousId !== currentId;

      if (isTrackSwitched) {
        emit("trackChanged", { current: state.videoDetails, previous: prev.videoDetails, playlistId: state.playlistId });
      }
      if (prev.trackState !== state.trackState) {
        emit("playStateChanged", { playing: state.trackState === VideoState.Playing, trackState: state.trackState });
      }
      if (prev.volume !== state.volume || prev.muted !== state.muted) {
        emit("volumeChanged", { volume: state.volume, muted: state.muted });
      }
      if (!isTrackSwitched) {
        const delta = state.videoProgress - prev.videoProgress;
        if (delta < 0 || delta > SEEK_JUMP_SECONDS) {
          emit("seeked", { fromSeconds: prev.videoProgress, toSeconds: state.videoProgress });
        }
      }
      if (prev.adPlaying !== state.adPlaying) {
        emit("adStateChanged", { adPlaying: state.adPlaying });
      }
      if (prev.queue !== state.queue && !queuesEqual(prev.queue, state.queue)) {
        emit("queueChanged", { queue: state.queue });
      }
      const previousLike = prev.videoDetails?.likeStatus;
      const currentLike = state.videoDetails?.likeStatus;
      if (!isTrackSwitched && previousLike !== undefined && currentLike !== undefined && previousLike !== currentLike) {
        emit("likeChanged", { likeStatus: currentLike, videoId: currentId });
      }
      const previousRepeat = prev.queue?.repeatMode;
      const currentRepeat = state.queue?.repeatMode;
      if (previousRepeat !== undefined && currentRepeat !== undefined && previousRepeat !== currentRepeat) {
        emit("repeatModeChanged", { repeatMode: currentRepeat });
      }
    },
  };
}
