import type { Session, UtilityProcess, WebContentsView } from "electron";
import log from "electron-log";
import { existsSync, readFileSync, statSync } from "node:fs";
import fs from "fs/promises";
import path from "path";

import type { ElectronBlocker, Request as BlockerRequest } from "@ghostery/adblocker-electron";
import type { RequestType } from "@ghostery/adblocker";

import type { Integration } from "../integration";
import { ENGINE_CONFIG, fetchFilterList, filterNetworkFilterList, isCacheStale, LEGACY_CACHE_FILES, LIST_FETCH_TIMEOUT_MS, writeCacheFile } from "./cache";
import { isRecord } from "~shared/unknown";

import enableScript from "./script/enable.script?raw";
import disableScript from "./script/disable.script?raw";

export const ENGINE_RETRY_MS = 30 * 60 * 1000;
const BUILDER_TIMEOUT_MS = LIST_FETCH_TIMEOUT_MS * 4;
const BEFORE_REQUEST_URLS = ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"];
const CAST_SENDER_PREFIX = "https://www.gstatic.com/cv/js/sender/";
const REFERRER_CACHE_LIMIT = 32;

type AdBlockerModule = typeof import("@ghostery/adblocker-electron");
type CachedOrigin = { hostname: string; domain: string };
type BeforeRequestDetails = {
  id: number;
  url: string;
  resourceType?: string;
  referrer?: string;
  webContentsId?: number;
};
type BeforeRequestResponse = { cancel?: boolean; redirectURL?: string };

let adBlockerModulePromise: Promise<AdBlockerModule> | null = null;
let cachedRequestCtor: typeof BlockerRequest | null = null;

function loadAdBlockerModule(): Promise<AdBlockerModule> {
  adBlockerModulePromise ??= import("@ghostery/adblocker-electron")
    .then((mod) => {
      cachedRequestCtor = mod.Request;
      return mod;
    })
    .catch((error: unknown) => {
      adBlockerModulePromise = null;
      throw error;
    });
  return adBlockerModulePromise;
}

function hasZeroCspFilters(blocker: unknown): boolean {
  if (!isRecord(blocker)) return false;
  const csp = blocker.csp;
  if (!isRecord(csp)) return false;
  const index = csp.index;
  if (!isRecord(index)) return false;
  return index.numberOfFilters === 0;
}

