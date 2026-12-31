import log from "electron-log";
import fs from "fs";
import path from "path";
import type {
  AddonActiveTheme,
  AddonContext,
  AddonIpcEvent,
  AddonIpcInvokeEvent,
  AddonManifest,
  AddonSettingsSection,
  AddonTitlebarBadge,
  AddonTrayMenuItem,
  AddonWindowOptions,
  AddonWebContents,
  CueRequest,
  CueResult,
  PlayerEventName,
  PlayerEventMap,
  PlayerQueue,
  PlayerState,
  RemoteCommandName,
  RemoteTrackActivity,
  Unsubscribe,
  YTMRepeatMode,
} from "~shared/addons/sdk";
import type { MemoryStoreSchema, StoreSchema } from "~shared/store/schema";
import { AddonCssHandle, cssHandleFromFile } from "./css";
import { clampBadge, clampNumberSetting, correctNumberSetting, numberFieldBounds, type NumberBounds } from "./settings-values";
import { isRecord } from "~shared/unknown";
import { YtmViewUnavailableError } from "~shared/addons/errors";

export const HOST_SCRIPT_NAMESPACE = "addon-host";

export type AddonStore = {
  get(key: "addons"): StoreSchema["addons"];
  set(key: "addons", value: StoreSchema["addons"]): void;
  onDidChange(key: "addons", callback: (newValue?: StoreSchema["addons"], oldValue?: StoreSchema["addons"]) => void): () => void;
  readonly store: Pick<StoreSchema, "addons">;
};

export type AddonMemoryStore = {
  get(key: keyof MemoryStoreSchema): unknown;
  set(key: keyof MemoryStoreSchema, value: unknown): void;
};

export type AddonHostServices = {
  store: AddonStore;
  memoryStore: AddonMemoryStore;
  appVersion: string;
  userDataPath: string;
  getYtmView: () => { webContents: Pick<Electron.WebContents, "send" | "insertCSS" | "removeInsertedCSS"> } | null;
  registerYtmScript(namespace: string, name: string, script: string): void;
  invokeYtmScript(namespace: string, name: string, arg?: unknown): Promise<unknown>;
  player: {
    getState(): PlayerState;
    getQueue(): PlayerQueue | null;
    getPlaylistId(): string | null | undefined;
    addEventListener(listener: (state: PlayerState) => void): void;
    removeEventListener(listener: (state: PlayerState) => void): void;
    events: {
      on<K extends PlayerEventName>(event: K, listener: (payload: PlayerEventMap[K]) => void): void;
      off<K extends PlayerEventName>(event: K, listener: (payload: PlayerEventMap[K]) => void): void;
    };
  };
  playback: {
    cueTrack(request: CueRequest): Promise<CueResult>;
    sendPlaybackCommand(command: RemoteCommandName, value?: unknown): boolean;
    getPlaylists(): Promise<{ id: string; title: string }[]>;
  };
  ipc: {
    handle(channel: string, listener: (event: AddonIpcInvokeEvent, ...args: unknown[]) => unknown): void;
    removeHandler(channel: string): void;
    on(channel: string, listener: (event: AddonIpcEvent, ...args: unknown[]) => void): void;
    removeListener(channel: string, listener: (event: AddonIpcEvent, ...args: unknown[]) => void): void;
  };
  isAppSender(sender: AddonWebContents): boolean;
  notify(options: { title: string; body?: string; onClick?: () => void }): void;

  refreshTrayMenu(): void;

  createWindow(options: AddonWindowOptions & { addonId: string; filePath?: string }): AddonHostWindow;
  discord: {
    isEnabled(): boolean;
    onEnabledChanged(callback: (enabled: boolean) => void): () => void;
    registerButtonsProvider(provider: () => { label: string; url: string }[] | undefined): () => void;
    registerRemoteActivityProvider(provider: () => RemoteTrackActivity | undefined): () => void;
    refreshActivity(): void;
  };
  deepLinks: {
    register(command: string, handler: (segments: string[], params: URLSearchParams) => void): () => void;
  };
  theme: {
    get(): AddonActiveTheme;
    subscribe(listener: (theme: AddonActiveTheme) => void): () => void;
  };
};

export type AddonHostWindow = {
  show(): void;
  focus(): void;
  close(): void;
  isDestroyed(): boolean;
  once(event: "closed", callback: () => void): void;
  webContents: AddonWebContents;
};

