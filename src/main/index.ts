import { app, WebContentsView, BrowserWindow, crashReporter, ipcMain, Menu, type MenuItemConstructorOptions, protocol, shell } from "electron";
import log from "electron-log";
import path from "path";
import { handleSquirrelStartup } from "./startup/squirrel";

import { MemoryStore } from "./memory-store";
import { AddonManager } from "./addons/manager";
import { BUNDLED_ADDONS } from "../addons/bundled";
import { playerStateStore } from "./player-state-store";
import { setLogOutputEnabled, setupLogging } from "./logging";
import { instrumentIpc, stallTasks, watchMainThreadStalls } from "./stall-watch";
import { type MemoryStoreSchema } from "../shared/store/schema";

import { CompanionServer } from "./integrations/companion-server";
import { watchCompanionAuthWindow } from "./integrations/companion-server/auth-window-timer";
import { DiscordPresence } from "./integrations/discord-presence";
import { LastFM } from "./integrations/last-fm";
import { NowPlayingNotifications } from "./integrations/notifications";
import { VolumeRatio } from "./integrations/volume-ratio";
import { NonStop } from "./integrations/nonstop";
import { AdBlocker } from "./integrations/ad-blocker";
import { ListenAlong } from "./integrations/listen-along";
import { initializeTestSeams } from "./test-seams";
import { migrateLegacyProfile } from "./profile-migration";
import { sendPlaybackCommand } from "./playback";
import { createLaunchPause } from "./playback/launch-pause";
import { canOpenExternally } from "./ytm-navigation";
import { ThemeManager } from "./themes/manager";

import { createAppStore } from "./store/create-store";
import { createStoreBroadcaster } from "./windows/broadcast";
import { createShortcutRegistrar } from "./shortcuts";
import { createTrayController } from "./tray";
import { type IntegrationRegistration } from "./integrations/lifecycle";
import { MEDIA_SCHEME, MEDIA_SCHEME_PRIVILEGES } from "./media/media-host";
import { showSettingsWindow } from "./startup/settings-window";
import { createYtmView } from "./startup/ytm-view";
import { openMainWindow } from "./startup/main-window";
import { createAddonHost } from "./startup/addon-host";
import { installErrorHandler } from "./startup/errors";
import { watchSettings } from "./startup/settings-sync";
import { installUpdateEvents } from "./startup/update-events";
import { createUpdateScheduler } from "./startup/update-scheduler";
import { initializeProtocol } from "./startup/protocol";
import { installLifecycle } from "./startup/lifecycle";
import { configureElectronStartup, configureLibuvThreadpool } from "./startup/electron-tuning";
import { createIntegrationRegistrations } from "./startup/integrations";
import { createResumePoint } from "./startup/resume-point";

