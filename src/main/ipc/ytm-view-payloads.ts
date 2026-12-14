import type { ProjectedQueue } from "~shared/queue-projection";
import type { PlayerQueueItem } from "~shared/addons/sdk";

type Thumbnail = { url: string; width?: unknown; height?: unknown };

export type QueueItemPayload = Omit<PlayerQueueItem, "thumbnails" | "counterparts"> & {
  thumbnails: Thumbnail[];
  counterparts: QueueItemPayload[] | null;
};

export type QueuePayload = Omit<ProjectedQueue, "items" | "automixItems"> & {
  items: (QueueItemPayload | null)[];
  automixItems: (QueueItemPayload | null)[];
};

export type VideoDetailsPayload = {
  videoId: string;
  title?: string | null;
  author?: string | null;
  channelId?: string | null;
  lengthSeconds?: string | null;
  musicVideoType?: string | null;
  isLive?: unknown;
  album?: string | null;
  thumbnail?: { thumbnails: Thumbnail[] } | null;
};

export type AlbumPayload = { id?: string | null; text?: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptional(value: unknown, type: "string" | "boolean" | "number"): boolean {
  return value === undefined || value === null || typeof value === type;
}

function isThumbnail(value: unknown): boolean {
  return isRecord(value) && typeof value.url === "string";
}

function everyDense(items: unknown[], check: (item: unknown) => boolean): boolean {
  for (let index = 0; index < items.length; index++) {
    if (!(index in items) || !check(items[index])) return false;
  }
  return true;
}

function isQueueEntry(value: unknown, ancestors: Set<Record<string, unknown>>): boolean {
  if (!isRecord(value) || ancestors.has(value)) return false;
  if (typeof value.title !== "string" || typeof value.author !== "string" || typeof value.duration !== "string" || typeof value.videoId !== "string") {
    return false;
  }
  if (typeof value.selected !== "boolean" || !Array.isArray(value.thumbnails) || !everyDense(value.thumbnails, isThumbnail)) return false;
  const counterparts = value.counterparts;
  if (counterparts === null) return true;
  if (!Array.isArray(counterparts)) return false;
  ancestors.add(value);
  let isValid = true;
  for (let index = 0; index < counterparts.length; index++) {
    if (!(index in counterparts) || !isQueueEntry(counterparts[index], ancestors)) {
      isValid = false;
      break;
    }
  }
  ancestors.delete(value);
  return isValid;
}

function isEntryList(value: unknown, ancestors: Set<Record<string, unknown>>): boolean {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) return false;
    const item: unknown = value[index];
    if (item !== null && !isQueueEntry(item, ancestors)) return false;
  }
  return true;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isOptionalString(value: unknown): value is string | null | undefined {
  return isOptional(value, "string");
}

export function isOptionalNumber(value: unknown): value is number | null | undefined {
  return isOptional(value, "number");
}

export function isOptionalBoolean(value: unknown): value is boolean | null | undefined {
  return isOptional(value, "boolean");
}

export function isVideoDetailsPayload(value: unknown): value is VideoDetailsPayload {
  if (!isRecord(value) || typeof value.videoId !== "string") return false;
  for (const key of ["title", "author", "channelId", "lengthSeconds", "musicVideoType", "album"]) {
    if (!isOptional(value[key], "string")) return false;
  }
  const thumbnail = value.thumbnail;
  if (thumbnail === undefined || thumbnail === null) return true;
  return isRecord(thumbnail) && Array.isArray(thumbnail.thumbnails) && thumbnail.thumbnails.every(isThumbnail);
}

export function isAlbumPayload(value: unknown): value is AlbumPayload | null | undefined {
  if (value === undefined || value === null) return true;
  return isRecord(value) && isOptional(value.id, "string") && isOptional(value.text, "string");
}

export function isQueuePayload(value: unknown): value is QueuePayload | null {
  if (value === null) return true;
  if (
    !isRecord(value) ||
    typeof value.autoplay !== "boolean" ||
    typeof value.isGenerating !== "boolean" ||
    typeof value.isInfinite !== "boolean" ||
    typeof value.repeatMode !== "string"
  ) {
    return false;
  }
  const ancestors = new Set<Record<string, unknown>>();
  return isEntryList(value.items, ancestors) && isEntryList(value.automixItems, ancestors);
}

export function isStoreStatePayload(likeStatus: unknown, volume: unknown, muted: unknown, adPlaying: unknown): boolean {
  return isOptionalString(likeStatus) && isOptionalNumber(volume) && isOptionalBoolean(muted) && isOptionalBoolean(adPlaying);
}

export function createPayloadRejectLog(warn: (message: string) => void) {
  const reported = new Set<string>();
  return (channel: string) => {
    if (reported.has(channel)) return;
    reported.add(channel);
    warn(`Dropped a malformed ${channel} message from the YTM view`);
  };
}