export type AddonHostBridge = {
  setSettingsSections(sections: AddonSettingsSection[]): void;
  addLoadedCallback(callback: () => void): Unsubscribe;
  addCssHandle(handle: AddonCssHandle): void;
  addCleanup(cleanup: () => void): void;
  setTitlebarBadge(badge: Omit<AddonTitlebarBadge, "addonId"> | null): void;
  addBadgeClickCallback(callback: () => void): Unsubscribe;
  addActionCallback(key: string, callback: () => void): Unsubscribe;
  addMessageCallback(name: string, callback: (payload: unknown) => void): Unsubscribe;
  setTrayMenuItems(items: AddonTrayMenuItem[]): void;
  addWindow(window: AddonHostWindow): void;

  reportError(source: string, error: unknown): void;
};

type AddonSectionListener = (newValue: StoreSchema["addons"] | undefined, oldValue: StoreSchema["addons"] | undefined) => void;

export type AddonSettingsDispatcher = {
  subscribe(id: string, onSectionChanged: AddonSectionListener): Unsubscribe;
  beginDefaultsBatch(): void;
  readForWrite(): StoreSchema["addons"];
  write(addonsSection: StoreSchema["addons"], shouldDeferIfBatching: boolean): void;
  flushDefaultsBatch(): void;
};

export function createAddonsSettingsDispatcher(store: AddonStore): AddonSettingsDispatcher {
  const listeners = new Map<string, Set<AddonSectionListener>>();
  let storeUnsubscribe: Unsubscribe | null = null;
  let pendingSection: StoreSchema["addons"] | null = null;
  let isBatchingDefaults = false;
  let isBatchDirty = false;
  return {
    subscribe(id, onSectionChanged) {
      let callbacks = listeners.get(id);
      if (!callbacks) listeners.set(id, (callbacks = new Set()));
      callbacks.add(onSectionChanged);
      storeUnsubscribe ??= store.onDidChange("addons", (next, prev) => {
        for (const group of [...listeners.values()]) for (const cb of [...group]) cb(next, prev);
      });
      return () => {
        const current = listeners.get(id);
        if (!current) return;
        current.delete(onSectionChanged);
        if (current.size === 0) listeners.delete(id);
        if (listeners.size === 0 && storeUnsubscribe) {
          storeUnsubscribe();
          storeUnsubscribe = null;
        }
      };
    },
    beginDefaultsBatch() {
      isBatchingDefaults = true;
    },
    readForWrite: () => (isBatchingDefaults && pendingSection ? pendingSection : store.get("addons")),
    write(addonsSection, shouldDeferIfBatching) {
      if (isBatchingDefaults && shouldDeferIfBatching) {
        pendingSection = addonsSection;
        isBatchDirty = true;
        return;
      }
      pendingSection = null;
      isBatchDirty = false;
      store.set("addons", addonsSection);
    },
    flushDefaultsBatch() {
      const section = isBatchDirty ? pendingSection : null;
      isBatchingDefaults = false;
      isBatchDirty = false;
      pendingSection = null;
      if (section) store.set("addons", section);
    },
  };
}

const settingsSetManyHooks = new WeakMap<AddonContext["settings"], (values: Record<string, unknown>) => void>();

export function setAddonSettingsMany(settings: AddonContext["settings"], values: Record<string, unknown>): void {
  const hook = settingsSetManyHooks.get(settings);
  if (hook) hook(values);
  else for (const [key, value] of Object.entries(values)) settings.set(key, value);
}