function createMainContext() {
  return {
    get sendRemoteCommand() {
      return sendRemoteCommand;
    },
    get getControlsIconPath() {
      return getControlsIconPath;
    },
    get nowPlayingNotifications() {
      return nowPlayingNotifications;
    },
    get lastFMScrobbler() {
      return lastFMScrobbler;
    },
    get isAppLaunchUpdateCheck() {
      return isAppLaunchUpdateCheck;
    },
    set isAppLaunchUpdateCheck(isValue: typeof isAppLaunchUpdateCheck) {
      if (!isValue) {
        settleLaunchUpdateCheck();
      } else {
        isAppLaunchUpdateCheck = true;
      }
    },
    waitForLaunchUpdateCheckSettled(onSettled: () => void) {
      if (!isAppLaunchUpdateCheck) {
        onSettled();
        return () => undefined;
      }
      launchUpdateWaiters.add(onSettled);
      return () => {
        launchUpdateWaiters.delete(onSettled);
      };
    },
    get createMainWindow() {
      return createMainWindow;
    },
    get mainWindow() {
      return mainWindow;
    },
    set mainWindow(value: typeof mainWindow) {
      mainWindow = value;
    },
    get settingsWindow() {
      return settingsWindow;
    },
    set settingsWindow(value: typeof settingsWindow) {
      settingsWindow = value;
    },
    get getIconPath() {
      return getIconPath;
    },
    get isDarwin() {
      return isDarwin;
    },
    get store() {
      return store;
    },
    get sendSettingsWindowStateIpc() {
      return sendSettingsWindowStateIpc;
    },
    get isApplicationQuitting() {
      return isApplicationQuitting;
    },
    set isApplicationQuitting(isValue: typeof isApplicationQuitting) {
      isApplicationQuitting = isValue;
    },
    get requireSettingsWindow() {
      return requireSettingsWindow;
    },
    get allWindowsViteDevServerUrl() {
      return ALL_WINDOWS_VITE_DEV_SERVER_URL;
    },
    get memoryStore() {
      return memoryStore;
    },
    get ytmView() {
      return ytmView;
    },
    set ytmView(value: typeof ytmView) {
      ytmView = value;
    },
    get companionServer() {
      return companionServer;
    },
    get ratioVolume() {
      return ratioVolume;
    },
    get nonStop() {
      return nonStop;
    },
    get adBlocker() {
      return adBlocker;
    },
    get openExternalFromYtmView() {
      return openExternalFromYtmView;
    },
    get requireYtmView() {
      return requireYtmView;
    },
    get ytmViewNavigated() {
      return ytmViewNavigated;
    },
    get saveState() {
      return saveState;
    },
    get createYTMView() {
      return createYTMView;
    },
    get requireMainWindow() {
      return requireMainWindow;
    },
    get ytmViewLoadTimeout() {
      return ytmViewLoadTimeout;
    },
    set ytmViewLoadTimeout(value: typeof ytmViewLoadTimeout) {
      ytmViewLoadTimeout = value;
    },
    get sendMainWindowStateIpc() {
      return sendMainWindowStateIpc;
    },
    get trayController() {
      return trayController;
    },
    get ytmViewIntegrationScripts() {
      return ytmViewIntegrationScripts;
    },
    get isAddonManagerCreated() {
      return isAddonManagerCreated;
    },
    set isAddonManagerCreated(isValue: typeof isAddonManagerCreated) {
      isAddonManagerCreated = isValue;
    },
    get addonManager() {
      return addonManager;
    },
    get discordPresence() {
      return discordPresence;
    },
    get deepLinks() {
      return deepLinks;
    },
    get themeManager() {
      return themeManager;
    },
    set themeManager(value: typeof themeManager) {
      themeManager = value;
    },
    get isApplicationExited() {
      return isApplicationExited;
    },
    set isApplicationExited(isValue: typeof isApplicationExited) {
      isApplicationExited = isValue;
    },
    get stateSaverInterval() {
      return stateSaverInterval;
    },
    set stateSaverInterval(value: typeof stateSaverInterval) {
      stateSaverInterval = value;
    },
    get clearUpdateCheckTimers() {
      return clearUpdateCheckTimers;
    },
    get createOrShowSettingsWindow() {
      return createOrShowSettingsWindow;
    },
    get isYtmdDevTools() {
      return isYtmdDevTools;
    },
    get isRemoteProbeActive() {
      return isRemoteProbeActive;
    },
    get resumePoint() {
      return resumePoint;
    },
    get launchPause() {
      return launchPause;
    },
    get listenAlong() {
      return listenAlong;
    },
    get isAppUpdateAvailable() {
      return isAppUpdateAvailable;
    },
    set isAppUpdateAvailable(isValue: typeof isAppUpdateAvailable) {
      isAppUpdateAvailable = isValue;
    },
    get isAppUpdateDownloaded() {
      return isAppUpdateDownloaded;
    },
    set isAppUpdateDownloaded(isValue: typeof isAppUpdateDownloaded) {
      isAppUpdateDownloaded = isValue;
    },
    get requireThemeManager() {
      return requireThemeManager;
    },
    get broadcastToWindows() {
      return broadcastToWindows;
    },
    get isAppliedStartOnBoot() {
      return isAppliedStartOnBoot;
    },
    set isAppliedStartOnBoot(isValue: typeof isAppliedStartOnBoot) {
      isAppliedStartOnBoot = isValue;
    },
    get integrationRegistrations() {
      return integrationRegistrations;
    },
    get applyDebugLogging() {
      return applyDebugLogging;
    },
    get updatesSupported() {
      return updatesSupported;
    },
    get applyUpdateFeed() {
      return applyUpdateFeed;
    },
    get isChannelSwitchInstall() {
      return isChannelSwitchInstall;
    },
    set isChannelSwitchInstall(isValue: typeof isChannelSwitchInstall) {
      isChannelSwitchInstall = isValue;
    },
    get registerShortcuts() {
      return registerShortcuts;
    },
  };
}
export type MainContext = ReturnType<typeof createMainContext>;
const mainContext = createMainContext();

declare const ALL_WINDOWS_VITE_DEV_SERVER_URL: string;

declare const isYtmdDisableUpdates: boolean;
declare const isYtmdLocalBuild: boolean;
declare const isYtmdDevTools: boolean;

const isRemoteProbeActive = isYtmdDevTools && process.env.YTMD_REMOTE_PROBE === "1";

const assetFolder = path.join(process.env.NODE_ENV === "development" ? path.join(app.getAppPath(), "src/assets") : process.resourcesPath);
const isDarwin = process.platform === "darwin";

let isApplicationExited = false;
let isApplicationQuitting = false;
let isAppUpdateAvailable = false;
let isAppUpdateDownloaded = false;
let isAppLaunchUpdateCheck = true;
const launchUpdateWaiters = new Set<() => void>();

