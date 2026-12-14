import { RepeatMode } from "../../../player-state-store";

const errorCodes = new Set([
  "INVALID_VOLUME",
  "INVALID_REPEAT_MODE",
  "INVALID_SEEK_POSITION",
  "INVALID_QUEUE_INDEX",
  "INVALID_CHANGE_REQUEST",
  "UNAUTHENTICATED",
  "AUTHORIZATION_DISABLED",
  "AUTHORIZATION_INVALID",
  "AUTHORIZATION_TIME_OUT",
  "AUTHORIZATION_DENIED",
  "AUTHORIZATION_TOO_MANY",
  "YOUTUBE_MUSIC_UNVAILABLE",
  "YOUTUBE_MUSIC_TIME_OUT",
]);

export class CompanionApiError extends Error {
  override name = "CompanionApiError";
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class InvalidVolumeError extends CompanionApiError {
  override name = "InvalidVolumeError";
  constructor(volume: number) {
    super("INVALID_VOLUME", `Volume '${volume}' is invalid`, 400);
  }
}

export class InvalidRepeatModeError extends CompanionApiError {
  override name = "InvalidRepeatModeError";
  constructor(mode: RepeatMode) {
    super("INVALID_REPEAT_MODE", `Repeat mode '${mode}' cannot be set`, 400);
  }
}

export class InvalidPositionError extends CompanionApiError {
  override name = "InvalidPositionError";
  constructor(position: number) {
    super("INVALID_SEEK_POSITION", `Seek position '${position}' is invalid`, 400);
  }
}

export class InvalidQueueIndexError extends CompanionApiError {
  override name = "InvalidQueueIndexError";
  constructor(index: number) {
    super("INVALID_QUEUE_INDEX", `'${index}' is an invalid queue index for the current queue`, 400);
  }
}

export class InvalidChangeVideoRequestError extends CompanionApiError {
  override name = "InvalidChangeVideoRequestError";
  constructor() {
    super("INVALID_CHANGE_REQUEST", "'videoId', 'playlistId', or both must be provided", 400);
  }
}

export class UnauthenticatedError extends CompanionApiError {
  override name = "UnauthenticatedError";
  constructor() {
    super("UNAUTHENTICATED", "Authentication not provided or invalid", 401);
  }
}

export class AuthorizationDisabledError extends CompanionApiError {
  override name = "AuthorizationDisabledError";
  constructor() {
    super("AUTHORIZATION_DISABLED", "Authorization requests are disabled", 403);
  }
}

export class AuthorizationInvalidError extends CompanionApiError {
  override name = "AuthorizationInvalidError";
  constructor() {
    super("AUTHORIZATION_INVALID", "Authorization invalid", 400);
  }
}

export class AuthorizationTimeOutError extends CompanionApiError {
  override name = "AuthorizationTimeOutError";
  constructor() {
    super("AUTHORIZATION_TIME_OUT", "Authorization timed out", 504);
  }
}

export class AuthorizationDeniedError extends CompanionApiError {
  override name = "AuthorizationDeniedError";
  constructor() {
    super("AUTHORIZATION_DENIED", "Authorization request denied", 403);
  }
}

export class AuthorizationTooManyError extends CompanionApiError {
  override name = "AuthorizationTooManyError";
  constructor() {
    super("AUTHORIZATION_TOO_MANY", "Too many authorization requests currently active", 503);
  }
}

export class YouTubeMusicUnavailableError extends CompanionApiError {
  override name = "YouTubeMusicUnavailableError";
  constructor() {
    super("YOUTUBE_MUSIC_UNVAILABLE", "YouTube Music is currently unvailable", 503);
  }
}

export class YouTubeMusicTimeOutError extends CompanionApiError {
  override name = "YouTubeMusicTimeOutError";
  constructor() {
    super("YOUTUBE_MUSIC_TIME_OUT", "Response from YouTube Music took too long", 504);
  }
}

export function isDefinedAPIError(error: unknown): error is CompanionApiError {
  return error instanceof Error && "code" in error && typeof error.code === "string" && errorCodes.has(error.code);
}
