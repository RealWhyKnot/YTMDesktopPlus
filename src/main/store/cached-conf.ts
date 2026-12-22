import { setMaxListeners } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { writeFile, writeFileSync as atomicWriteFileSync } from "atomically";
import { deleteProperty, getProperty, hasProperty, setProperty } from "dot-prop";
import log from "electron-log";
import { stallTasks } from "../stall-watch";
import { isRecord } from "~shared/unknown";

const INTERNAL_KEY = "__internal__";
const MIGRATION_KEY = `${INTERNAL_KEY}.migrations.version`;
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

type ParsedSemver = {
  major: number;
  minor: number;
  patch: number;
  prerelease: (number | string)[];
};

function parseSemver(raw: string): ParsedSemver | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim());
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const pre = match[4] ? match[4].split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part)) : [];
  return { major, minor, patch, prerelease: pre };
}

function compareSemver(left: ParsedSemver, right: ParsedSemver): number {
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  if (left.patch !== right.patch) return left.patch - right.patch;
  const lPre = left.prerelease;
  const rPre = right.prerelease;
  if (lPre.length === 0 && rPre.length === 0) return 0;
  if (lPre.length === 0) return 1;
  if (rPre.length === 0) return -1;
  const len = Math.max(lPre.length, rPre.length);
  for (let i = 0; i < len; i++) {
    const l = lPre[i];
    const r = rPre[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    if (typeof l === "number" && typeof r === "number") return l - r;
    if (typeof l === "number") return -1;
    if (typeof r === "number") return 1;
    return l < r ? -1 : 1;
  }
  return 0;
}

function satisfiesComparator(version: ParsedSemver, comparator: string): boolean {
  const token = comparator.trim();
  if (token === "" || token === "*" || token === "x" || token === "X") return true;
  const opMatch = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(token);
  if (!opMatch) return false;
  const op = opMatch[1] ?? "=";
  const targetRaw = opMatch[2]?.trim() ?? "";
  const target = parseSemver(targetRaw);
  if (!target) return false;
  const cmp = compareSemver(version, target);
  switch (op) {
    case ">=":
      return cmp >= 0;
    case "<=":
      return cmp <= 0;
    case ">":
      return cmp > 0;
    case "<":
      return cmp < 0;
    case "=":
      return cmp === 0;
    case "^": {
      if (cmp < 0) return false;
      if (target.major > 0) return version.major === target.major;
      if (target.minor > 0) return version.major === 0 && version.minor === target.minor;
      return version.major === 0 && version.minor === 0 && version.patch === target.patch;
    }
    case "~":
      return cmp >= 0 && version.major === target.major && version.minor === target.minor;
    default:
      return false;
  }
}

function satisfiesRange(versionStr: string, range: string): boolean {
  const version = parseSemver(versionStr);
  if (!version) return false;
  const branches = range.split("||");
  return branches.some((branch) => {
    const parts = branch.trim().split(/\s+/).filter(Boolean);
    return parts.length > 0 && parts.every((part) => satisfiesComparator(version, part));
  });
}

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

    this.initializeStore(options);

    if (options.watch) {
      this.startWatch();
    }

    this.events.addEventListener("change", () => {
      if (this.pending !== undefined) return;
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

  private initializeStore(options: Readonly<CachedConfOptions<T>>): void {
    const existing = this.readInitialDisk();
    const merged: T = Object.assign(createPlainObject(), structuredClone(this.defaultValues), existing);
    const hasDefaults = Object.keys(this.defaultValues).length > 0;
    const isMissingOnDisk = !fs.existsSync(this.path);
    this.cached = merged;

    if (isMissingOnDisk && hasDefaults) {
      this.ensureDirectory();
      this.writeSyncData(this.serialize(merged));
    }

    if (options.migrations && options.projectVersion) {
      this.runMigrations(options.migrations, options.projectVersion, options.beforeEachMigration);
    }
  }

  private runMigrations(
    migrations: Record<string, (store: CachedConf<T>) => void>,
    versionToMigrate: string,
    beforeEachMigration?: (store: CachedConf<T>, context: MigrationContext) => void
  ): void {
    const storedVersion = getProperty(this.current, MIGRATION_KEY, "0.0.0");
    let previousMigratedVersion = typeof storedVersion === "string" ? storedVersion : "0.0.0";
    const newerVersions = Object.keys(migrations).filter((candidate) => this.shouldPerformMigration(candidate, previousMigratedVersion, versionToMigrate));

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
        this.setInternal(MIGRATION_KEY, version);
        previousMigratedVersion = version;
        storeBackup = structuredClone(this.current);
      } catch (error) {
        this.commitWrite(toNullProtoStore(storeBackup));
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

  private readInitialDisk(): Record<string, unknown> {
    try {
      return this.readDiskRaw();
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      const backupPath = `${this.path}.damaged-${Date.now()}`;
      fs.renameSync(this.path, backupPath);
      log.error(`The config file could not be read, starting with default settings. The old file is kept at ${backupPath}`, error);
      return createPlainObject();
    }
  }

  private readFromDisk(): T {
    const raw = this.readDiskRaw();
    const base = structuredClone(this.defaultValues);
    for (const key of Object.keys(base)) {
      if (!Object.hasOwn(raw, key)) Reflect.deleteProperty(base, key);
    }
    return Object.assign(createPlainObject(), base, raw);
  }

  private get current(): T {
    return (this.cached ??= this.readFromDisk());
  }

  private serialize(value: unknown): string {
    return JSON.stringify(value, undefined, "\t");
  }

  private ensureDirectory(): void {
    fs.mkdirSync(path.dirname(this.path), { recursive: true });
  }

  private writeSyncData(data: string): void {
    this.ensureDirectory();
    if (process.env.SNAP) {
      fs.writeFileSync(this.path, data, { mode: this.fileMode });
    } else {
      try {
        atomicWriteFileSync(this.path, data, { mode: this.fileMode });
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "EXDEV") {
          fs.writeFileSync(this.path, data, { mode: this.fileMode });
        } else {
          throw error;
        }
      }
    }
    this.written = fs.statSync(this.path, { throwIfNoEntry: false });
  }

  private commitWrite(next: T): void {
    stallTasks.timeSync("conf write", () => {
      const serialized = this.serialize(next);
      this.pending = serialized;
      this.cached = toNullProtoStore(next);
    });
    if (!this.isDeferWrites) {
      this.flushSyncNow();
    } else {
      this.writing ??= this.drain();
    }
    this.events.dispatchEvent(new Event("change"));
  }

  private flushSyncNow(): void {
    if (this.pending === undefined) return;
    const data = this.pending;
    stallTasks.timeSync("conf flush", () => this.writeSyncData(data));
    if (!this.writing) this.pending = undefined;
  }

  private setInternal(key: string, value: unknown): void {
    const next = toNullProtoStore(this.current);
    setProperty(next, key, value);
    this.commitWrite(next);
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
    const assign = (targetKey: string, targetValue: unknown) => {
      checkValueType(targetKey, targetValue);
      if (this.isDotNotation) {
        setProperty(next, targetKey, targetValue);
      } else {
        if (targetKey === "__proto__" || targetKey === "constructor" || targetKey === "prototype") return;
        Reflect.set(next, targetKey, targetValue);
      }
    };

    if (typeof key === "object") {
      for (const [entryKey, entryValue] of Object.entries(key)) {
        assign(entryKey, entryValue);
      }
    } else {
      assign(key, value);
    }

    this.commitWrite(next);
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
    this.commitWrite(next);
  }

  reset(...keys: (keyof T)[]): void {
    const next = toNullProtoStore(this.current);
    for (const key of keys) {
      const name = String(key);
      if (Object.hasOwn(this.defaultValues, name)) {
        Reflect.set(next, name, structuredClone(this.defaultValues[name]));
      } else {
        Reflect.deleteProperty(next, name);
      }
    }
    this.commitWrite(next);
  }

  clear(): void {
    const next: T = Object.assign(createPlainObject(), structuredClone(this.defaultValues));
    if (Object.hasOwn(this.current, INTERNAL_KEY)) {
      Reflect.set(next, INTERNAL_KEY, structuredClone(this.current[INTERNAL_KEY]));
    }
    this.commitWrite(next);
  }

  get size(): number {
    return Object.keys(this.current).filter((key) => !isReservedKeyPath(key)).length;
  }

  get store(): T {
    return toNullProtoStore(this.current);
  }

  set store(value: T) {
    const next = toNullProtoStore(value);
    if (!Object.hasOwn(next, INTERNAL_KEY) && Object.hasOwn(this.current, INTERNAL_KEY)) {
      Reflect.set(next, INTERNAL_KEY, structuredClone(this.current[INTERNAL_KEY]));
    }
    this.commitWrite(next);
  }

  onDidChange<Key extends keyof T & string>(key: Key, callback: StoreChangeCallback<T[Key]>): StoreUnsubscribe;
  onDidChange<Value = unknown>(key: string, callback: StoreChangeCallback<Value>): StoreUnsubscribe;
  onDidChange<Value = unknown>(key: string, callback: StoreChangeCallback<Value>): StoreUnsubscribe {
    let currentValue = this.get<Value>(key);
    const onChange = () => {
      const oldValue = currentValue;
      const newValue = this.get<Value>(key);
      if (isDeepStrictEqual(newValue, oldValue)) return;
      currentValue = newValue;
      callback.call(this, newValue, oldValue);
    };
    this.events.addEventListener("change", onChange);
    return () => {
      this.events.removeEventListener("change", onChange);
    };
  }

  onDidAnyChange(callback: StoreAnyChangeCallback<T>): StoreUnsubscribe {
    let currentValue = this.store;
    const onChange = () => {
      const oldValue = currentValue;
      const newValue = this.store;
      if (isDeepStrictEqual(newValue, oldValue)) return;
      currentValue = newValue;
      callback.call(this, newValue, oldValue);
    };
    this.events.addEventListener("change", onChange);
    return () => {
      this.events.removeEventListener("change", onChange);
    };
  }

  *[Symbol.iterator](): IterableIterator<[string, unknown]> {
    for (const [key, value] of Object.entries(this.current)) {
      if (!isReservedKeyPath(key)) {
        yield [key, cloneValue(value)];
      }
    }
  }

  flush(): Promise<void> {
    return this.writing ?? Promise.resolve();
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

  private startWatch(): void {
    this.ensureDirectory();
    if (!fs.existsSync(this.path)) {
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

  private async drain(): Promise<void> {
    try {
      while (this.pending !== undefined && this.isDeferWrites) {
        const data = this.pending;
        this.ensureDirectory();
        await writeFile(this.path, data, { mode: this.fileMode });
        this.written = await fs.promises.stat(this.path);
        if (this.pending === data) this.pending = undefined;
      }
    } catch (error) {
      log.error("Failed to write config file", error);
    }
    this.writing = undefined;
    if (!this.isDeferWrites) this.flushSync();
  }
}