function settleLaunchUpdateCheck(): void {
  if (!isAppLaunchUpdateCheck) return;
  isAppLaunchUpdateCheck = false;
  for (const waiter of launchUpdateWaiters) waiter();
  launchUpdateWaiters.clear();
}

let stateSaverInterval: NodeJS.Timeout | null = null;
let ytmViewLoadTimeout: NodeJS.Timeout | null = null;
let isAddonManagerCreated = false;
let isChannelSwitchInstall = false;
let isAppliedStartOnBoot: boolean | undefined;

let mainWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let ytmView: WebContentsView | null = null;
let themeManager: ThemeManager | null = null;

let companionServer!: CompanionServer;
let discordPresence!: DiscordPresence;
let lastFMScrobbler!: LastFM;
let listenAlong!: ListenAlong;
let nowPlayingNotifications!: NowPlayingNotifications;
let ratioVolume!: VolumeRatio;
let nonStop!: NonStop;
let adBlocker!: AdBlocker;
let ytmViewIntegrationScripts!: Map<string, Map<string, string>>;
let deepLinks!: ReturnType<typeof initializeProtocol>;
let memoryStore!: MemoryStore<MemoryStoreSchema>;
let broadcastToWindows!: ReturnType<typeof createStoreBroadcaster>;
let launchPause!: ReturnType<typeof createLaunchPause>;
let updateScheduler!: ReturnType<typeof createUpdateScheduler>;
let store!: ReturnType<typeof createAppStore>;
let resumePoint!: ReturnType<typeof createResumePoint>;
let addonManager!: AddonManager;
let integrationRegistrations!: IntegrationRegistration[];
let registerShortcuts!: ReturnType<typeof createShortcutRegistrar>;
let trayController!: ReturnType<typeof createTrayController>;

function clearUpdateCheckTimers(): void {
  updateScheduler.clearTimers();
}

function updatesSupported(): boolean {
  return updateScheduler.updatesSupported();
}

function applyUpdateFeed(): void {
  updateScheduler.applyUpdateFeed();
}

let stopStallWatch: (() => void) | null = null;

function syncStallWatch(isEnabled: boolean): void {
  if (isEnabled) {
    stopStallWatch ??= watchMainThreadStalls({
      tasks: stallTasks,
      report: (blockedMs, summary) => log.warn(`Main thread blocked for ${blockedMs}ms (${summary})`),
    });
    return;
  }
  stopStallWatch?.();
  stopStallWatch = null;
}

function applyDebugLogging(): void {
  const isEnabled = !app.isPackaged || store.get("developer").debugLogging;
  setLogOutputEnabled(isEnabled);
  syncStallWatch(isEnabled);
}

function requireMainWindow(): BrowserWindow {
  if (mainWindow === null) throw new Error("Main window is unavailable");
  return mainWindow;
}

function requireSettingsWindow(): BrowserWindow {
  if (settingsWindow === null) throw new Error("Settings window is unavailable");
  return settingsWindow;
}

function requireYtmView(): WebContentsView {
  if (ytmView === null) throw new Error("YouTube Music view is unavailable");
  return ytmView;
}

function requireThemeManager(): ThemeManager {
  if (themeManager === null) throw new Error("Theme manager is unavailable");
  return themeManager;
}

function getIconPath(icon: string) {
  return path.join(assetFolder, `${process.env.NODE_ENV === "development" ? "icons/" : ""}${icon}`);
}

function getControlsIconPath(icon: string) {
  return getIconPath(`${process.env.NODE_ENV === "development" ? "controls/" : ""}${icon}`);
}

function saveState() {
  stallTasks.timeSync("saveState", () => resumePoint.save());
}

const sendRemoteCommand = (command: string) => {
  if (ytmView) {
    ytmView.webContents.send("remoteControl:execute", command);
  }
};

function sendMainWindowStateIpc() {
  if (mainWindow !== null) {
    mainWindow.webContents.send("mainWindow:stateChanged", {
      minimized: mainWindow.isMinimized(),
      maximized: mainWindow.isMaximized(),
      fullscreen: mainWindow.isFullScreen(),
    });
  }
}

function ytmViewNavigated() {
  if (ytmView !== null) {
    const url = ytmView.webContents.getURL();
    if (url.startsWith("https://music.youtube.com/")) {
      resumePoint.update({ lastUrl: url });
      ytmView.webContents.send("ytmView:navigationStateChanged", {
        canGoBack: ytmView.webContents.navigationHistory.canGoBack(),
        canGoForward: ytmView.webContents.navigationHistory.canGoForward(),
      });
    }
  }
}

