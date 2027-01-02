import { createYtmContentsView, destroyYtmView, detachYtmView } from "../windows/ytm-view-lifecycle";
import { isWindowShown } from "../windows/visibility-trim";
import { app, dialog, Menu, type WebContentsView } from "electron";
import log from "electron-log";
import path from "path";

import { stallTasks } from "../stall-watch";

import { injectYtmExperimentFlags, isTestRun } from "../test-seams";

import { cancelCue, providePlaybackView } from "../playback";
import { playerStateStore } from "../player-state-store";

import { classifyYtmNavigation, isPremiumRequiredRedirect } from "../ytm-navigation";

import { createCrashLimiter, createLoadRetry } from "./view-recovery";

import type { MainContext } from "../index";

const YTM_HOME_URL = "https://music.youtube.com/";
const UNSTARTED_PLAYER_STATE = -1;

const crashLimiter = createCrashLimiter();

function clearLoadTimeout(context: MainContext): void {
  if (context.ytmViewLoadTimeout !== null) clearTimeout(context.ytmViewLoadTimeout);
  context.ytmViewLoadTimeout = null;
}

function armLoadTimeout(context: MainContext): void {
  clearLoadTimeout(context);
  context.ytmViewLoadTimeout = setTimeout(() => {
    context.ytmViewLoadTimeout = null;
    context.memoryStore.set("ytmViewLoadTimedout", true);
  }, 30 * 1000);
}

function retireYtmView(context: MainContext, view: WebContentsView): void {
  if (context.mainWindow) detachYtmView(context.mainWindow, view);
  clearLoadTimeout(context);
  cancelCue();
  playerStateStore.updateVideoState(UNSTARTED_PLAYER_STATE);
}

export function replaceYtmView(context: MainContext): void {
  const view = context.ytmView;
  if (view === null) return;
  retireYtmView(context, view);
  destroyYtmView(view);
  context.ytmView = null;
  context.createYTMView();
}

function recoverCrashedView(context: MainContext, view: WebContentsView): void {
  if (context.isApplicationQuitting || context.ytmView !== view) return;
  if (crashLimiter.canRecover()) {
    replaceYtmView(context);
    return;
  }
  log.error("YTM view keeps crashing, waiting for a manual retry");
  retireYtmView(context, view);
  context.memoryStore.set("ytmViewLoadingStatus", "YouTube Music keeps crashing");
  context.memoryStore.set("ytmViewLoadingError", true);
  context.memoryStore.set("ytmViewLoading", true);
}

