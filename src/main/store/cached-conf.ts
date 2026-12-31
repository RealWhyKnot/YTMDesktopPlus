import { setMaxListeners } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { writeFile, writeFileSync as atomicWriteFileSync } from "atomically";
import { deleteProperty, getProperty, hasProperty, setProperty } from "dot-prop";
import log from "electron-log";
import { stallTasks } from "../stall-watch";
import { isRecord } from "~shared/unknown";
import { compareSemver, completedRangeFor, parseSemver, satisfiesRange } from "./semver-range";

const INTERNAL_KEY = "__internal__";
const MIGRATION_KEY = `${INTERNAL_KEY}.migrations.version`;
const COMPLETED_RANGE_MIGRATIONS_KEY = `${INTERNAL_KEY}.migrations.completedRanges`;
const NON_JSON_TYPES = new Set(["undefined", "symbol", "function"]);
const WATCH_DEBOUNCE_MS = 100;
const LINUX_WATCH_DEBOUNCE_MS = 1000;
const DEFAULT_FILE_MODE = 0o666;

export type StoreUnsubscribe = () => void;
export type StoreChangeCallback<TValue> = { bivarianceHack(newValue?: TValue, oldValue?: TValue): void }["bivarianceHack"];
export type StoreAnyChangeCallback<TValue> = { bivarianceHack(newValue: Readonly<TValue>, oldValue?: Readonly<TValue>): void }["bivarianceHack"];

export type ConfigStore<T extends Record<string, unknown>> = {
  get<Key extends keyof T>(key: Key): T[Key];
  get<Key extends keyof T>(key: Key, defaultValue: Required<T>[Key]): Required<T>[Key];
  get<Value = unknown>(key: string, defaultValue?: Value): Value;
  set<Key extends keyof T>(key: Key, value?: T[Key]): void;
  set(key: string, value: unknown): void;
  set(object: Partial<T> | Record<string, unknown>): void;
  has(key: string): boolean;
  delete(key: string): void;
  reset(...keys: (keyof T)[]): void;
  clear(): void;
  onDidChange<Key extends keyof T & string>(key: Key, callback: StoreChangeCallback<T[Key]>): StoreUnsubscribe;
  onDidChange<Value = unknown>(key: string, callback: StoreChangeCallback<Value>): StoreUnsubscribe;
  onDidAnyChange(callback: StoreAnyChangeCallback<T>): StoreUnsubscribe;
  readonly path: string;
  readonly events: EventTarget;
  readonly size: number;
  store: T;
};

export type MigrationContext = {
  fromVersion: string;
  toVersion: string;
  finalVersion: string;
  versions: string[];
};

export type CachedConfOptions<T extends Record<string, unknown>> = {
  cwd: string;
  configName?: string;
  fileExtension?: string;
  defaults: T;
  projectVersion?: string;
  watch?: boolean;
  accessPropertiesByDotNotation?: boolean;
  configFileMode?: number;
  migrations?: Record<string, (store: CachedConf<T>) => void>;
  beforeEachMigration?: (store: CachedConf<T>, context: MigrationContext) => void;
};

function createPlainObject(): Record<string, unknown> {
  const object = Object.fromEntries<unknown>([]);
  Object.setPrototypeOf(object, null);
  return object;
}

function cloneValue<TValue>(value: TValue): TValue {
  return value !== null && typeof value === "object" ? structuredClone(value) : value;
}

function checkValueType(key: string, value: unknown): void {
  const type = typeof value;
  if (NON_JSON_TYPES.has(type)) {
    throw new TypeError(`Setting a value of type \`${type}\` for key \`${key}\` is not allowed as it's not supported by JSON`);
  }
}

function isReservedKeyPath(candidate: string): boolean {
  return candidate === INTERNAL_KEY || candidate.startsWith(`${INTERNAL_KEY}.`);
}

function containsReservedKey(key: unknown): boolean {
  if (typeof key === "string") return isReservedKeyPath(key);
  if (!isRecord(key)) return false;
  for (const [candidateKey, candidateValue] of Object.entries(key)) {
    if (isReservedKeyPath(candidateKey) || containsReservedKey(candidateValue)) return true;
  }
  return false;
}

function toNullProtoStore<T extends Record<string, unknown>>(source: T): T {
  const copy = structuredClone(source);
  Object.setPrototypeOf(copy, null);
  return copy;
}

class StoreChangeEvent extends Event {
  readonly changedSections: ReadonlySet<string> | null;

  constructor(changedSections: ReadonlySet<string> | null) {
    super("change");
    this.changedSections = changedSections;
  }
}

