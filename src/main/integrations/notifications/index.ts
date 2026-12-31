import { Notification, type NotificationConstructorOptions, nativeImage } from "electron";
import { playerStateStore, playerEvents, type Thumbnail, type VideoDetails, VideoState } from "../../player-state-store";
import type { Integration } from "../integration";
import { launchPauseArmedFor } from "../../playback/launch-pause";
import { mainFetch } from "../../net-fetch";
import log from "electron-log";

export const THUMBNAIL_FETCH_TIMEOUT_MS = 5_000;
export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function getLowestResThumbnail(thumbnails: Thumbnail[]): string | null {
  let currentWidth = 1024;
  let currentHeight = 1024;
  let url: string | null = null;
  for (const thumbnail of thumbnails) {
    if (thumbnail.width < currentWidth && thumbnail.height < currentHeight && thumbnail.width > 100 && thumbnail.height > 100) {
      currentWidth = thumbnail.width;
      currentHeight = thumbnail.height;
      url = thumbnail.url;
    }
  }
  return url;
}

function parseImageMime(contentType: string | null): string | null {
  const normalized = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalized === "") return "image/jpeg";
  return ALLOWED_IMAGE_MIME.has(normalized) ? normalized : null;
}

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Buffer | null> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      await response.body?.cancel().catch((error: unknown) => log.debug("Notification thumbnail stream cancel failed", error));
      return null;
    }
  }
  if (!response.body) {
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.byteLength <= maxBytes ? buffer : null;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    for (let result = await reader.read(); !result.done; result = await reader.read()) {
      totalBytes += result.value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch((error: unknown) => log.debug("Notification thumbnail stream cancel failed", error));
        return null;
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, totalBytes);
}

export async function fetchThumbnailBuffer(url: string | null): Promise<{ mime: string; bytes: Buffer } | null> {
  if (url === null) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;

  const response = await mainFetch(parsed.toString(), { signal: AbortSignal.timeout(THUMBNAIL_FETCH_TIMEOUT_MS) });
  if (!response.ok) {
    await response.body?.cancel().catch((error: unknown) => log.debug("Notification thumbnail stream cancel failed", error));
    return null;
  }
  const mime = parseImageMime(response.headers.get("content-type"));
  if (mime === null) {
    await response.body?.cancel().catch((error: unknown) => log.debug("Notification thumbnail stream cancel failed", error));
    return null;
  }
  const bytes = await readBoundedBytes(response, MAX_THUMBNAIL_BYTES);
  if (bytes === null || bytes.byteLength === 0) return null;
  return { mime, bytes };
}

export async function fetchThumbnailDataUrl(url: string | null): Promise<string | null> {
  const thumbnail = await fetchThumbnailBuffer(url);
  if (thumbnail === null) return null;
  return `data:${thumbnail.mime};base64,${thumbnail.bytes.toString("base64")}`;
}

export class NowPlayingNotifications implements Integration {
  private isEnabled = false;
  private lastDetails: VideoDetails | null = null;
  private notificationGeneration = 0;
  private closeTimers = new Set<ReturnType<typeof setTimeout>>();

  private displayNotification(videoDetails: VideoDetails, iconBytes: Buffer | null): void {
    const notificationData: NotificationConstructorOptions = {
      title: videoDetails.title,
      body: videoDetails.author,
      silent: true,
      urgency: "low",
    };

    if (iconBytes !== null) {
      notificationData.icon = nativeImage.createFromBuffer(iconBytes);
    }

    const notification = new Notification(notificationData);
    notification.show();
    const timer = setTimeout(() => {
      this.closeTimers.delete(timer);
      notification.close();
    }, 5 * 1000);
    this.closeTimers.add(timer);
  }

  private evaluate = (): void => {
    try {
      this.showIfNewTrack();
    } catch (error) {
      log.error("Now playing notification failed", error);
    }
  };

  private showIfNewTrack(): void {
    if (!this.isEnabled) {
      return;
    }

    const state = playerStateStore.getState();
    const details = state.videoDetails;
    if (details && state.trackState === VideoState.Playing) {
      if (this.lastDetails?.id === details.id) {
        return;
      }
      if (launchPauseArmedFor() === details.id) {
        return;
      }

      this.lastDetails = details;
      const generation = ++this.notificationGeneration;
      const thumbnailUrl = details.thumbnails.length > 0 ? getLowestResThumbnail(details.thumbnails) : null;

      if (thumbnailUrl !== null) {
        void fetchThumbnailBuffer(thumbnailUrl)
          .catch((error: unknown) => {
            log.debug("Notification thumbnail fetch failed", error);
            return null;
          })
          .then((thumbnail) => {
            if (!this.isEnabled || generation !== this.notificationGeneration) return;
            this.displayNotification(details, thumbnail?.bytes ?? null);
          })
          .catch((error: unknown) => log.error("Now playing notification failed", error));
      } else {
        this.displayNotification(details, null);
      }
    }
  }

  public provide(): void {
    throw new Error("Method not implemented.");
  }

  public enable(): void {
    if (!this.isEnabled) {
      playerEvents.on("trackChanged", this.evaluate);
      playerEvents.on("playStateChanged", this.evaluate);
      this.isEnabled = true;
    }
  }

  public disable(): void {
    if (this.isEnabled) {
      playerEvents.off("trackChanged", this.evaluate);
      playerEvents.off("playStateChanged", this.evaluate);
      this.isEnabled = false;
      this.notificationGeneration++;
      for (const timer of this.closeTimers) clearTimeout(timer);
      this.closeTimers.clear();
    }
  }
}
