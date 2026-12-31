import { EventEmitter } from "events";
import { readIntegerPrefix } from "~shared/integer-prefix";
import log from "electron-log";
import {
  LikeStatus,
  RepeatMode,
  VideoState,
  VideoType,
  type PlayerQueue,
  type PlayerQueueItem,
  type PlayerState,
  type Thumbnail,
  type VideoDetails,
} from "~shared/addons/sdk";

import { parseQueuePayload, type QueuePayload, type VideoDetailsPayload } from "../ipc/ytm-view-payloads";
import { createPlayerEventDeriver } from "./derived-events";

export { LikeStatus, RepeatMode, VideoState, VideoType };
export type { PlayerQueue, PlayerQueueItem, PlayerState, Thumbnail, VideoDetails };

const YTMVideoState = {
  Unstarted: -1,
  [-1]: "Unstarted",
  Ended: 0,
  [0]: "Ended",
  Playing: 1,
  [1]: "Playing",
  Paused: 2,
  [2]: "Paused",
  Buffering: 3,
  [3]: "Buffering",
  VideoCued: 5,
  [5]: "VideoCued",
} as const;

function mapYTMThumbnails(thumbnails: readonly { url: string; width?: unknown; height?: unknown }[]): Thumbnail[] {
  const mapped: Thumbnail[] = [];
  for (const thumbnail of thumbnails) {
    if (
      typeof thumbnail.width !== "number" ||
      !Number.isFinite(thumbnail.width) ||
      typeof thumbnail.height !== "number" ||
      !Number.isFinite(thumbnail.height)
    ) {
      continue;
    }
    mapped.push({
      url: thumbnail.url,
      width: thumbnail.width,
      height: thumbnail.height,
    });
  }
  return mapped;
}

function thumbnailsEqual(left: readonly Thumbnail[], right: readonly Thumbnail[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) {
    const a = left[index];
    const b = right[index];
    if (a?.url !== b?.url || a?.width !== b?.width || a?.height !== b?.height) return false;
  }
  return true;
}

function queueItemEqual(left: PlayerQueueItem | null | undefined, right: PlayerQueueItem | null | undefined): boolean {
  if (left === right) return true;
  if (left === null || left === undefined || right === null || right === undefined) return false;
  if (
    left.videoId !== right.videoId ||
    left.title !== right.title ||
    left.author !== right.author ||
    left.duration !== right.duration ||
    left.selected !== right.selected ||
    !thumbnailsEqual(left.thumbnails, right.thumbnails)
  ) {
    return false;
  }
  const leftCounterparts = left.counterparts;
  const rightCounterparts = right.counterparts;
  if (leftCounterparts === rightCounterparts) return true;
  if (leftCounterparts === null || rightCounterparts === null) return false;
  if (leftCounterparts.length !== rightCounterparts.length) return false;
  for (let index = 0; index < leftCounterparts.length; index++) {
    if (!queueItemEqual(leftCounterparts[index], rightCounterparts[index])) return false;
  }
  return true;
}

function queueItemsEqual(left: readonly (PlayerQueueItem | null)[], right: readonly (PlayerQueueItem | null)[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) {
    if (!queueItemEqual(left[index], right[index])) return false;
  }
  return true;
}

function queuesFullyEqual(left: PlayerQueue | null, right: PlayerQueue | null): boolean {
  if (left === right) return true;
  if (left === null || right === null) return false;
  return (
    left.autoplay === right.autoplay &&
    left.isGenerating === right.isGenerating &&
    left.isInfinite === right.isInfinite &&
    left.repeatMode === right.repeatMode &&
    left.selectedItemIndex === right.selectedItemIndex &&
    queueItemsEqual(left.items, right.items) &&
    queueItemsEqual(left.automixItems, right.automixItems)
  );
}

function transformLikeStatus(likeStatus: string | null | undefined) {
  switch (likeStatus) {
    case "DISLIKE": {
      return LikeStatus.Dislike;
    }

    case "INDIFFERENT": {
      return LikeStatus.Indifferent;
    }

    case "LIKE": {
      return LikeStatus.Like;
    }

    case null:
    case undefined:
    default: {
      return LikeStatus.Unknown;
    }
  }
}

function transformVideoType(videoType: string | null | undefined) {
  switch (videoType) {
    case "MUSIC_VIDEO_TYPE_ATV": {
      return VideoType.MusicAudio;
    }

    case "MUSIC_VIDEO_TYPE_OMV":
    case "MUSIC_VIDEO_TYPE_UGC": {
      return VideoType.MusicVideo;
    }

    case "MUSIC_VIDEO_TYPE_PRIVATELY_OWNED_TRACK": {
      return VideoType.MusicUploaded;
    }

    case "MUSIC_VIDEO_TYPE_PODCAST_EPISODE": {
      return VideoType.PodcastEpisode;
    }

    case null:
    case undefined:
    default: {
      return VideoType.Unknown;
    }
  }
}