function rootSectionOf(key: string): string {
  const dot = key.indexOf(".");
  if (dot === -1) return key;
  return dot === 0 ? key : key.slice(0, dot);
}

function mergeDefaultsWithExisting<T extends Record<string, unknown>>(defaults: T, existing: Record<string, unknown>): T {
  const merged: T = Object.assign(createPlainObject(), defaults);
  for (const [key, value] of Object.entries(defaults)) {
    Reflect.set(merged, key, Object.hasOwn(existing, key) ? existing[key] : cloneValue(value));
  }
  for (const [key, value] of Object.entries(existing)) {
    if (!Object.hasOwn(defaults, key)) Reflect.set(merged, key, value);
  }
  return merged;
}

export class CachedConf<T extends Record<string, unknown>> implements ConfigStore<T>, Iterable<[string, unknown]> {
  readonly path: string;
  readonly events: EventTarget;

  private readonly isDotNotation: boolean;
  private readonly fileMode: number;
  private readonly defaultValues: T;
  private cached: T | undefined;
  private pending: string | undefined;
  private written: fs.Stats | undefined;
  private writing: Promise<void> | undefined;
  private isWriteInFlight = false;
  private isDirEnsured = false;
  private isDeferWrites = false;
  private watcher: fs.FSWatcher | undefined;
  private isWatchFile = false;
  private watchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: Readonly<CachedConfOptions<T>>) {
    const configName = options.configName ?? "config";
    const fileExtension = (options.fileExtension ?? "json").replace(/^\.+/, "");
    this.path = path.join(options.cwd, fileExtension ? `${configName}.${fileExtension}` : configName);
    this.isDotNotation = options.accessPropertiesByDotNotation ?? true;
    this.fileMode = options.configFileMode ?? DEFAULT_FILE_MODE;
    this.defaultValues = structuredClone(options.defaults);
    this.events = new EventTarget();
    setMaxListeners(64, this.events);

    const isMissingOnDisk = this.initializeStore(options);

    if (options.watch) {
      this.startWatch(isMissingOnDisk);
    }

    this.events.addEventListener("change", (event) => {
      if (event instanceof StoreChangeEvent || this.pending !== undefined) return;
      const written = this.written;
      const file = fs.statSync(this.path, { throwIfNoEntry: false });
      if (written !== undefined && file?.ino === written.ino && file.size === written.size && file.mtimeMs === written.mtimeMs) return;
      try {
        if (file !== undefined) this.cached = this.readFromDisk();
      } catch (error) {
        log.warn("Ignoring a config file change that could not be read", error);
      }
    });
    this.isDeferWrites = true;
  }

  private initializeStore(options: Readonly<CachedConfOptions<T>>): boolean {
    const { data: existing, isMissing: isMissingOnDisk } = this.readInitialDisk();
    const merged: T = mergeDefaultsWithExisting(this.defaultValues, existing);
    const hasDefaults = Object.keys(this.defaultValues).length > 0;
    this.cached = merged;

    let isCreatedOnDisk = !isMissingOnDisk;
    if (isMissingOnDisk && hasDefaults) {
      this.writeSyncData(this.serialize(merged));
      isCreatedOnDisk = true;
    }

    if (options.migrations && options.projectVersion) {
      if (isMissingOnDisk) {
        this.setInternal(MIGRATION_KEY, options.projectVersion);
        isCreatedOnDisk = true;
      } else {
        this.runMigrations(options.migrations, options.projectVersion, options.beforeEachMigration);
      }
    }
    return !isCreatedOnDisk;
  }

  private runMigrations(
    migrations: Record<string, (store: CachedConf<T>) => void>,
    versionToMigrate: string,
    beforeEachMigration?: (store: CachedConf<T>, context: MigrationContext) => void
  ): void {
    const storedVersion: unknown = getProperty(this.current, MIGRATION_KEY, null);
    const storedCompletedRanges: unknown = getProperty(this.current, COMPLETED_RANGE_MIGRATIONS_KEY, null);
    const completedRanges = new Set<string>(
      Array.isArray(storedCompletedRanges) ? storedCompletedRanges.filter((item): item is string => typeof item === "string") : []
    );
    let previousMigratedVersion = typeof storedVersion === "string" && parseSemver(storedVersion) !== null ? storedVersion : "0.0.0";
    const newerVersions = Object.keys(migrations).filter(
      (candidate) =>
        this.shouldPerformMigration(candidate, previousMigratedVersion, versionToMigrate) &&
        !completedRanges.has(completedRangeFor(candidate, versionToMigrate))
    );

    let storeBackup = structuredClone(this.current);
    for (const version of newerVersions) {
      try {
        beforeEachMigration?.(this, {
          fromVersion: previousMigratedVersion,
          toVersion: version,
          finalVersion: versionToMigrate,
          versions: newerVersions,
        });
        migrations[version]?.(this);
        if (parseSemver(version) === null) {
          completedRanges.add(completedRangeFor(version, versionToMigrate));
          this.setInternal(COMPLETED_RANGE_MIGRATIONS_KEY, [...completedRanges]);
        } else {
          this.setInternal(MIGRATION_KEY, version);
          previousMigratedVersion = version;
        }
        storeBackup = structuredClone(this.current);
      } catch (error) {
        this.commitWrite(toNullProtoStore(storeBackup), null);
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Something went wrong during the migration! Changes applied to the store until this failed migration will be restored. ${message}`, {
          cause: error,
        });
      }
    }

    const prevParsed = parseSemver(previousMigratedVersion);
    const targetParsed = parseSemver(versionToMigrate);
    const isSame = prevParsed !== null && targetParsed !== null && compareSemver(prevParsed, targetParsed) === 0;
    if (prevParsed === null || !isSame) {
      this.setInternal(MIGRATION_KEY, versionToMigrate);
    }
  }

  private shouldPerformMigration(candidateVersion: string, previousMigratedVersion: string, versionToMigrate: string): boolean {
    const candidateParsed = parseSemver(candidateVersion);
    if (candidateParsed === null) {
      if (previousMigratedVersion !== "0.0.0" && satisfiesRange(previousMigratedVersion, candidateVersion)) {
        return false;
      }
      return satisfiesRange(versionToMigrate, candidateVersion);
    }
    const prevParsed = parseSemver(previousMigratedVersion);
    const targetParsed = parseSemver(versionToMigrate);
    if (prevParsed && compareSemver(candidateParsed, prevParsed) <= 0) return false;
    if (targetParsed && compareSemver(candidateParsed, targetParsed) > 0) return false;
    return true;
  }

  private readDiskRaw(): Record<string, unknown> {
    try {
      const data = fs.readFileSync(this.path, "utf8");
      const parsed: unknown = JSON.parse(data);
      if (isRecord(parsed)) return parsed;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return createPlainObject();
      }
      throw error;
    }
    return createPlainObject();
  }

  private readInitialDisk(): { data: Record<string, unknown>; isMissing: boolean } {
    try {
      const text = fs.readFileSync(this.path, "utf8");
      const parsed: unknown = JSON.parse(text);
      return { data: isRecord(parsed) ? parsed : createPlainObject(), isMissing: false };
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return { data: createPlainObject(), isMissing: true };
      }
      if (!(error instanceof SyntaxError)) throw error;
      const backupPath = `${this.path}.damaged-${Date.now()}`;
      fs.renameSync(this.path, backupPath);
      log.error(`The config file could not be read, starting with default settings. The old file is kept at ${backupPath}`, error);
      return { data: createPlainObject(), isMissing: true };
    }
  }

  private readFromDisk(): T {
    return mergeDefaultsWithExisting(this.defaultValues, this.readDiskRaw());
  }

  private get current(): T {
    return (this.cached ??= this.readFromDisk());
  }

  private serialize(value: unknown): string {
    return JSON.stringify(value, undefined, "\t");
  }

  private ensureDirectory(isForced = false): void {
    if (this.isDirEnsured && !isForced) return;
    fs.mkdirSync(path.dirname(this.path), { recursive: true });
    this.isDirEnsured = true;
  }

  private writeSyncData(data: string): void {
    this.ensureDirectory();
    const writeDirect = () => {
      if (process.env.SNAP) {
        fs.writeFileSync(this.path, data, { mode: this.fileMode });
        return;
      }
      try {
        atomicWriteFileSync(this.path, data, { mode: this.fileMode });
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "EXDEV") fs.writeFileSync(this.path, data, { mode: this.fileMode });
        else throw error;
      }
    };
    try {
      writeDirect();
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
      this.ensureDirectory(true);
      writeDirect();
    }
    this.written = fs.statSync(this.path, { throwIfNoEntry: false });
  }

  private commitWrite(next: T, changedSections: ReadonlySet<string> | null): void {
    stallTasks.timeSync("conf write", () => {
      this.pending = this.serialize(next);
      this.cached = next;
    });
    if (!this.isDeferWrites) this.flushSyncNow();
    else this.scheduleDrain();
    this.events.dispatchEvent(new StoreChangeEvent(changedSections));
  }

  private scheduleDrain(): void {
    if (this.writing) return;
    this.writing = Promise.resolve().then(() => this.runDrain());
  }

  private flushSyncNow(): void {
    if (this.pending === undefined) return;
    const data = this.pending;
    stallTasks.timeSync("conf flush", () => this.writeSyncData(data));
    if (!this.isWriteInFlight) this.pending = undefined;
  }

  private setInternal(key: string, value: unknown): void {
    const next = toNullProtoStore(this.current);
    setProperty(next, key, cloneValue(value));
    this.commitWrite(next, new Set([INTERNAL_KEY]));
  }

  get<Key extends keyof T>(key: Key): T[Key];
  get<Key extends keyof T>(key: Key, defaultValue: Required<T>[Key]): Required<T>[Key];
  get<Value = unknown>(key: string, defaultValue?: Value): Value;
  get(key: string, defaultValue?: unknown): unknown {
    const value: unknown = this.isDotNotation ? getProperty(this.current, key, defaultValue) : key in this.current ? this.current[key] : defaultValue;
    return cloneValue(value);
  }

  set<Key extends keyof T>(key: Key, value?: T[Key]): void;
  set(key: string, value: unknown): void;
  set(object: Partial<T> | Record<string, unknown>): void;
  set(key: string | Record<string, unknown>, value?: unknown): void {
    const rawKey: unknown = key;
    if ((typeof rawKey !== "string" && typeof rawKey !== "object") || rawKey === null) {
      throw new TypeError(`Expected \`key\` to be of type \`string\` or \`object\`, got ${rawKey === null ? "null" : typeof rawKey}`);
    }
    if (typeof key !== "object" && value === undefined) {
      throw new TypeError("Use `delete()` to clear values");
    }
    if (containsReservedKey(key)) {
      throw new TypeError(`Please don't use the ${INTERNAL_KEY} key, as it's used to manage this module internal operations.`);
    }

    const next = toNullProtoStore(this.current);
    const changedSections = new Set<string>();
    const assign = (targetKey: string, targetValue: unknown) => {
      checkValueType(targetKey, targetValue);
      const cloned = cloneValue(targetValue);
      if (this.isDotNotation) {
        setProperty(next, targetKey, cloned);
        changedSections.add(rootSectionOf(targetKey));
      } else {
        if (targetKey === "__proto__" || targetKey === "constructor" || targetKey === "prototype") return;
        Reflect.set(next, targetKey, cloned);
        changedSections.add(targetKey);
      }
    };

    if (typeof key === "object") {
      for (const [entryKey, entryValue] of Object.entries(key)) {
        assign(entryKey, entryValue);
      }
    } else {
      assign(key, value);
    }

    this.commitWrite(next, changedSections);
  }

  has(key: string): boolean {
    return this.isDotNotation ? hasProperty(this.current, key) : key in this.current;
  }

  delete(key: string): void {
    if (containsReservedKey(key)) {
      throw new TypeError(`Please don't use the ${INTERNAL_KEY} key, as it's used to manage this module internal operations.`);
    }
    const next = toNullProtoStore(this.current);
    if (this.isDotNotation) {
      deleteProperty(next, key);
    } else {
      Reflect.deleteProperty(next, key);
    }
    this.commitWrite(next, new Set([this.isDotNotation ? rootSectionOf(key) : key]));
  }

  reset(...keys: (keyof T)[]): void {
    const next = toNullProtoStore(this.current);
    const changedSections = new Set<string>();
    for (const key of keys) {
      const name = String(key);
      changedSections.add(name);
      if (Object.hasOwn(this.defaultValues, name)) {
        Reflect.set(next, name, structuredClone(this.defaultValues[name]));
      } else {
        Reflect.deleteProperty(next, name);
      }
    }
    this.commitWrite(next, changedSections);
  }

  clear(): void {
    const next: T = Object.assign(createPlainObject(), structuredClone(this.defaultValues));
    if (Object.hasOwn(this.current, INTERNAL_KEY)) {
      Reflect.set(next, INTERNAL_KEY, structuredClone(this.current[INTERNAL_KEY]));
    }
    this.commitWrite(next, null);
  }

  get size(): number {
    return Object.keys(this.current).filter((key) => !isReservedKeyPath(key)).length;
  }

  get store(): T {
    const copy = toNullProtoStore(this.current);
    Reflect.deleteProperty(copy, INTERNAL_KEY);
    return copy;
  }

  set store(value: T) {
    const next = toNullProtoStore(value);
    if (!Object.hasOwn(next, INTERNAL_KEY) && Object.hasOwn(this.current, INTERNAL_KEY)) {
      Reflect.set(next, INTERNAL_KEY, structuredClone(this.current[INTERNAL_KEY]));
    }
    this.commitWrite(next, null);
  }

  onDidChange<Key extends keyof T & string>(key: Key, callback: StoreChangeCallback<T[Key]>): StoreUnsubscribe;
  onDidChange<Value = unknown>(key: string, callback: StoreChangeCallback<Value>): StoreUnsubscribe;
  onDidChange<Value = unknown>(key: string, callback: StoreChangeCallback<Value>): StoreUnsubscribe {
    let currentValue = this.get<Value>(key);
    const section = this.isDotNotation ? rootSectionOf(key) : key;
    const onChange = (event: Event) => {
      if (event instanceof StoreChangeEvent && event.changedSections !== null && !event.changedSections.has(section)) return;
      const oldValue = currentValue;
      const newValue = this.get<Value>(key);
      if (isDeepStrictEqual(newValue, oldValue)) return;
      currentValue = newValue;
      callback.call(this, newValue, oldValue);
    };
    this.events.addEventListener("change", onChange);
    return () => this.events.removeEventListener("change", onChange);
  }

  onDidAnyChange(callback: StoreAnyChangeCallback<T>): StoreUnsubscribe {
    let currentValue = this.store;
    const onChange = (event: Event) => {
      if (event instanceof StoreChangeEvent && event.changedSections?.size === 1 && event.changedSections.has(INTERNAL_KEY)) return;
      const oldValue = currentValue;
      const newValue = this.store;
      if (isDeepStrictEqual(newValue, oldValue)) return;
      currentValue = newValue;
      callback.call(this, newValue, oldValue);
    };
    this.events.addEventListener("change", onChange);
    return () => this.events.removeEventListener("change", onChange);
  }

  *[Symbol.iterator](): IterableIterator<[string, unknown]> {
    for (const [key, value] of Object.entries(this.current)) {
      if (!isReservedKeyPath(key)) yield [key, cloneValue(value)];
    }
  }

  async flush(): Promise<void> {
    while (this.writing) {
      await this.writing;
    }
  }

  flushSync(): void {
    this.isDeferWrites = false;
    this.flushSyncNow();
  }

  _closeWatcher(): void {
    if (this.watchTimer !== undefined) {
      clearTimeout(this.watchTimer);
      this.watchTimer = undefined;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = undefined;
    }
    if (this.isWatchFile) {
      fs.unwatchFile(this.path);
      this.isWatchFile = false;
    }
  }

  private startWatch(isMissingOnDisk: boolean): void {
    this.ensureDirectory();
    if (isMissingOnDisk) {
      this.writeSyncData(this.serialize(this.current));
    }
    const scheduleChange = (delayMs: number) => {
      if (this.watchTimer !== undefined) clearTimeout(this.watchTimer);
      this.watchTimer = setTimeout(() => {
        this.watchTimer = undefined;
        this.events.dispatchEvent(new Event("change"));
      }, delayMs);
    };

    if (process.platform === "win32" || process.platform === "darwin") {
      const directory = path.dirname(this.path);
      const basename = path.basename(this.path);
      this.watcher = fs.watch(directory, { persistent: false, encoding: "utf8" }, (_eventType, filename) => {
        if (filename && filename !== basename) return;
        scheduleChange(WATCH_DEBOUNCE_MS);
      });
    } else {
      fs.watchFile(this.path, { persistent: false }, () => {
        scheduleChange(LINUX_WATCH_DEBOUNCE_MS);
      });
      this.isWatchFile = true;
    }
  }

  private async runDrain(): Promise<void> {
    let isFailed = false;
    try {
      while (this.pending !== undefined && this.isDeferWrites) {
        const data = this.pending;
        this.ensureDirectory();
        this.isWriteInFlight = true;
        try {
          await writeFile(this.path, data, { mode: this.fileMode });
        } catch (error) {
          if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
          this.ensureDirectory(true);
          await writeFile(this.path, data, { mode: this.fileMode });
        } finally {
          this.isWriteInFlight = false;
        }
        this.written = await fs.promises.stat(this.path);
        if (this.pending === data) this.pending = undefined;
      }
    } catch (error) {
      isFailed = true;
      log.error("Failed to write config file", error);
    } finally {
      this.writing = undefined;
      if (!isFailed && this.pending !== undefined) {
        if (!this.isDeferWrites) this.flushSyncNow();
        else this.scheduleDrain();
      }
    }
  }
}
