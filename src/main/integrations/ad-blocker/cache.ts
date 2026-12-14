import { randomBytes } from "node:crypto";
import { rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { mainFetch } from "../../net-fetch";

export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const LIST_FETCH_TIMEOUT_MS = 15_000;

export const CACHE_FILE_NAME = "adblocker-engine-ytm.bin";

export const LEGACY_CACHE_FILES = ["adblocker-engine.bin", "adblocker-engine-network.bin"];

export const ENGINE_CONFIG = {
  enableCompression: true,
  loadCosmeticFilters: false,
  loadGenericCosmeticsFilters: false,
  loadExtendedSelectors: false,
  enableHtmlFiltering: false,
  loadPreprocessors: false,
};

const COSMETIC_RULE_PATTERN = /##|#@#|#\?#|#\$#|#@\$#|#@\?#/;
const ALLOWED_FILTER_DOMAINS =
  /(?:^|\.)(?:youtube\.com|youtu\.be|google\.com|ytimg\.com|googlevideo\.com|ggpht\.com|googleusercontent\.com|googleapis\.com|gstatic\.com)$/i;
const RELEVANT_AD_HOSTS =
  /youtube|youtu\.be|googlevideo|ytimg|ggpht|google|gstatic|doubleclick|2mdn|gvt1|gvt2|withyoutube|yt\.be|adservice|pagead|gampad|imasdk|firebase|crashlytics|app-measurement|ampproject|admeld|admob|invitemedia|teracent|feedburner|adsrvr|adnxs|criteo|scorecardresearch|comscore|moatads|iasds01|doubleverify|innovid|flashtalking|extremereach|serving-sys|sizmek|quantserve|chartbeat|demdex|krxd|bluekai|rlcdn|adform|pubmatic|rubiconproject|openx|taboola|outbrain/i;
const HEADER_MODIFIER_PATTERN = /(?:^|,)(?:csp|permissions|removeparam)=/i;

function extractAnchoredHost(rule: string): string | null {
  const body = rule.startsWith("@@") ? rule.slice(2) : rule;
  const domainAnchor = /^\|\|([a-z0-9.-]+)/i.exec(body);
  if (domainAnchor?.[1]) return domainAnchor[1];
  const urlAnchor = /^\|https?:\/\/([a-z0-9.-]+)/i.exec(body);
  if (urlAnchor?.[1]) return urlAnchor[1];
  return null;
}

function isRelevantNetworkLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed === "" || trimmed.startsWith("!") || trimmed.startsWith("[")) return false;
  if (COSMETIC_RULE_PATTERN.test(trimmed)) return false;

  const dollar = trimmed.lastIndexOf("$");
  let hasAllowedDomainScope = false;
  if (dollar > 0) {
    const rawOptions = trimmed.slice(dollar + 1);
    const options = rawOptions.split(",");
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
      if (hasAllowedPositive) hasAllowedDomainScope = true;
    }
    if (HEADER_MODIFIER_PATTERN.test(rawOptions) && !hasAllowedDomainScope) {
      const anchored = extractAnchoredHost(trimmed.slice(0, dollar));
      if (anchored === null || !RELEVANT_AD_HOSTS.test(anchored)) return false;
    }
  }

  const rulePattern = dollar > 0 ? trimmed.slice(0, dollar) : trimmed;
  const anchoredHost = extractAnchoredHost(rulePattern);
  if (anchoredHost !== null && !hasAllowedDomainScope && !RELEVANT_AD_HOSTS.test(anchoredHost)) {
    return false;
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
