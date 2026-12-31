import { RepeatMode, type PlayerQueue, type PlayerQueueItem, type Thumbnail } from "~shared/addons/sdk";
import type { ProjectedQueue } from "~shared/queue-projection";

type RawThumbnail = { url: string; width?: unknown; height?: unknown };

export type QueueItemPayload = Omit<PlayerQueueItem, "thumbnails" | "counterparts"> & {
  thumbnails: RawThumbnail[];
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
  thumbnail?: { thumbnails: RawThumbnail[] } | null;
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

function transformRepeatMode(repeatMode: string | null | undefined): RepeatMode {
  switch (repeatMode) {
    case "NONE":
      return RepeatMode.None;
    case "ALL":
      return RepeatMode.All;
    case "ONE":
      return RepeatMode.One;
    case null:
    case undefined:
    default:
      return RepeatMode.Unknown;
  }
}

function parseThumbnails(value: unknown): Thumbnail[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const mapped: Thumbnail[] = [];
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) return undefined;
    const entry: unknown = value[index];
    if (!isRecord(entry) || typeof entry.url !== "string") return undefined;
    if (typeof entry.width === "number" && Number.isFinite(entry.width) && typeof entry.height === "number" && Number.isFinite(entry.height)) {
      mapped.push({ url: entry.url, width: entry.width, height: entry.height });
    }
  }
  return mapped;
}

function validateThumbnails(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || !isThumbnail(value[index])) return false;
  }
  return true;
}

function parseQueueEntry(value: unknown, ancestors: Set<Record<string, unknown>> | null): PlayerQueueItem | undefined {
  if (!isRecord(value) || ancestors?.has(value)) return undefined;
  if (typeof value.title !== "string" || typeof value.author !== "string" || typeof value.duration !== "string" || typeof value.videoId !== "string") {
    return undefined;
  }
  if (typeof value.selected !== "boolean") return undefined;
  const thumbnails = parseThumbnails(value.thumbnails);
  if (thumbnails === undefined) return undefined;

  const rawCounterparts = value.counterparts;
  let counterparts: PlayerQueueItem[] | null;
  if (rawCounterparts === null) {
    counterparts = null;
  } else {
    if (!Array.isArray(rawCounterparts)) return undefined;
    const seen = ancestors ?? new Set<Record<string, unknown>>();
    seen.add(value);
    counterparts = [];
    for (let index = 0; index < rawCounterparts.length; index++) {
      if (!(index in rawCounterparts)) {
        seen.delete(value);
        return undefined;
      }
      const parsed = parseQueueEntry(rawCounterparts[index], seen);
      if (parsed === undefined) {
        seen.delete(value);
        return undefined;
      }
      counterparts.push(parsed);
    }
    seen.delete(value);
  }

  return {
    title: value.title,
    author: value.author,
    duration: value.duration,
    videoId: value.videoId,
    selected: value.selected,
    thumbnails,
    counterparts,
  };
}

function parseEntryList(value: unknown): { items: (PlayerQueueItem | null)[]; selectedIndex: number } | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: (PlayerQueueItem | null)[] = Array.from({ length: value.length });
  let selectedIndex = -1;
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) return undefined;
    const entry: unknown = value[index];
    if (entry === null) {
      items[index] = null;
      continue;
    }
    const parsed = parseQueueEntry(entry, null);
    if (parsed === undefined) return undefined;
    items[index] = parsed;
    if (selectedIndex === -1 && parsed.selected) selectedIndex = index;
  }
  return { items, selectedIndex };
}

function isQueueEntry(value: unknown, ancestors: Set<Record<string, unknown>> | null): boolean {
  if (!isRecord(value) || ancestors?.has(value)) return false;
  if (typeof value.title !== "string" || typeof value.author !== "string" || typeof value.duration !== "string" || typeof value.videoId !== "string") {
    return false;
  }
  if (typeof value.selected !== "boolean" || !validateThumbnails(value.thumbnails)) return false;
  const counterparts = value.counterparts;
  if (counterparts === null) return true;
  if (!Array.isArray(counterparts)) return false;
  const seen = ancestors ?? new Set<Record<string, unknown>>();
  seen.add(value);
  for (let index = 0; index < counterparts.length; index++) {
    if (!(index in counterparts) || !isQueueEntry(counterparts[index], seen)) {
      seen.delete(value);
      return false;
    }
  }
  seen.delete(value);
  return true;
}

function isEntryList(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) return false;
    const item: unknown = value[index];
    if (item !== null && !isQueueEntry(item, null)) return false;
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

export function parseQueuePayload(value: unknown): PlayerQueue | null | undefined {
  if (value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.autoplay !== "boolean" ||
    typeof value.isGenerating !== "boolean" ||
    typeof value.isInfinite !== "boolean" ||
    typeof value.repeatMode !== "string"
  ) {
    return undefined;
  }
  const items = parseEntryList(value.items);
  if (items === undefined) return undefined;
  const automix = parseEntryList(value.automixItems);
  if (automix === undefined) return undefined;
  return {
    items: items.items,
    automixItems: automix.items,
    autoplay: value.autoplay,
    isGenerating: value.isGenerating,
    isInfinite: value.isInfinite,
    repeatMode: transformRepeatMode(value.repeatMode),
    selectedItemIndex: items.selectedIndex,
  };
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
  return isEntryList(value.items) && isEntryList(value.automixItems);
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
