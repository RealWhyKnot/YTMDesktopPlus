import { transformPlayerState, transformPlayerStateWithoutQueue } from "./player-state";
import { type WebContents, BrowserWindow, ipcMain } from "electron";
import log from "electron-log";
import crypto from "crypto";
import path from "node:path";

import { isRecord } from "~shared/unknown";
import { type MemoryStoreSchema, type StoreSchema } from "~shared/store/schema";
import { MemoryStore } from "../../../../memory-store";
import type { ConfigStore } from "../../../../store/cached-conf";
import { playerStateStore, type PlayerState, RepeatMode } from "../../../../player-state-store";
import {
  clearFailedAuth,
  createAuthToken,
  getIsTemporaryAuthCodeValidAndRemove,
  getTemporaryAuthCode,
  isAuthLockedOut,
  isAuthValid,
  isAuthValidMiddleware,
  rateLimitKey,
  recordFailedAuth,
} from "../../api-shared/auth";
import { senderFrameIsMainAt, senderIsView, type SenderEvent } from "../../../../ipc/sender-guards";
import { YTM_ORIGIN } from "../../../../ytm-navigation";
import { createAppWindow, loadWindowEntry } from "../../../../windows/window-factory";
import { parseCommandRequestBody, parseRequestCodeBody, parseRequestTokenBody, type APIV1CommandRequestBodyType } from "../../api-shared/schemas";
import {
  AuthorizationDeniedError,
  AuthorizationDisabledError,
  AuthorizationInvalidError,
  AuthorizationTimeOutError,
  AuthorizationTooManyError,
  InvalidPositionError,
  InvalidQueueIndexError,
  InvalidRepeatModeError,
  InvalidChangeVideoRequestError,
  InvalidVolumeError,
  UnauthenticatedError,
  YouTubeMusicTimeOutError,
  YouTubeMusicUnavailableError,
} from "../../api-shared/errors";
import type { CompanionReply, CompanionRequest, CompanionRouterRegistrar } from "../../server-runtime";

declare const ALL_WINDOWS_VITE_DEV_SERVER_URL: string;

export type CompanionYtmView = { webContents: Pick<WebContents, "send"> };

export type CompanionServerAPIv1Options = {
  prefix: string;
  getStore: () => ConfigStore<StoreSchema>;
  getMemoryStore: () => MemoryStore<MemoryStoreSchema>;
  getYtmView: () => CompanionYtmView | null;
};

type Playlist = {
  id: string;
  title: string;
};

const PLAYLIST_ID_MAX_LENGTH = 256;
const PLAYLIST_TITLE_MAX_LENGTH = 1024;

const isPlaylistId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= PLAYLIST_ID_MAX_LENGTH;

const toObservedPlaylist = (value: unknown): Playlist | null => {
  if (!isRecord(value)) return null;
  const { id, title } = value;
  if (!isPlaylistId(id) || typeof title !== "string" || title.length > PLAYLIST_TITLE_MAX_LENGTH) return null;
  return { id, title };
};

const authorizationWindows: BrowserWindow[] = [];
const pendingAuthorizations = new Set<() => void>();

const cancelPendingAuthorizations = () => {
  for (const cancel of [...pendingAuthorizations]) {
    cancel();
  }
};

