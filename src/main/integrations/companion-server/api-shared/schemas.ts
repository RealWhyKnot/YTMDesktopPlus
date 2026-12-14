import { RepeatMode } from "../../../player-state-store";
import { isRecord } from "~shared/unknown";

export type APIV1CommandRequestBodyType =
  | { command: "playPause" }
  | { command: "play" }
  | { command: "pause" }
  | { command: "volumeUp" }
  | { command: "volumeDown" }
  | { command: "setVolume"; data: number }
  | { command: "mute" }
  | { command: "unmute" }
  | { command: "seekTo"; data: number }
  | { command: "next" }
  | { command: "previous" }
  | { command: "repeatMode"; data: RepeatMode }
  | { command: "shuffle" }
  | { command: "playQueueIndex"; data: number }
  | { command: "changeVideo"; data: { videoId?: string; playlistId?: string } }
  | { command: "toggleLike" }
  | { command: "toggleDislike" };

export type APIV1RequestCodeBodyType = {
  appId: string;
  appName: string;
  appVersion: string;
};

export type APIV1RequestTokenBodyType = {
  appId: string;
  code: string;
};

const APP_ID_PATTERN = /^[a-z0-9_-]{2,32}$/;
const APP_NAME_PATTERN = /^[\w\W]{2,48}$/;
const APP_VERSION_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
const AUTH_CODE_PATTERN = /^[0-9]{4}$/;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isRepeatMode(value: unknown): value is RepeatMode {
  return value === RepeatMode.Unknown || value === RepeatMode.None || value === RepeatMode.All || value === RepeatMode.One;
}

export function parseCommandRequestBody(value: unknown): APIV1CommandRequestBodyType | null {
  if (!isRecord(value) || typeof value.command !== "string") return null;
  const { command, data } = value;
  switch (command) {
    case "playPause":
    case "play":
    case "pause":
    case "volumeUp":
    case "volumeDown":
    case "mute":
    case "unmute":
    case "next":
    case "previous":
    case "shuffle":
    case "toggleLike":
    case "toggleDislike":
      return { command };
    case "setVolume":
      return isFiniteNumber(data) && data >= 0 && data <= 100 ? { command, data } : null;
    case "seekTo":
      return isFiniteNumber(data) && data >= 0 ? { command, data } : null;
    case "playQueueIndex":
      return isFiniteNumber(data) && data >= 0 ? { command, data } : null;
    case "repeatMode":
      return isRepeatMode(data) ? { command, data } : null;
    case "changeVideo": {
      if (!isRecord(data)) return null;
      if (data.videoId !== undefined && typeof data.videoId !== "string") return null;
      if (data.playlistId !== undefined && typeof data.playlistId !== "string") return null;
      return {
        command,
        data: {
          ...(data.videoId !== undefined ? { videoId: data.videoId } : {}),
          ...(data.playlistId !== undefined ? { playlistId: data.playlistId } : {}),
        },
      };
    }
    default:
      return null;
  }
}

export function parseRequestCodeBody(value: unknown): APIV1RequestCodeBodyType | null {
  if (!isRecord(value)) return null;
  const { appId, appName, appVersion } = value;
  if (typeof appId !== "string" || !APP_ID_PATTERN.test(appId)) return null;
  if (typeof appName !== "string" || !APP_NAME_PATTERN.test(appName)) return null;
  if (typeof appVersion !== "string" || !APP_VERSION_PATTERN.test(appVersion)) return null;
  return { appId, appName, appVersion };
}

export function parseRequestTokenBody(value: unknown): APIV1RequestTokenBodyType | null {
  if (!isRecord(value)) return null;
  const { appId, code } = value;
  if (typeof appId !== "string" || !APP_ID_PATTERN.test(appId)) return null;
  if (typeof code !== "string" || !AUTH_CODE_PATTERN.test(code)) return null;
  return { appId, code };
}
