import { app, autoUpdater, net } from "electron";
import log from "electron-log";
import type { ConfigStore } from "../store/cached-conf";
import { buildUpdateFeedUrl, newerVersionFromFeed } from "../../shared/update-feed";
import type { MemoryStoreSchema, StoreSchema } from "../../shared/store/schema";
import type { MemoryStore } from "../memory-store";
import { isTestClient } from "../test-seams";
import { canSelfUpdate, canShowUpdateNotice, type UpdateClient } from "./update-eligibility";
import { createPeriodicTimer, createSingleFlight, fetchUpdateNotice } from "./update-notice";

const AUTO_UPDATE_INTERVAL_MS = 15 * 60 * 1000;
const UPDATE_NOTICE_INTERVAL_MS = 60 * 60 * 1000;

export type UpdateSchedulerDeps = {
  isLocalBuild: boolean;
  isUpdatesDisabled: boolean;
  isApplicationQuitting(): boolean;
  getStore(): ConfigStore<StoreSchema>;
  memoryStore: MemoryStore<MemoryStoreSchema>;
};

export function createUpdateScheduler(deps: UpdateSchedulerDeps) {
  const timer = createPeriodicTimer();
  const runUpdateNotice = createSingleFlight();

  const updateClient = (): UpdateClient => ({
    isPackaged: app.isPackaged,
    platform: process.platform,
    isLocalBuild: deps.isLocalBuild,
    isUpdatesDisabled: deps.isUpdatesDisabled,
    isTestClient: isTestClient(),
  });

  const updatesSupported = (): boolean => canSelfUpdate(updateClient());
  const updateNoticeSupported = (): boolean => canShowUpdateNotice(updateClient());

  const applyUpdateFeed = (): void => {
    autoUpdater.setFeedURL({
      url: buildUpdateFeedUrl(deps.getStore().get("updates").channel, app.getVersion(), process.platform, process.arch),
    });
  };

  const checkUpdateNotice = (): Promise<void> =>
    runUpdateNotice(async () => {
      try {
        const response = await fetchUpdateNotice(
          (url, init) => net.fetch(url, init),
          buildUpdateFeedUrl(deps.getStore().get("updates").channel, app.getVersion(), process.platform, process.arch)
        );
        if (!response.ok) return;
        const latest = newerVersionFromFeed(await response.json(), app.getVersion());
        if (latest === null) return;
        log.info(`Application update available: ${latest}`);
        deps.memoryStore.set("appUpdateLatestVersion", latest);
        deps.memoryStore.set("appUpdateAvailable", true);
      } catch (error) {
        log.error(error);
      }
    });

  const start = (): void => {
    if (updatesSupported()) {
      applyUpdateFeed();
      timer.start(() => {
        if (deps.getStore().get("updates").autoUpdateEnabled) autoUpdater.checkForUpdates();
      }, AUTO_UPDATE_INTERVAL_MS);
    } else if (updateNoticeSupported()) {
      void app
        .whenReady()
        .then(() => {
          if (deps.isApplicationQuitting()) return;
          void checkUpdateNotice().catch((error: unknown) => log.warn("Update check failed", error));
          timer.start(() => {
            void checkUpdateNotice().catch((error: unknown) => log.warn("Update check failed", error));
          }, UPDATE_NOTICE_INTERVAL_MS);
        })
        .catch((error: unknown) => log.warn("update-scheduler: operation failed", error));
    }
  };

  const clearTimers = (): void => {
    timer.stop();
  };

  return {
    updatesSupported,
    updateNoticeSupported,
    applyUpdateFeed,
    checkUpdateNotice,
    start,
    clearTimers,
  };
}