export function registerCompanionAPIv1(router: CompanionRouterRegistrar, options: CompanionServerAPIv1Options): void {
  const prefix = options.prefix;
  const authWindowEnabledListener = (key: string, value: unknown) => {
    if (key === "companionServerAuthWindowEnabled" && !value) {
      cancelPendingAuthorizations();
    }
  };
  options.getMemoryStore().onStateChanged(authWindowEnabledListener);
  router.onPreClose(() => {
    options.getMemoryStore().removeOnStateChanged(authWindowEnabledListener);
    cancelPendingAuthorizations();
  });

  const requireAuth = async (request: CompanionRequest, reply: CompanionReply) => {
    let isAllowed = false;
    await isAuthValidMiddleware(options.getStore(), request, reply, () => {
      isAllowed = true;
    });
    return isAllowed;
  };

  const sendCommand = (commandRequest: APIV1CommandRequestBodyType) => {
    const ytmView = options.getYtmView();
    if (!ytmView) return;
    switch (commandRequest.command) {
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
      case "toggleDislike": {
        ytmView.webContents.send("remoteControl:execute", commandRequest.command);
        break;
      }
      case "setVolume": {
        const volume = commandRequest.data;
        if (Number.isNaN(volume) || volume < 0 || volume > 100) {
          throw new InvalidVolumeError(volume);
        }
        ytmView.webContents.send("remoteControl:execute", "setVolume", volume);
        break;
      }
      case "seekTo": {
        const position = commandRequest.data;
        const seekTarget = playerStateStore.getState().videoDetails;
        if (!seekTarget || Number.isNaN(position) || position < 0 || position > seekTarget.durationSeconds) {
          throw new InvalidPositionError(position);
        }
        ytmView.webContents.send("remoteControl:execute", "seekTo", position);
        break;
      }
      case "changeVideo": {
        const { videoId, playlistId } = commandRequest.data;
        if (videoId == null && playlistId == null) {
          throw new InvalidChangeVideoRequestError();
        }
        ytmView.webContents.send("remoteControl:execute", "navigate", {
          watchEndpoint: {
            videoId,
            playlistId,
          },
        });
        break;
      }
      case "repeatMode": {
        const repeatMode = commandRequest.data;
        switch (repeatMode) {
          case RepeatMode.None:
            ytmView.webContents.send("remoteControl:execute", "repeatMode", "NONE");
            break;
          case RepeatMode.All:
            ytmView.webContents.send("remoteControl:execute", "repeatMode", "ALL");
            break;
          case RepeatMode.One:
            ytmView.webContents.send("remoteControl:execute", "repeatMode", "ONE");
            break;
          case RepeatMode.Unknown:
          default:
            throw new InvalidRepeatModeError(repeatMode);
        }
        break;
      }
      case "playQueueIndex": {
        const index = commandRequest.data;
        const queue = playerStateStore.getState().queue;
        const queueLength = queue ? queue.items.length + queue.automixItems.length : 0;
        if (!Number.isInteger(index) || index < 0 || index >= queueLength) {
          throw new InvalidQueueIndexError(index);
        }
        ytmView.webContents.send("remoteControl:execute", "playQueueIndex", index);
        break;
      }
    }
  };

  router.addRoute({
    method: "POST",
    path: `${prefix}/auth/requestcode`,
    rateLimit: { max: 5, timeWindow: 60 * 1000 },
    handler: async (request, reply) => {
      const body = parseRequestCodeBody(request.body);
      if (body === null) {
        reply.code(400).send({ statusCode: 400, error: "Bad Request", message: "Invalid request body" });
        return;
      }
      const isCompanionAuthWindowEnabled = Boolean(options.getMemoryStore().get("companionServerAuthWindowEnabled"));
      if (!isCompanionAuthWindowEnabled) {
        throw new AuthorizationDisabledError();
      }

      const code = await getTemporaryAuthCode(body.appId, body.appVersion, body.appName);
      if (code) {
        reply.send({ code });
      } else {
        throw new AuthorizationTimeOutError();
      }
    },
  });

  router.addRoute({
    method: "POST",
    path: `${prefix}/auth/request`,
    rateLimit: { max: 5, timeWindow: 60 * 1000 },
    handler: async (request, reply) => {
      const body = parseRequestTokenBody(request.body);
      if (body === null) {
        reply.code(400).send({ statusCode: 400, error: "Bad Request", message: "Invalid request body" });
        return;
      }
      const isCompanionAuthWindowEnabled = Boolean(options.getMemoryStore().get("companionServerAuthWindowEnabled"));

      if (authorizationWindows.length >= 5) {
        throw new AuthorizationTooManyError();
      }
      if (!isCompanionAuthWindowEnabled) {
        throw new AuthorizationDisabledError();
      }

      const authData = getIsTemporaryAuthCodeValidAndRemove(body.appId, body.code);
      if (!authData) {
        throw new AuthorizationInvalidError();
      }

      const requestId = crypto.randomUUID();
      const detailsChannel = `companionAuthorization:details:${requestId}`;
      const authorizationState = { isClosed: false };

      const authorizationWindow = createAppWindow({
        width: 640,
        height: 480,
        minimizable: false,
        maximizable: false,
        resizable: false,
        webPreferences: {
          preload: path.join(__dirname, `../renderer/windows/authorize-companion/preload.cjs`),
          additionalArguments: [requestId],
          devTools: options.getStore().get("developer").enableDevTools,
        },
      });
      loadWindowEntry(authorizationWindow, "authorize-companion", ALL_WINDOWS_VITE_DEV_SERVER_URL);
      authorizationWindow.show();
      authorizationWindow.flashFrame(true);

      authorizationWindows.push(authorizationWindow);

      try {
        ipcMain.handle(detailsChannel, (event) => {
          if (!senderIsView(authorizationWindow, event.sender)) return null;
          return { appName: authData.appName, code: body.code };
        });

        if (process.env.NODE_ENV === "development" && !process.env.YTMD_TEST) {
          authorizationWindow.webContents.openDevTools({ mode: "detach" });
        }

        let promiseResolve: (value: boolean | PromiseLike<boolean>) => void;
        let promiseInterval: ReturnType<typeof setInterval>;

        const resultListener = (event: Electron.IpcMainEvent, isAuthorized: boolean) => {
          if (!senderIsView(authorizationWindow, event.sender)) return;
          clearInterval(promiseInterval);
          promiseResolve(isAuthorized && options.getMemoryStore().get("companionServerAuthWindowEnabled") === true);
        };

        const endUnapproved = (reason: string) => {
          clearInterval(promiseInterval);
          log.info(`Companion authorization ended without approval: ${reason}`);
          promiseResolve(false);
        };

        const cancel = () => endUnapproved("authorization turned off");

        const closeListener = (event: Electron.IpcMainEvent | null) => {
          if (event && !senderIsView(authorizationWindow, event.sender)) return;
          endUnapproved(event ? "prompt closed" : "window closed");
        };

        const startTime = Date.now();
        const isAuthorized = await new Promise<boolean>((resolve) => {
          promiseResolve = resolve;
          promiseInterval = setInterval(() => {
            if (request.socket.destroyed) {
              endUnapproved("client disconnected");
            } else if (Date.now() - startTime > 30 * 1000) {
              endUnapproved("timed out");
            }
          }, 250);

          ipcMain.on(`companionAuthorization:result:${requestId}`, resultListener);
          ipcMain.on(`companionWindow:close:${requestId}`, closeListener);
          authorizationWindow.once("closed", () => {
            authorizationState.isClosed = true;
            closeListener(null);
          });
          pendingAuthorizations.add(cancel);
        });
        pendingAuthorizations.delete(cancel);

        if (!authorizationState.isClosed) {
          authorizationWindow.removeAllListeners();
          authorizationWindow.close();
        }
        ipcMain.removeListener(`companionAuthorization:result:${requestId}`, resultListener);
        ipcMain.removeListener(`companionWindow:close:${requestId}`, closeListener);

        if (isAuthorized) {
          const token = await createAuthToken(options.getStore(), authData.appId, authData.appVersion, authData.appName);
          clearFailedAuth(request.ip);
          reply.send({ token });
          options.getMemoryStore().set("companionServerAuthWindowEnabled", false);
        } else {
          throw new AuthorizationDeniedError();
        }
      } finally {
        ipcMain.removeHandler(detailsChannel);
        const index = authorizationWindows.indexOf(authorizationWindow);
        if (index > -1) {
          authorizationWindows.splice(index, 1);
        }
      }
    },
  });

  router.addRoute({
    method: "GET",
    path: `${prefix}/playlists`,
    rateLimit: {
      max: 1,
      timeWindow: 5 * 1000,
      keyGenerator: (request) => rateLimitKey(options.getStore(), request),
    },
    preHandler: requireAuth,
    handler: async (_request, reply) => {
      const ytmView = options.getYtmView();
      if (!ytmView) {
        throw new YouTubeMusicUnavailableError();
      }
      const playlists = await new Promise<Playlist[]>((resolve, reject) => {
        const requestId = crypto.randomUUID();
        const responseChannel = `ytmView:getPlaylists:response:${requestId}`;
        const timeout = setTimeout(() => {
          ipcMain.removeListener(responseChannel, playlistsResponseListener);
          reject(new YouTubeMusicTimeOutError());
        }, 30 * 1000);

        const playlistsResponseListener = (event: Electron.IpcMainEvent, items: Playlist[]) => {
          if (event.sender !== ytmView.webContents) return;
          clearTimeout(timeout);
          ipcMain.removeListener(responseChannel, playlistsResponseListener);
          resolve(items);
        };
        ipcMain.on(responseChannel, playlistsResponseListener);
        ytmView.webContents.send("ytmView:getPlaylists", requestId);
      });

      reply.send(playlists);
    },
  });

  router.addRoute({
    method: "GET",
    path: `${prefix}/state`,
    rateLimit: {
      max: 1,
      timeWindow: 5 * 1000,
      keyGenerator: (request) => rateLimitKey(options.getStore(), request),
    },
    preHandler: requireAuth,
    handler: (_request, reply) => {
      reply.send(transformPlayerState(playerStateStore.getState()));
    },
  });

  router.addRoute({
    method: "POST",
    path: `${prefix}/command`,
    rateLimit: {
      max: 2,
      timeWindow: 1000,
      keyGenerator: (request) => rateLimitKey(options.getStore(), request),
    },
    preHandler: requireAuth,
    handler: (request, reply) => {
      const body = parseCommandRequestBody(request.body);
      if (body === null) {
        reply.code(400).send({ statusCode: 400, error: "Bad Request", message: "Invalid request body" });
        return;
      }
      sendCommand(body);
      reply.code(204).send();
    },
  });

  const realtimeNamespace = router.io.of(`${prefix}/realtime`);
  const slimSockets = new Map<string, { emit(event: string, payload: unknown): unknown; lastQueue: PlayerState["queue"] | undefined }>();
  const slimRoom = "slim-state";

  realtimeNamespace.on("connection", (socket) => {
    if (socket.handshake.auth.slimState !== true) return;
    void Promise.resolve(socket.join(slimRoom)).catch((error: unknown) => log.warn("Companion slim room join failed", error));
    slimSockets.set(socket.id, { emit: (event, payload) => socket.emit(event, payload), lastQueue: undefined });
    socket.on("disconnect", () => {
      slimSockets.delete(socket.id);
    });
  });

  realtimeNamespace.use((socket, next) => {
    const address = socket.handshake.address;
    if (isAuthLockedOut(address)) {
      next(new UnauthenticatedError());
      return;
    }

    const token: unknown = socket.handshake.auth.token;
    void isAuthValid(options.getStore(), typeof token === "string" ? token : undefined)
      .then(([isValidSession, tokenId]) => {
        if (isValidSession) {
          const socketData: unknown = socket.data;
          if (!isRecord(socketData)) throw new TypeError("Companion socket metadata is unavailable");
          socketData.tokenId = tokenId;
          next();
        } else {
          recordFailedAuth(address);
          next(new UnauthenticatedError());
        }
      })
      .catch((error: unknown) => {
        next(error instanceof Error ? error : new Error(String(error)));
      });
  });

  const stateStoreListener = (state: PlayerState) => {
    const socketCount = realtimeNamespace.sockets.size;
    if (socketCount === 0) return;
    if (slimSockets.size === 0) {
      realtimeNamespace.emit("state-update", transformPlayerState(state));
      return;
    }
    let fullPayload: ReturnType<typeof transformPlayerState> | undefined;
    let slimPayload: ReturnType<typeof transformPlayerStateWithoutQueue> | undefined;
    if (socketCount > slimSockets.size) {
      fullPayload = transformPlayerState(state);
      realtimeNamespace.except(slimRoom).emit("state-update", fullPayload);
    }
    for (const entry of slimSockets.values()) {
      if (entry.lastQueue !== state.queue) {
        entry.lastQueue = state.queue;
        fullPayload ??= transformPlayerState(state);
        entry.emit("state-update", fullPayload);
      } else {
        slimPayload ??= transformPlayerStateWithoutQueue(state);
        entry.emit("state-update", slimPayload);
      }
    }
  };
  playerStateStore.addEventListener(stateStoreListener);

  const isYtmViewPage = (event: SenderEvent) => senderIsView(options.getYtmView(), event.sender) && senderFrameIsMainAt(event, [YTM_ORIGIN]);

  const createPlaylistObservedListener = (event: Electron.IpcMainEvent, value: unknown) => {
    if (!isYtmViewPage(event)) return;
    if (realtimeNamespace.sockets.size === 0) return;
    const playlist = toObservedPlaylist(value);
    if (!playlist) return;
    realtimeNamespace.emit("playlist-created", playlist);
  };
  ipcMain.on("ytmView:createPlaylistObserved", createPlaylistObservedListener);

  const deletePlaylistObservedListener = (event: Electron.IpcMainEvent, playlistId: unknown) => {
    if (!isYtmViewPage(event) || !isPlaylistId(playlistId)) return;
    if (realtimeNamespace.sockets.size === 0) return;
    realtimeNamespace.emit("playlist-deleted", playlistId);
  };
  ipcMain.on("ytmView:deletePlaylistObserved", deletePlaylistObservedListener);

  router.onClose(() => {
    slimSockets.clear();
    playerStateStore.removeEventListener(stateStoreListener);
    ipcMain.off("ytmView:createPlaylistObserved", createPlaylistObservedListener);
    ipcMain.off("ytmView:deletePlaylistObserved", deletePlaylistObservedListener);
  });
}
