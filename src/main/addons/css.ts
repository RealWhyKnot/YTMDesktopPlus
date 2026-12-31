import fs from "fs";
import type { LogFunctions } from "electron-log";
import type { AddonCssHandle as AddonCssHandleContract } from "~shared/addons/sdk";

type CssTarget = {
  webContents: {
    insertCSS(css: string): Promise<string>;
    removeInsertedCSS(key: string): Promise<void>;
  };
};

const CSS_WATCH_DEBOUNCE_MS = 100;

export class AddonCssHandle implements AddonCssHandleContract {
  private key: string | null = null;
  private watcher: fs.FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private applyQueue: Promise<void> = Promise.resolve();
  private inFlightCount = 0;
  private lastMtimeMs: number | null = null;
  private wasRemoved = false;

  private getView: () => CssTarget | null;
  private log: LogFunctions;
  private css: string;
  private filePath?: string;
  constructor(getView: () => CssTarget | null, log: LogFunctions, css: string, filePath?: string, initialMtimeMs: number | null = null) {
    this.getView = getView;
    this.log = log;
    this.css = css;
    this.filePath = filePath;
    this.lastMtimeMs = initialMtimeMs;
  }

  public apply(): Promise<void> {
    return this.enqueue(() => this.applyNow());
  }

  public update(css: string): Promise<void> {
    this.css = css;
    return this.apply();
  }

  public viewLoaded(): Promise<void> {
    if (this.hasBeenRemoved()) return Promise.resolve();
    this.key = null;
    if (this.filePath) this.readFile(false);
    return this.apply();
  }

  public remove(): Promise<void> {
    this.wasRemoved = true;
    this.stopWatching();
    return this.enqueue(() => this.removeInjected());
  }

  public get isRemoved(): boolean {
    return this.wasRemoved;
  }

  public watchFile(): void {
    if (!this.filePath) return;
    this.stopWatching();
    try {
      this.watcher = fs.watch(this.filePath, {}, (type) => {
        if (type !== "change") return;
        if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          this.debounceTimer = null;
          if (this.hasBeenRemoved()) return;
          if (!this.readFile(false)) return;
          void this.apply().catch((error: unknown) => console.warn("watchFile failed", error));
        }, CSS_WATCH_DEBOUNCE_MS);
      });
    } catch (error) {
      this.log.warn(`Could not watch stylesheet ${this.filePath}`, error);
    }
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const isIdle = this.inFlightCount === 0;
    this.inFlightCount++;
    const run = async () => {
      try {
        await task();
      } finally {
        this.inFlightCount--;
      }
    };
    const next = isIdle ? run() : this.applyQueue.then(run, run);
    this.applyQueue = next;
    return next;
  }

  private hasBeenRemoved(): boolean {
    return this.wasRemoved;
  }

  private async applyNow(): Promise<void> {
    if (this.hasBeenRemoved()) return;
    const view = this.getView();
    if (!view) return;
    await this.removeInjected();
    if (this.hasBeenRemoved()) return;
    try {
      this.key = await view.webContents.insertCSS(this.css);
    } catch (error) {
      this.log.warn("Stylesheet injection failed", error);
    }
  }

  private readFile(isForced: boolean): boolean {
    if (!this.filePath) return false;
    try {
      const mtimeMs = fs.statSync(this.filePath).mtimeMs;
      if (!isForced && this.lastMtimeMs !== null && mtimeMs === this.lastMtimeMs) return false;
      this.css = fs.readFileSync(this.filePath, "utf8");
      this.lastMtimeMs = mtimeMs;
      return true;
    } catch (error) {
      this.log.warn(`Could not read stylesheet ${this.filePath}`, error);
      return false;
    }
  }

  private stopWatching(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  private async removeInjected(): Promise<void> {
    const view = this.getView();
    if (this.key === null || !view) return;
    try {
      await view.webContents.removeInsertedCSS(this.key);
    } catch (error) {
      console.warn("css: operation failed", error);
    }
    this.key = null;
  }
}

export function cssHandleFromFile(getView: () => CssTarget | null, log: LogFunctions, filePath: string): AddonCssHandle {
  let css = "";
  let initialMtimeMs: number | null = null;
  try {
    initialMtimeMs = fs.statSync(filePath).mtimeMs;
    css = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    log.warn(`Could not read stylesheet ${filePath}`, error);
  }
  const handle = new AddonCssHandle(getView, log, css, filePath, initialMtimeMs);
  handle.watchFile();
  return handle;
}