export function createAddonContext(
  manifest: AddonManifest,
  services: AddonHostServices,
  bridge: AddonHostBridge,
  addonDir?: string,
  settingsDispatcher?: AddonSettingsDispatcher
): AddonContext {
  const dispatcher = settingsDispatcher ?? createAddonsSettingsDispatcher(services.store);
  const id = manifest.id;
  const scopedLog = log.scope(`addon:${id}`);
  const scriptNamespace = `addon:${id}`;
  const dataPath = path.join(services.userDataPath, "addon-data", id);
  fs.mkdirSync(dataPath, { recursive: true });

  const reportError = (source: string, error: unknown) => {
    scopedLog.error(`${source} failed`, error);
    bridge.reportError(source, error);
  };

  const guard = <A extends unknown[]>(source: string, fn: (...args: A) => unknown): ((...args: A) => void) => {
    return (...args: A) => {
      try {
        const result = fn(...args);
        if (result instanceof Promise) result.catch((error: unknown) => reportError(source, error));
      } catch (error) {
        reportError(source, error);
      }
    };
  };

  const needsView = (what: string) =>
    services.getYtmView() === null
      ? Promise.reject(new YtmViewUnavailableError(`${what} can't run until the YouTube Music page loads; call it from ytmview.onLoaded`))
      : null;

  const defaults = new Map<string, unknown>();
  let numberBounds = new Map<string, NumberBounds>();
  let isNumberGuardInstalled = false;
  let cachedSettings: Record<string, unknown> | null = null;
  let isHubSubscribed = false;
  const keyListeners = new Map<string, Set<(newValue?: StoreSchema["addons"]) => void>>();

  const ensureHubSubscription = () => {
    if (isHubSubscribed) return;
    isHubSubscribed = true;
    bridge.addCleanup(
      dispatcher.subscribe(id, (newValue, oldValue) => {
        cachedSettings = newValue?.settings[id] ?? {};
        for (const listeners of [...keyListeners.values()]) {
          for (const listener of [...listeners]) listener(newValue);
        }
        if (isNumberGuardInstalled) correctStoredNumbers(oldValue?.settings[id]);
      })
    );
  };

  const ensureSettingsCache = (): Record<string, unknown> => {
    ensureHubSubscription();
    cachedSettings ??= dispatcher.readForWrite().settings[id] ?? {};
    return cachedSettings;
  };

  const correctNumber = (key: string, value: unknown, previous: unknown) => {
    const bounds = numberBounds.get(key);
    return bounds ? correctNumberSetting(value, bounds, [previous, defaults.get(key)]) : { changed: false, value };
  };

  const correctStoredNumbers = (previous?: Record<string, unknown>) => {
    const addonsSection = dispatcher.readForWrite();
    const target = addonsSection.settings[id];
    if (!target) return;
    let isChanged = false;
    for (const key of numberBounds.keys()) {
      const correction = correctNumber(key, target[key], previous?.[key]);
      if (!correction.changed) continue;
      target[key] = correction.value;
      isChanged = true;
    }
    if (isChanged) {
      cachedSettings = target;
      ensureHubSubscription();
      dispatcher.write(addonsSection, false);
    }
  };

  const writeValues = (entries: Record<string, unknown>) => {
    const addonsSection = dispatcher.readForWrite();
    const target = addonsSection.settings[id] ?? {};
    for (const [key, rawValue] of Object.entries(entries)) {
      let value = rawValue;
      const bounds = numberBounds.get(key);
      if (bounds && typeof value === "number") {
        if (!Number.isFinite(value)) throw new TypeError(`${key} must be a finite number`);
        value = clampNumberSetting(value, bounds);
      }
      target[key] = value;
    }
    addonsSection.settings[id] = target;
    cachedSettings = target;
    ensureHubSubscription();
    dispatcher.write(addonsSection, false);
  };

  const settingsApi: AddonContext["settings"] = {
    registerDefaults(newDefaults) {
      const addonsSection = dispatcher.readForWrite();
      const target = addonsSection.settings[id] ?? {};
      let isChanged = false;
      for (const [key, value] of Object.entries(newDefaults)) {
        defaults.set(key, value);
        if (target[key] === undefined) {
          target[key] = value;
          isChanged = true;
        }
      }
      if (isChanged) {
        addonsSection.settings[id] = target;
        cachedSettings = target;
        ensureHubSubscription();
        dispatcher.write(addonsSection, true);
      }
    },
    get(key) {
      const value = ensureSettingsCache()[key];
      return value !== null && typeof value === "object" ? structuredClone(value) : value;
    },
    set(key, value) {
      writeValues({ [key]: value });
    },
    onDidChange(key, callback) {
      const guarded = guard(`settings.onDidChange(${key})`, callback);
      let delivered = ensureSettingsCache()[key];
      let listeners = keyListeners.get(key);
      if (listeners === undefined) {
        listeners = new Set();
        keyListeners.set(key, listeners);
      }
      const listener = (newValue?: StoreSchema["addons"]) => {
        const next = newValue?.settings[id]?.[key];
        if (Object.is(next, delivered) || correctNumber(key, next, delivered).changed) return;
        const prev = delivered;
        delivered = next;
        guarded(next, prev);
      };
      listeners.add(listener);
      const unsubscribe = () => {
        const current = keyListeners.get(key);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) keyListeners.delete(key);
      };
      bridge.addCleanup(unsubscribe);
      return unsubscribe;
    },
    registerSettingsUI(sections) {
      numberBounds = numberFieldBounds(sections);
      bridge.setSettingsSections(sections);
      if (!isNumberGuardInstalled) {
        isNumberGuardInstalled = true;
        ensureHubSubscription();
      }
      correctStoredNumbers();
    },
    onAction(key, callback) {
      return bridge.addActionCallback(key, guard(`settings.onAction(${key})`, callback));
    },
  };
  settingsSetManyHooks.set(settingsApi, writeValues);

  const addCleanup = (fn: Unsubscribe): Unsubscribe => {
    bridge.addCleanup(fn);
    return fn;
  };
  const cmd0 = (command: RemoteCommandName) => services.playback.sendPlaybackCommand(command);
  const cmd1 = (command: RemoteCommandName, value: unknown) => services.playback.sendPlaybackCommand(command, value);
  return {
    manifest,
    log: scopedLog,
    paths: { data: dataPath },
    app: { version: services.appVersion },
    settings: settingsApi,
    memory: {
      get(key) {
        const all = services.memoryStore.get("addonMemory");
        const values = isRecord(all) ? all[id] : undefined;
        return isRecord(values) ? values[key] : undefined;
      },
      set(key, value) {
        const stored = services.memoryStore.get("addonMemory");
        const all = isRecord(stored) ? { ...stored } : {};
        const values = all[id];
        all[id] = { ...(isRecord(values) ? values : {}), [key]: value };
        services.memoryStore.set("addonMemory", all);
      },
    },
    ytmview: {
      registerScript: (name, script) => services.registerYtmScript(scriptNamespace, name, script),
      runScript: (name) => services.getYtmView()?.webContents.send("ytmView:executeScript", scriptNamespace, name),
      invokeScript: (name, arg) => needsView("ytmview.invokeScript") ?? services.invokeYtmScript(scriptNamespace, name, arg),
      onLoaded: (callback) => bridge.addLoadedCallback(guard("ytmview.onLoaded", callback)),
      onMessage: (name, callback) => bridge.addMessageCallback(name, guard(`ytmview.onMessage(${name})`, callback)),
      insertCSS(css) {
        const handle = new AddonCssHandle(services.getYtmView, scopedLog, css);
        bridge.addCssHandle(handle);
        void handle.apply().catch((error: unknown) => log.warn("insertCSS failed", error));
        return handle;
      },
      watchCSSFile(filePath) {
        const handle = cssHandleFromFile(services.getYtmView, scopedLog, filePath);
        bridge.addCssHandle(handle);
        void handle.apply().catch((error: unknown) => log.warn("watchCSSFile failed", error));
        return handle;
      },
    },
    player: {
      getState: () => services.player.getState(),
      getQueue: () => services.player.getQueue(),
      getPlaylistId: () => services.player.getPlaylistId(),
      onStateChanged(callback) {
        const guarded = guard("player.onStateChanged", callback);
        services.player.addEventListener(guarded);
        return addCleanup(() => services.player.removeEventListener(guarded));
      },
      on(event, callback) {
        const guarded = guard(`player.on(${event})`, callback);
        services.player.events.on(event, guarded);
        return addCleanup(() => services.player.events.off(event, guarded));
      },
    },
    playback: {
      play: () => cmd0("play"),
      pause: () => cmd0("pause"),
      playPause: () => cmd0("playPause"),
      next: () => cmd0("next"),
      previous: () => cmd0("previous"),
      toggleLike: () => cmd0("toggleLike"),
      toggleDislike: () => cmd0("toggleDislike"),
      setVolume: (volume: number) => cmd1("setVolume", volume),
      volumeUp: () => cmd0("volumeUp"),
      volumeDown: () => cmd0("volumeDown"),
      mute: () => cmd0("mute"),
      unmute: () => cmd0("unmute"),
      seekTo: (seconds: number) => cmd1("seekTo", seconds),
      setRepeatMode: (mode: YTMRepeatMode) => cmd1("repeatMode", mode),
      shuffle: () => cmd0("shuffle"),
      playQueueIndex: (index: number) => cmd1("playQueueIndex", index),
      cueTrack: (request) => services.playback.cueTrack(request),
      sendPlaybackCommand: (command, value) =>
        value === undefined ? services.playback.sendPlaybackCommand(command) : services.playback.sendPlaybackCommand(command, value),
      getPlaylists: () => services.playback.getPlaylists(),
    },
    ipc: {
      handle(channel, listener) {
        const fullChannel = `addon:${id}:${channel}`;
        services.ipc.handle(fullChannel, (event, ...args) => {
          if (!services.isAppSender(event.sender)) return;
          try {
            const result = listener(event, ...args);
            return result instanceof Promise
              ? result.catch((error: unknown) => {
                  reportError(`ipc.handle(${channel})`, error);
                  throw error;
                })
              : result;
          } catch (error) {
            reportError(`ipc.handle(${channel})`, error);
            throw error;
          }
        });
        return addCleanup(() => services.ipc.removeHandler(fullChannel));
      },
      on(channel, listener) {
        const fullChannel = `addon:${id}:${channel}`;
        const safeListener = guard(`ipc.on(${channel})`, listener);
        const guarded = (event: AddonIpcEvent, ...args: unknown[]) => {
          if (services.isAppSender(event.sender)) safeListener(event, ...args);
        };
        services.ipc.on(fullChannel, guarded);
        return addCleanup(() => services.ipc.removeListener(fullChannel, guarded));
      },
    },
    innertube: {
      request: (endpoint, body) => needsView("innertube.request") ?? services.invokeYtmScript(HOST_SCRIPT_NAMESPACE, "innertubeRequest", { endpoint, body }),
    },
    notifications: { show: (options) => services.notify(options) },
    windows: {
      create(options) {
        if ((options.entry ? 1 : 0) + (options.file ? 1 : 0) !== 1) throw new Error("windows.create needs exactly one of entry or file");
        if (options.entry && addonDir) throw new Error("only bundled addons can open entry windows; use file instead");
        let filePath: string | undefined;
        if (options.file) {
          if (!addonDir) throw new Error("file windows need an addon folder; bundled addons use entry");
          const resolved = path.resolve(addonDir, options.file);
          const relative = path.relative(addonDir, resolved);
          if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("file must stay inside the addon folder");
          filePath = resolved;
        }
        const window = services.createWindow({ ...options, addonId: id, filePath });
        bridge.addWindow(window);
        let isOpen = true;
        window.once("closed", () => {
          isOpen = false;
        });
        if (filePath) {
          const closeChannel = `addon:${id}:window:close`;
          const onCloseRequest = (event: AddonIpcEvent) => {
            if (isOpen && !window.isDestroyed() && event.sender === window.webContents) window.close();
          };
          services.ipc.on(closeChannel, onCloseRequest);
          window.once("closed", () => services.ipc.removeListener(closeChannel, onCloseRequest));
        }
        return {
          show() {
            if (!isOpen) return;
            window.show();
            window.focus();
          },
          close() {
            if (isOpen) window.close();
          },
          isOpen: () => isOpen && !window.isDestroyed(),
          webContents: () => (isOpen && !window.isDestroyed() ? window.webContents : null),
          send(channel, ...args) {
            if (isOpen && !window.isDestroyed()) window.webContents.send(`addon:${id}:${channel}`, ...args);
          },
        };
      },
    },
    deepLinks: { register: (command, handler) => addCleanup(services.deepLinks.register(command, guard(`deepLinks(${command})`, handler))) },
    theme: {
      get: () => services.theme.get(),
      onChanged: (callback) => addCleanup(services.theme.subscribe(guard("theme.onChanged", callback))),
    },
    discord: {
      isEnabled: () => services.discord.isEnabled(),
      onEnabledChanged: (callback) => addCleanup(services.discord.onEnabledChanged(guard("discord.onEnabledChanged", callback))),
      registerButtonsProvider: (provider) =>
        addCleanup(
          services.discord.registerButtonsProvider(() => {
            try {
              return provider();
            } catch (error) {
              reportError("discord.buttonsProvider", error);
              return undefined;
            }
          })
        ),
      registerRemoteActivityProvider: (provider) =>
        addCleanup(
          services.discord.registerRemoteActivityProvider(() => {
            try {
              return provider();
            } catch (error) {
              reportError("discord.remoteActivityProvider", error);
              return undefined;
            }
          })
        ),
      refreshActivity: () => services.discord.refreshActivity(),
    },
    titlebar: {
      setBadge: (badge) => bridge.setTitlebarBadge(clampBadge(badge)),
      onBadgeClick: (callback) => bridge.addBadgeClickCallback(guard("titlebar.onBadgeClick", callback)),
    },
    tray: {
      setMenuItems: (items) => bridge.setTrayMenuItems(items.map((item) => ({ ...item, click: guard("tray.item", () => item.click()) }))),
    },
  };
}
