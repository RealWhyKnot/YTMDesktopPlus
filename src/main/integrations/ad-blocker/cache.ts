import { randomBytes } from "node:crypto";
import { rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const LIST_FETCH_TIMEOUT_MS = 15_000;

export const LEGACY_CACHE_FILES = ["adblocker-engine.bin"];

export const ENGINE_CONFIG = { enableCompression: true, loadCosmeticFilters: false };

const pendingWrites = new Map<string, Promise<void>>();

export function isCacheStale(mtimeMs: number, now: number): boolean {
  const age = now - mtimeMs;

  return age < 0 || age > CACHE_MAX_AGE_MS;
}

export function fetchFilterList(url: string): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(LIST_FETCH_TIMEOUT_MS) });
}

async function writeCacheFileOnce(file: string, data: Uint8Array): Promise<void> {
  const staging = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writeFile(staging, data);
    await rename(staging, file);
  } catch (error) {
    await removeStaging(staging);
    throw error;
  }
}

export function writeCacheFile(file: string, data: Uint8Array): Promise<void> {
  const key = path.resolve(file);
  const previous = pendingWrites.get(key);
  const run = () => writeCacheFileOnce(file, data);
  const current = previous ? previous.then(run, run) : run();
  const clear = () => {
    if (pendingWrites.get(key) === settled) pendingWrites.delete(key);
  };
  const settled = current.then(clear, clear);
  pendingWrites.set(key, settled);
  return current;
}

async function removeStaging(staging: string): Promise<void> {
  try {
    await unlink(staging);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      console.warn(`[ad-blocker] Could not remove staging file ${staging}`, error);
    }
  }
}