class PlayerStateStore {
  private videoProgress = 0;
  private state: VideoState = -1;
  private videoDetails: VideoDetails | null = null;
  private playlistId: string | null | undefined = null;
  private queue: PlayerQueue | null = null;
  private volume = 0;
  private isMuted = false;
  private isAdPlaying = false;
  private hasFullMetadata = false;
  private eventEmitter = new EventEmitter();

  constructor() {
    this.eventEmitter.setMaxListeners(100);
    this.eventEmitter.on("error", (error) => {
      log.error("PlayerStateStore EventEmitter threw an error", error);
    });
  }

  public getState(): PlayerState {
    return {
      videoDetails: this.videoDetails,
      playlistId: this.playlistId,
      trackState: this.state,
      queue: this.queue,
      videoProgress: this.videoProgress,
      volume: this.volume,
      muted: this.isMuted,
      adPlaying: this.isAdPlaying,
      hasFullMetadata: this.hasFullMetadata,
    };
  }

  public getQueue() {
    return this.queue;
  }

  public getPlaylistId() {
    return this.playlistId;
  }

  public updateVideoProgress(progress: number) {
    if (this.videoProgress === progress) return;
    this.videoProgress = progress;
    this.eventEmitter.emit("stateChanged", this.getState());
  }

  public updateVideoState(state: number) {
    let nextState: VideoState;
    switch (state) {
      case YTMVideoState.Paused: {
        nextState = VideoState.Paused;
        break;
      }

      case YTMVideoState.Playing: {
        nextState = VideoState.Playing;
        break;
      }

      case YTMVideoState.Buffering: {
        nextState = VideoState.Buffering;
        break;
      }

      default: {
        nextState = VideoState.Unknown;
        break;
      }
    }
    if (this.state === nextState) return;
    this.state = nextState;
    this.eventEmitter.emit("stateChanged", this.getState());
  }

  public updateVideoDetails(
    videoDetails: VideoDetailsPayload,
    playlistId: string | null | undefined,
    album: { id?: string | null; text?: string | null } | null,
    likeStatus: string | null | undefined,
    hasFullMetadata: boolean
  ) {
    this.videoDetails = {
      author: videoDetails.author ?? "",
      channelId: videoDetails.channelId ?? "",
      title: videoDetails.title ?? "",
      album: album?.text ?? null,
      albumId: album?.id ?? null,
      likeStatus: transformLikeStatus(likeStatus),
      thumbnails: videoDetails.thumbnail ? mapYTMThumbnails(videoDetails.thumbnail.thumbnails) : [],
      durationSeconds: readIntegerPrefix(String(videoDetails.lengthSeconds)),
      id: videoDetails.videoId,
      videoType: transformVideoType(videoDetails.musicVideoType),
      isLive: !!videoDetails.isLive,
    };
    this.playlistId = playlistId;
    this.hasFullMetadata = hasFullMetadata;
    this.eventEmitter.emit("stateChanged", this.getState());
  }

  public updateQueue(queue: QueuePayload | null) {
    const nextQueue = parseQueuePayload(queue);
    if (nextQueue === undefined) return;
    if (queuesFullyEqual(this.queue, nextQueue)) return;
    this.queue = nextQueue;
    this.eventEmitter.emit("stateChanged", this.getState());
  }

  public updateParsedQueue(queue: PlayerQueue | null) {
    if (queuesFullyEqual(this.queue, queue)) return;
    this.queue = queue;
    this.eventEmitter.emit("stateChanged", this.getState());
  }

  public updateFromStore(
    likeStatus: string | null | undefined,
    volume: number | null | undefined,
    isMuted: boolean | null | undefined,
    isAdPlaying: boolean | null | undefined
  ) {
    let hasChanged = false;
    if (this.videoDetails) {
      const nextLikeStatus = transformLikeStatus(likeStatus);
      if (nextLikeStatus !== this.videoDetails.likeStatus) {
        this.videoDetails = { ...this.videoDetails, likeStatus: nextLikeStatus };
        hasChanged = true;
      }
    }
    const isNextAdPlaying = isAdPlaying === true;
    if (this.isAdPlaying !== isNextAdPlaying) {
      this.isAdPlaying = isNextAdPlaying;
      hasChanged = true;
    }
    const isNextMuted = isMuted === true;
    if (this.isMuted !== isNextMuted) {
      this.isMuted = isNextMuted;
      hasChanged = true;
    }
    if (typeof volume === "number" && volume >= 0 && this.volume !== volume) {
      this.volume = volume;
      hasChanged = true;
    }
    if (!hasChanged) return;

    this.eventEmitter.emit("stateChanged", this.getState());
  }

  public addEventListener(listener: (state: PlayerState) => void) {
    this.eventEmitter.addListener("stateChanged", listener);
  }

  public removeEventListener(listener: (state: PlayerState) => void) {
    this.eventEmitter.removeListener("stateChanged", listener);
  }
}

const playerStateStore = new PlayerStateStore();

export const playerEvents = new EventEmitter();
playerEvents.setMaxListeners(100);
{
  const deriver = createPlayerEventDeriver((event, payload) => playerEvents.emit(event, payload));
  playerStateStore.addEventListener((state) => deriver.next(state));
}

export { playerStateStore };
