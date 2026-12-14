import { randomBytes } from "node:crypto";
import { rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { mainFetch } from "../../net-fetch";

export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const LIST_FETCH_TIMEOUT_MS = 15_000;

export const LEGACY_CACHE_FILES = ["adblocker-engine.bin"];

export const ENGINE_CONFIG = { enableCompression: true, loadCosmeticFilters: false };

const COSMETIC_RULE_PATTERN = /##|#@#|#\?#|#\$#|#@\$#|#@\?#/;
const ALLOWED_FILTER_DOMAINS =
  /(?:^|\.)(?:youtube\.com|youtu\.be|google\.com|ytimg\.com|googlevideo\.com|ggpht\.com|googleusercontent\.com|googleapis\.com|gstatic\.com)$/i;

function isRelevantNetworkLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed === "" || trimmed.startsWith("!") || trimmed.startsWith("[")) return false;
  if (COSMETIC_RULE_PATTERN.test(trimmed)) return false;

  const dollar = trimmed.lastIndexOf("$");
  if (dollar > 0) {
    const options = trimmed.slice(dollar + 1).split(",");
    for (const option of options) {
      if (!option.startsWith("domain=")) continue;
      const domains = option.slice(7).split("|");
      let hasPositive = false;
      let hasAllowedPositive = false;
      for (const domain of domains) {
        if (domain === "" || domain.startsWith("~")) continue;
        hasPositive = true;
        if (ALLOWED_FILTER_DOMAINS.test(domain)) {
          hasAllowedPositive = true;
          break;
        }
      }
      if (hasPositive && !hasAllowedPositive) return false;
    }
  }

  return true;
}

export function filterNetworkFilterList(rawText: string): string {
  const kept: string[] = [];
  for (const line of rawText.split(/\r?\n/)) {
    if (isRelevantNetworkLine(line)) kept.push(line.trim());
  }
  return kept.join("\n");
}

const pendingWrites = new Map<string, Promise<void>>();

export function isCacheStale(mtimeMs: number, now: number): boolean {
  const age = now - mtimeMs;

  return age < 0 || age > CACHE_MAX_AGE_MS;
}

export function fetchFilterList(url: string): Promise<Response> {
  return mainFetch(url, { signal: AbortSignal.timeout(LIST_FETCH_TIMEOUT_MS) });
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