export function createYtmView(context: MainContext): void {
  context.memoryStore.set("ytmViewUnresponsive", false);
  context.memoryStore.set("ytmViewLoadTimedout", false);
  context.memoryStore.set("ytmViewLoading", true);
  context.memoryStore.set("ytmViewLoadingError", false);
  context.memoryStore.set("ytmViewLoadingStatus", "Initializing...");

  const view = stallTasks.timeSync("BrowserView create", () =>
    createYtmContentsView({
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        partition: app.isPackaged ? "persist:ytmview" : "persist:ytmview-dev",
        preload: path.join(__dirname, `../renderer/windows/ytmview/preload.cjs`),

        autoplayPolicy: "no-user-gesture-required",

        backgroundThrottling: false,
        v8CacheOptions: "bypassHeatCheck",
        spellcheck: false,
        enableWebSQL: false,
        navigateOnDragDrop: false,
        plugins: false,
        devTools: context.store.get("developer").enableDevTools,
        additionalArguments: isTestRun() ? ["--ytmd-test"] : [],
      },
    })
  );
  const { mainWindow } = context;
  view.setVisible(mainWindow !== null && !mainWindow.isDestroyed() && isWindowShown(mainWindow));
  context.ytmView = view;
  context.companionServer.provide(context.store, context.memoryStore, context.ytmView);
  context.ratioVolume.provide(context.ytmView);
  context.nonStop.provide(context.ytmView);
  context.adBlocker.provideView(context.ytmView);
  providePlaybackView(() => context.ytmView);

  context.ytmView.webContents.setMaxListeners(64);
  injectYtmExperimentFlags(context.ytmView.webContents);

  context.ytmView.webContents.on("will-navigate", (event) => {
    const navigation = classifyYtmNavigation(event.url);
    if (navigation !== "allow") {
      event.preventDefault();
      log.info(`Blocking YTM View navigation to ${event.url}`);

      if (navigation === "openExternal") context.openExternalFromYtmView(event.url);
    }
  });
  context.ytmView.webContents.on("will-redirect", (event) => {
    if (classifyYtmNavigation(event.url) !== "allow") {
      event.preventDefault();
      log.info(`Blocking YTM View redirect to ${event.url}`);
    }

    if (isPremiumRequiredRedirect(event.url)) {
      void context
        .requireYtmView()
        .webContents.loadURL(
          "https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin%3Faction_handle_signin%3Dtrue%26app%3Ddesktop%26next%3Dhttps%253A%252F%252Fmusic.youtube.com%252F"
        )
        .catch((error: unknown) => log.warn("createYtmView failed", error));
    }
  });
  context.ytmView.webContents.on("did-navigate", () => {
    const zoom = context.store.get("appearance").zoom;
    if (zoom > 0) {
      const targetZoom = zoom / 100;
      const currentZoom = view.webContents.getZoomFactor();
      if (Math.abs(currentZoom - targetZoom) > 0.001) {
        view.webContents.setZoomFactor(targetZoom);
      }
    }
    context.ytmViewNavigated();
  });
  context.ytmView.webContents.on("did-navigate-in-page", context.ytmViewNavigated);
  context.ytmView.webContents.on("enter-html-full-screen", () => {
    if (context.mainWindow) {
      context.mainWindow.setFullScreen(true);
    }
  });
  context.ytmView.webContents.on("leave-html-full-screen", () => {
    if (context.mainWindow) {
      context.mainWindow.setFullScreen(false);
    }
  });
  context.ytmView.webContents.on("render-process-gone", (_event, details) => {
    log.warn(`YTM view process ended: ${details.reason} (${details.exitCode})`);
    context.saveState();
    setImmediate(() => recoverCrashedView(context, view));
  });
  context.ytmView.webContents.on("page-title-updated", (_event, title) => {
    if (context.mainWindow) {
      context.mainWindow.setTitle(`${title} | YTMDesktop+`);
    }
  });
  context.ytmView.webContents.on("context-menu", (_event, params) => {
    if (context.store.get("developer").enableDevTools) {
      Menu.buildFromTemplate([
        {
          label: "YouTube Music Desktop",
          type: "normal",
          enabled: false,
        },
        {
          type: "separator",
        },
        {
          label: "Open Developer Tools",
          type: "normal",
          click: () => {
            if (context.ytmView) {
              context.ytmView.webContents.openDevTools({
                mode: "detach",
              });
            }
          },
        },
      ]).popup({
        window: context.mainWindow ?? undefined,
        x: params.x,
        y: params.y,
        sourceType: params.menuSourceType,
      });
    }
  });
  context.ytmView.webContents.on("will-prevent-unload", (event) => {
    if (context.mainWindow) {
      if (!context.isApplicationQuitting) {
        if (context.requireYtmView().webContents.getURL().startsWith("https://music.youtube.com/")) {
          const choice = stallTasks.timeSync("dialog showMessageBoxSync", () =>
            dialog.showMessageBoxSync(context.requireMainWindow(), {
              type: "question",
              buttons: ["Leave", "Stay"],
              title: "Navigation",
              message: "YouTube Music is preventing navigation. Do you want to leave or stay?",
              defaultId: 0,
              cancelId: 1,
            })
          );

          if (choice !== 0) {
            return;
          }
        }
      }
    }

    event.preventDefault();
  });
  context.ytmView.webContents.on("unresponsive", () => {
    context.memoryStore.set("ytmViewUnresponsive", true);
  });
  context.ytmView.webContents.on("responsive", () => {
    context.memoryStore.set("ytmViewUnresponsive", false);
  });

  context.ytmView.webContents.setWindowOpenHandler((details) => {
    context.openExternalFromYtmView(details.url);

    return {
      action: "deny",
    };
  });

  const loadRetry = createLoadRetry((url) => {
    if (context.isApplicationQuitting || context.ytmView !== view || context.memoryStore.get("ytmViewLoading") !== true) return;
    log.info("Trying the YouTube Music load again");
    context.memoryStore.set("ytmViewLoadingError", false);
    context.memoryStore.set("ytmViewLoadTimedout", false);
    armLoadTimeout(context);
    void view.webContents.loadURL(url).catch((error: unknown) => log.debug("YTM view retry did not load", error));
  });
  context.ytmView.webContents.once("destroyed", loadRetry.cancel);

  context.ytmView.webContents.on("did-start-loading", () => {
    loadRetry.cancel();
    context.memoryStore.set("ytmViewLoadingStatus", "Loading YouTube Music...");
  });

  context.ytmView.webContents.on("did-stop-loading", () => {
    if (!context.memoryStore.get("ytmViewLoadingError")) {
      context.memoryStore.set("ytmViewLoadingStatus", "Loaded YouTube Music");
    }
  });

  context.ytmView.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedUrl, isMainFrame) => {
    if (isMainFrame) {
      clearLoadTimeout(context);

      log.warn(`YTM view failed to load: ${errorDescription} (${errorCode})`);
      context.memoryStore.set("ytmViewLoadingError", true);
      context.memoryStore.set("ytmViewLoadingStatus", `Failed to load YouTube Music: ${errorDescription} (${errorCode})`);

      if (context.memoryStore.get("ytmViewLoading") !== true) return;
      const retryDelay = loadRetry.schedule(errorCode, validatedUrl || YTM_HOME_URL);
      if (retryDelay !== null) log.info(`Trying YouTube Music again in ${retryDelay / 1000}s`);
    }
  });

  context.memoryStore.set("ytmViewLoadingStatus", "Initialized");

  let isNavigateDefault = true;

  const isContinueWhereYouLeftOff: boolean = context.store.get("playback").continueWhereYouLeftOff;
  if (isContinueWhereYouLeftOff) {
    const lastUrl: string = context.store.get("state").lastUrl;
    if (lastUrl) {
      if (lastUrl.startsWith("https://music.youtube.com/")) {
        void context.ytmView.webContents.loadURL(lastUrl).catch((error: unknown) => log.warn("createYtmView failed", error));
        isNavigateDefault = false;
      }
    }
  }

  if (isNavigateDefault) {
    void context.ytmView.webContents.loadURL(YTM_HOME_URL).catch((error: unknown) => log.warn("createYtmView failed", error));
    if (context.store.get("state").lastUrl !== YTM_HOME_URL) {
      context.store.set("state.lastUrl", YTM_HOME_URL);
    }
  }

  armLoadTimeout(context);
}