function sendSettingsWindowStateIpc() {
  if (settingsWindow !== null) {
    settingsWindow.webContents.send("settingsWindow:stateChanged", {
      minimized: settingsWindow.isMinimized(),
      maximized: settingsWindow.isMaximized(),
    });
  }
}

function openExternalFromYtmView(urlString: string) {
  if (canOpenExternally(urlString)) {
    void shell.openExternal(urlString).catch((error: unknown) => log.warn("openExternalFromYtmView failed", error));
  }
}

const createOrShowSettingsWindow = (): void => {
  showSettingsWindow(mainContext);
};

const createYTMView = (): void => {
  createYtmView(mainContext);
};

const createMainWindow = (): void => {
  openMainWindow(mainContext);
};

function startApplication(): void {
  instrumentIpc(ipcMain, stallTasks.timeSync);

  initializeTestSeams();
  const isMigratedLegacyProfile = migrateLegacyProfile();

  if (process.env.YTMD_CRASH_DUMPS === "1") {
    crashReporter.start({ uploadToServer: false });
  }

  setupLogging(app.isPackaged);
  if (isMigratedLegacyProfile) {
    log.info("Migrated settings and session data from the previous installation");
  }

  installErrorHandler(mainContext);

  Object.assign(console, log.functions);

  log.info("Application launched");
  syncStallWatch(!app.isPackaged);

  app.enableSandbox();

  protocol.registerSchemesAsPrivileged([{ scheme: MEDIA_SCHEME, privileges: MEDIA_SCHEME_PRIVILEGES }]);

  const template: MenuItemConstructorOptions[] = [{ role: "appMenu", label: "YTMDesktop+" }, { role: "editMenu" }];
  const builtMenu = isDarwin ? Menu.buildFromTemplate(template) : null;
  Menu.setApplicationMenu(builtMenu);

  companionServer = new CompanionServer();
  discordPresence = new DiscordPresence();
  lastFMScrobbler = new LastFM();
  listenAlong = new ListenAlong();
  nowPlayingNotifications = new NowPlayingNotifications();
  ratioVolume = new VolumeRatio();
  nonStop = new NonStop();
  adBlocker = new AdBlocker();

  ytmViewIntegrationScripts = new Map<string, Map<string, string>>();

  memoryStore = new MemoryStore<MemoryStoreSchema>();
  broadcastToWindows = createStoreBroadcaster({
    getMainWindow: () => mainWindow,
    getSettingsWindow: () => settingsWindow,
    getYtmView: () => ytmView,
    addonWebContents: () => (isAddonManagerCreated ? addonManager.windowWebContents() : []),
  });

  deepLinks = initializeProtocol(mainContext, true);

  memoryStore.onStateChanged((key, value) => {
    broadcastToWindows("memoryStore:stateChanged", { includeMainWindow: true }, key, value);
  });
  watchCompanionAuthWindow(memoryStore, () => store.get("integrations").companionServerEnabled);
  log.info("Created memory store");

  launchPause = createLaunchPause({
    addEventListener: (listener) => playerStateStore.addEventListener(listener),
    removeEventListener: (listener) => playerStateStore.removeEventListener(listener),
    send: (command) => sendPlaybackCommand(command),
  });

  updateScheduler = createUpdateScheduler({
    isLocalBuild: isYtmdLocalBuild,
    isUpdatesDisabled: isYtmdDisableUpdates,
    isApplicationQuitting: () => isApplicationQuitting,
    getStore: () => store,
    memoryStore,
  });

  installUpdateEvents(mainContext);

  store = createAppStore();
  resumePoint = createResumePoint(store);

  applyDebugLogging();

  addonManager = createAddonHost(mainContext);
  addonManager.registerBundled(BUNDLED_ADDONS);
  isAddonManagerCreated = true;

  updateScheduler.start();

  integrationRegistrations = createIntegrationRegistrations(mainContext);

  watchSettings(mainContext);
  log.info("Created electron store");

  configureElectronStartup(app, {
    disableHardwareAcceleration: store.get("general").disableHardwareAcceleration,
    enableSpeakerFill: store.get("playback").enableSpeakerFill,
  });

  stateSaverInterval = setInterval(saveState, 5 * 60 * 1000);

  registerShortcuts = createShortcutRegistrar({ store, memoryStore, sendRemoteCommand });

  trayController = createTrayController({
    store,
    getMainWindow: () => mainWindow,
    sendRemoteCommand,
    addonTrayItems: () => addonManager.trayMenuItems(),
  });

  installLifecycle(mainContext);
}

configureLibuvThreadpool();

if (!handleSquirrelStartup()) {
  const testProfile = process.env.YTMD_TEST_PROFILE;
  if (testProfile) {
    app.setPath("userData", testProfile);
    app.setPath("sessionData", testProfile);
  }
  if (!app.requestSingleInstanceLock()) {
    app.exit(0);
  } else {
    startApplication();
  }
}