function resolveReferrerOrigin(referrer: string, requestCtor: typeof BlockerRequest, cache: Map<string, CachedOrigin>): CachedOrigin {
  if (referrer === "") return { hostname: "", domain: "" };
  const cached = cache.get(referrer);
  if (cached !== undefined) return cached;
  const parsed = requestCtor.fromRawDetails({ url: referrer, type: "mainFrame" });
  const origin: CachedOrigin = { hostname: parsed.hostname, domain: parsed.domain || parsed.hostname };
  if (cache.size >= REFERRER_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(referrer, origin);
  return origin;
}

const ELECTRON_REQUEST_TYPES = new Map<string, RequestType>([
  ["mainFrame", "mainFrame"],
  ["main_frame", "main_frame"],
  ["subFrame", "subFrame"],
  ["sub_frame", "sub_frame"],
  ["stylesheet", "stylesheet"],
  ["script", "script"],
  ["image", "image"],
  ["font", "font"],
  ["object", "object"],
  ["xhr", "xhr"],
  ["xmlhttprequest", "xmlhttprequest"],
  ["ping", "ping"],
  ["cspReport", "cspReport"],
  ["csp_report", "csp_report"],
  ["media", "media"],
  ["webSocket", "webSocket"],
  ["websocket", "websocket"],
  ["fetch", "fetch"],
  ["other", "other"],
]);

function normalizeRequestType(resourceType: string | undefined): RequestType {
  if (resourceType === undefined || resourceType === "") return "other";
  return ELECTRON_REQUEST_TYPES.get(resourceType) ?? "other";
}

export function createBeforeRequestHandler(
  blocker: Pick<ElectronBlocker, "config" | "match">,
  requestCtor: typeof BlockerRequest,
  referrerCache = new Map<string, CachedOrigin>()
): (details: BeforeRequestDetails, callback: (response: BeforeRequestResponse) => void) => void {
  return (details, callback) => {
    if (details.url.startsWith(CAST_SENDER_PREFIX)) {
      callback({ cancel: true });
      return;
    }
    const resourceType = normalizeRequestType(details.resourceType);
    if (resourceType === "mainFrame" || resourceType === "main_frame") {
      callback({});
      return;
    }
    const referrer = details.referrer ?? "";
    const origin = resolveReferrerOrigin(referrer, requestCtor, referrerCache);
    const requestDetails = details.webContentsId
      ? {
          _originalRequestDetails: details,
          requestId: `${details.id}`,
          sourceUrl: referrer,
          sourceHostname: origin.hostname,
          sourceDomain: origin.domain,
          tabId: details.webContentsId,
          type: resourceType,
          url: details.url,
        }
      : {
          _originalRequestDetails: details,
          requestId: `${details.id}`,
          sourceUrl: referrer,
          sourceHostname: origin.hostname,
          sourceDomain: origin.domain,
          type: resourceType,
          url: details.url,
        };
    const request = requestCtor.fromRawDetails(requestDetails);
    if (blocker.config.guessRequestTypeFromUrl && request.type === "other") {
      request.guessTypeOfRequest();
    }
    if (request.isMainFrame()) {
      callback({});
      return;
    }
    const { redirect, match } = blocker.match(request);
    if (redirect) {
      callback({ redirectURL: redirect.dataUrl });
    } else if (match) {
      callback({ cancel: true });
    } else {
      callback({});
    }
  };
}

export class AdBlocker implements Integration {
  private session: Session | null = null;
  private cachePath: string | null = null;
  private blocker: ElectronBlocker | null = null;
  private loading: Promise<ElectronBlocker | null> | null = null;
  private isEnabled = false;
  private blockedRequests = 0;
  private ytmView: WebContentsView | null = null;
  private hasInjected = false;
  private isWaitForYTMView = true;
  private needsRefresh = false;
  private retryTimer: NodeJS.Timeout | null = null;
  private refreshing: Promise<ElectronBlocker | null> | null = null;
  private activeBuilder: UtilityProcess | null = null;
  private generation = 0;
  private referrerCache = new Map<string, CachedOrigin>();

  public provide(session: Session, cachePath: string): void {
    this.session = session;
    this.cachePath = cachePath;

    const activeFile = path.basename(cachePath);
    const cacheDir = path.dirname(cachePath);
    for (const stale of LEGACY_CACHE_FILES) {
      if (stale === activeFile) continue;
      const stalePath = path.join(cacheDir, stale);
      if (!existsSync(stalePath)) continue;
      fs.rm(stalePath, { force: true }).catch((error: unknown) => {
        log.warn("index: operation failed", error);
        return undefined;
      });
    }
  }

  public provideView(ytmView: WebContentsView): void {
    if (ytmView !== this.ytmView) {
      this.hasInjected = false;
      this.isWaitForYTMView = true;
    }
    this.ytmView = ytmView;
  }

  public ytmViewLoaded(): void {
    this.isWaitForYTMView = false;

    this.hasInjected = false;
    if (this.isEnabled) this.injectAdSkip();
  }

  public getYTMScripts(): { name: string; script: string }[] {
    return [
      { name: "enable", script: enableScript },
      { name: "disable", script: disableScript },
    ];
  }

  public enable(): void {
    this.isEnabled = true;
    this.injectAdSkip();
    if (this.session === null) return;

    if (this.blocker !== null) {
      this.startBlocking(this.blocker);
      if (this.needsRefresh) this.scheduleRetry();
      return;
    }

    this.loading ??= this.loadEngine();
    this.loading
      .then((blocker) => {
        if (blocker === null || !this.isEnabled || this.session === null) return;
        this.startBlocking(blocker);
      })
      .catch((error: unknown) => log.error("Ad blocker failed to start", error));
  }

  public disable(): void {
    this.isEnabled = false;
    this.generation++;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.activeBuilder) {
      this.activeBuilder.kill();
      this.activeBuilder = null;
    }
    if (this.hasInjected) {
      this.sendToView("disable");
      this.hasInjected = false;
    }

    const blocker = this.blocker;
    this.blocker = null;
    this.loading = null;
    this.refreshing = null;
    this.referrerCache.clear();
    if (blocker === null || this.session === null) return;
    if (!blocker.isBlockingEnabled(this.session)) return;

    blocker.disableBlockingInSession(this.session);
    log.info(`Ad blocker stopped after blocking ${this.blockedRequests} requests`);
  }

  private injectAdSkip(): void {
    if (this.hasInjected || this.isWaitForYTMView || this.ytmView === null) return;

    this.sendToView("enable");
    this.hasInjected = true;
  }

  private sendToView(script: string): void {
    if (!this.ytmView?.webContents || this.ytmView.webContents.isDestroyed()) return;

    this.ytmView.webContents.send("ytmView:executeScript", "adBlock", script);
  }

  private startBlocking(blocker: ElectronBlocker): void {
    if (this.session === null) throw new Error("Ad blocker session has not been provided");
    if (blocker.isBlockingEnabled(this.session)) return;

    blocker.enableBlockingInSession(this.session);
    const webRequest: unknown = Reflect.get(this.session, "webRequest");
    if (isRecord(webRequest)) {
      if (typeof webRequest.onHeadersReceived === "function") {
        if (hasZeroCspFilters(blocker)) {
          this.session.webRequest.onHeadersReceived(null);
        } else {
          this.session.webRequest.onHeadersReceived({ urls: ["<all_urls>"], types: ["mainFrame", "subFrame"] }, blocker.onHeadersReceived);
        }
      }
      if (typeof webRequest.onBeforeRequest === "function" && cachedRequestCtor !== null && typeof blocker.match === "function") {
        this.session.webRequest.onBeforeRequest({ urls: BEFORE_REQUEST_URLS }, createBeforeRequestHandler(blocker, cachedRequestCtor, this.referrerCache));
      }
    }
    log.info("Ad blocker started");
  }

  private scheduleRetry(): void {
    if (!this.isEnabled || this.retryTimer !== null) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.isEnabled || this.refreshing !== null) return;
      const refresh = this.refreshEngine();
      this.refreshing = refresh;
      if (this.blocker === null) this.loading = refresh;
      void refresh
        .then((blocker) => {
          if (blocker !== null && this.isEnabled && this.session !== null) this.startBlocking(blocker);
        })
        .catch((error: unknown) => log.error("Ad blocker failed to refresh", error))
        .finally(() => {
          if (this.refreshing === refresh) this.refreshing = null;
        })
        .catch((error: unknown) => log.warn("scheduleRetry failed", error));
    }, ENGINE_RETRY_MS);
  }

  private adopt(blocker: ElectronBlocker, source: string): ElectronBlocker {
    blocker.on("request-blocked", () => {
      this.blockedRequests++;
    });

    const previous = this.blocker;
    if (previous !== null && previous !== blocker && this.session !== null && previous.isBlockingEnabled(this.session)) {
      previous.disableBlockingInSession(this.session);
    }
    this.blocker = blocker;
    log.info(`Ad blocker filter engine ready (${source})`);
    return blocker;
  }

  private async buildOutOfProcess(builderScript: string, cachePath: string): Promise<void> {
    const { utilityProcess } = await import("electron");
    return new Promise((resolve, reject) => {
      const child = utilityProcess.fork(builderScript, [cachePath], { serviceName: "Ad blocker filter builder" });
      this.activeBuilder = child;
      let isSettled = false;
      let reportedError: string | null = null;
      const cleanup = () => {
        clearTimeout(timeout);
        if (this.activeBuilder === child) this.activeBuilder = null;
      };
      const finish = (error?: Error) => {
        if (isSettled) return;
        isSettled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const timeout = setTimeout(() => {
        child.kill();
        finish(new Error("Ad blocker filter builder timed out"));
      }, BUILDER_TIMEOUT_MS);

      child.on("message", (message: unknown) => {
        if (isRecord(message) && message.ok === false && typeof message.error === "string") {
          reportedError = message.error;
        }
      });
      child.on("exit", (code) => {
        if (code === 0) finish();
        else finish(new Error(reportedError ?? `Ad blocker filter builder exited with code ${code}`));
      });
    });
  }

  private async deserializeCache(cachePath: string): Promise<ElectronBlocker> {
    const cachedBytes = readFileSync(cachePath);
    const { ElectronBlocker } = await loadAdBlockerModule();
    return ElectronBlocker.deserialize(cachedBytes);
  }

  private async download(run: number): Promise<ElectronBlocker | null> {
    try {
      const cachePath = this.cachePath;
      if (cachePath === null) throw new Error("Ad blocker cache path has not been provided");

      const builderScript = path.join(__dirname, "ad-blocker-builder.cjs");
      if (typeof process.versions.electron === "string" && existsSync(builderScript)) {
        await this.buildOutOfProcess(builderScript, cachePath);
        if (!this.isRunActive(run)) return null;
        return await this.deserializeCache(cachePath);
      }

      const { ElectronBlocker, adsAndTrackingLists } = await loadAdBlockerModule();
      const filteredFetch = async (url: string) => {
        const response = await fetchFilterList(url);
        if (!response.ok) return response;
        return new Response(filterNetworkFilterList(await response.text()), { status: response.status, statusText: response.statusText });
      };
      const blocker = await ElectronBlocker.fromLists(filteredFetch, adsAndTrackingLists, ENGINE_CONFIG);
      if (!this.isRunActive(run)) return null;
      try {
        await writeCacheFile(cachePath, blocker.serialize());
      } catch (error) {
        log.warn("Ad blocker filter cache could not be saved", error);
      }
      return blocker;
    } catch (error) {
      log.warn("Ad blocker filter lists could not be downloaded", error);
      return null;
    }
  }

  private isRunActive(run: number): boolean {
    return this.isEnabled && run === this.generation;
  }

  private async refreshEngine(): Promise<ElectronBlocker | null> {
    const run = this.generation;
    const blocker = await this.download(run);
    if (!this.isRunActive(run)) return null;
    if (blocker === null) {
      if (this.blocker === null) this.loading = null;
      this.scheduleRetry();
      return this.blocker;
    }
    this.needsRefresh = false;
    return this.adopt(blocker, "downloaded");
  }

  private async loadEngine(): Promise<ElectronBlocker | null> {
    const run = this.generation;
    const cachePath = this.cachePath;
    if (cachePath === null) throw new Error("Ad blocker cache path has not been provided");
    let cache: "fresh" | "stale" | "none";

    try {
      const stats = statSync(cachePath);
      cache = isCacheStale(stats.mtimeMs, Date.now()) ? "stale" : "fresh";
    } catch {
      cache = "none";
    }
    if (!this.isRunActive(run)) return null;

    if (cache === "fresh") {
      try {
        const blocker = await this.deserializeCache(cachePath);
        if (!this.isRunActive(run)) return null;
        return this.adopt(blocker, "cached");
      } catch (error) {
        log.warn("Ad blocker filter engine could not be loaded", error);
      }
    }

    const blocker = await this.download(run);
    if (!this.isRunActive(run)) return null;
    if (blocker !== null) {
      return this.adopt(blocker, "downloaded");
    }

    this.needsRefresh = true;
    this.scheduleRetry();

    if (cache === "stale") {
      try {
        const staleBlocker = await this.deserializeCache(cachePath);
        if (!this.isRunActive(run)) return null;
        return this.adopt(staleBlocker, "stale cache");
      } catch (error) {
        log.warn("Ad blocker stale filter cache could not be read", error);
      }
    }

    if (run === this.generation) this.loading = null;
    return null;
  }
}
