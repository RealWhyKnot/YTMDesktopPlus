import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { rename, unlink, writeFile } from "node:fs/promises";
import { mainFetch } from "../../../main/net-fetch";
import { isRecord } from "~shared/unknown";
import { canUseCommunityWorker, runCommunityWorker, type CommunitySourceOutcome, type CommunityWorkerEtags } from "./community-worker";
import { CHANNEL_ID_PATTERN, MIN_COMMUNITY_ARTIST_KEY_LENGTH, TOPIC_SUFFIX, artistKey, type Track } from "./rules";

export const ZOUNDHUB_URL = "https://zoundhub.com/data/artists-all.json";
export const LOVED_MUSIC_URL = "https://loved.music/ai-artists.json";
export const SOUL_OVER_AI_URL = "https://raw.githubusercontent.com/xoundbyte/soul-over-ai/main/dist/artists.json";

export const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const RETRY_BACKOFF_MS = 30 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 20_000;
export const MAX_BODY_BYTES = 10 * 1024 * 1024;

const CACHE_VERSION = 1;

export type CommunityFetch = (input: string | URL | Request, requestOptions?: RequestInit) => Promise<Response>;

export type CommunityLog = { info(...details: unknown[]): void; warn(...details: unknown[]): void };

export type CommunityStatus = {
  artistCount: number;
  channelCount: number;
  updatedAt: number;
  refreshing: boolean;
  lastError: string | null;
};

export type CommunityChangeEvent = { dataChanged: boolean };

export type CommunityListOptions = {
  file: string | null;
  log: CommunityLog;
  fetcher?: CommunityFetch;
  allowNetwork?: boolean;
  onChange?: (event: CommunityChangeEvent) => void;
};

export type CommunityEtags = CommunityWorkerEtags;

export type CommunitySources = {
  zoundhub: string[];
  lovedMusic: string[];
  soulOverAiChannels: string[];
};

export type CommunityCacheSnapshot = {
  updatedAt: number;
  etags: CommunityEtags;
  sources: CommunitySources;
};

export type CommunityFeedBatch = {
  sources: CommunitySources;
  etags: CommunityEtags;
  hasSourceChanges: boolean;
  shouldPersist: boolean;
  errors: string[];
  outcomes: {
    zoundhub: CommunitySourceOutcome;
    lovedMusic: CommunitySourceOutcome;
    soulOverAi: CommunitySourceOutcome;
  };
};

type FeedOutcome<Value> = { kind: "updated"; items: Value; etag?: string } | { kind: "not-modified"; etag?: string };

export type CommunityList = ReturnType<typeof createCommunityList>;

function normalizeNames(values: unknown[]): string[] {
  const unique = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const key = artistKey(value);
    if (key.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH) unique.add(key);
  }
  return [...unique];
}

function normalizeChannels(values: unknown[]): string[] {
  const unique = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (CHANNEL_ID_PATTERN.test(trimmed)) unique.add(trimmed);
  }
  return [...unique];
}

function stringList(values: unknown[]): string[] {
  const result: string[] = [];
  for (const value of values) {
    if (typeof value === "string" && value !== "") result.push(value);
  }
  return result;
}

export function parseZoundhub(data: unknown): string[] {
  if (!isRecord(data) || !Array.isArray(data.artists)) throw new Error("Unexpected Zoundhub response");
  const conflicted = new Set<string>();
  const unique = new Set<string>();
  for (const entry of data.artists) {
    if (!isRecord(entry) || typeof entry.name !== "string") continue;
    const key = artistKey(entry.name);
    if (key.length < MIN_COMMUNITY_ARTIST_KEY_LENGTH) continue;
    if (entry.rating === 5) unique.add(key);
    else if (typeof entry.rating === "number" && entry.rating < 5) conflicted.add(key);
  }
  for (const key of conflicted) unique.delete(key);
  return [...unique];
}

export function parseLovedMusic(data: unknown): string[] {
  if (!isRecord(data) || !Array.isArray(data.artists)) throw new Error("Unexpected loved.music response");
  const unique = new Set<string>();
  for (const entry of data.artists) {
    if (!isRecord(entry) || typeof entry.name !== "string") continue;
    const key = artistKey(entry.name);
    if (key.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH) unique.add(key);
  }
  return [...unique];
}

export function parseSoulOverAi(data: unknown): string[] {
  if (!Array.isArray(data)) throw new Error("Unexpected soul-over-ai response");
  const unique = new Set<string>();
  for (const entry of data) {
    if (!isRecord(entry) || entry.removed === true || typeof entry.youtube !== "string") continue;
    const channelId = entry.youtube.trim();
    if (CHANNEL_ID_PATTERN.test(channelId)) unique.add(channelId);
  }
  return [...unique];
}

async function cancelBody(
  body: ReadableStream<Uint8Array> | ReadableStreamDefaultReader<Uint8Array> | null,
  log: CommunityLog,
  reason = "Cancelling community list stream failed"
): Promise<void> {
  if (!body) return;
  try {
    await body.cancel();
  } catch (error: unknown) {
    log.warn(reason, error);
  }
}

async function readJsonWithLimit(response: Response, maxBytes: number, log: CommunityLog): Promise<unknown> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      await cancelBody(response.body, log, "Cancelling oversized community list stream failed");
      throw new Error(`Community list response exceeded ${maxBytes} bytes`);
    }
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) throw new Error(`Community list response exceeded ${maxBytes} bytes`);
    const parsed: unknown = JSON.parse(text);
    return parsed;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    for (let result = await reader.read(); !result.done; result = await reader.read()) {
      totalBytes += result.value.byteLength;
      if (totalBytes > maxBytes) {
        await cancelBody(reader, log, "Cancelling oversized community list stream failed");
        throw new Error(`Community list response exceeded ${maxBytes} bytes`);
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks, totalBytes).toString("utf8"));
  return parsed;
}

async function fetchFeed<Value>(
  fetcher: CommunityFetch,
  url: string,
  etag: string | undefined,
  signal: AbortSignal,
  log: CommunityLog,
  parse: (data: unknown) => Value
): Promise<FeedOutcome<Value>> {
  const requestOptions: RequestInit = {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal,
    ...(etag ? { headers: { "If-None-Match": etag } } : {}),
  };
  const response = await fetcher(url, requestOptions);
  const rawEtag = response.headers.get("etag")?.trim();
  const responseEtag = rawEtag !== undefined && rawEtag !== "" ? rawEtag : undefined;
  if (response.status === 304) {
    await cancelBody(response.body, log);
    return { kind: "not-modified", etag: responseEtag ?? etag };
  }
  if (!response.ok) {
    await cancelBody(response.body, log);
    throw new Error(`HTTP ${response.status} from ${url}`);
  }
  const data = await readJsonWithLimit(response, MAX_BODY_BYTES, log);
  return { kind: "updated", items: parse(data), etag: responseEtag };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sameSet(left: Set<string>, right: Set<string>): boolean {
  if (left.size !== right.size) return false;
  for (const item of left) {
    if (!right.has(item)) return false;
  }
  return true;
}

function sourceOutcome<Value>(result: PromiseSettledResult<FeedOutcome<Value>>): CommunitySourceOutcome {
  if (result.status !== "fulfilled") return "failed";
  return result.value.kind === "updated" ? "updated" : "304";
}

export function readCommunityCache(file: string, log: CommunityLog): Promise<CommunityCacheSnapshot | null> {
  if (!existsSync(file)) return Promise.resolve(null);
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error: unknown) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) log.warn("Reading community AI artist list failed", error);
    return Promise.resolve(null);
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed) || parsed.version !== CACHE_VERSION) {
      log.warn("Saved community AI artist list has an unexpected format; starting fresh");
      return Promise.resolve(null);
    }
    const updatedAt = typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt) && parsed.updatedAt >= 0 ? parsed.updatedAt : 0;
    const savedEtags = isRecord(parsed.etags) ? parsed.etags : {};
    const etags: CommunityEtags = {
      ...(typeof savedEtags.zoundhub === "string" && savedEtags.zoundhub.trim() !== "" ? { zoundhub: savedEtags.zoundhub.trim() } : {}),
      ...(typeof savedEtags.soulOverAi === "string" && savedEtags.soulOverAi.trim() !== "" ? { soulOverAi: savedEtags.soulOverAi.trim() } : {}),
    };
    const savedSources = isRecord(parsed.sources) ? parsed.sources : {};
    const isPreNormalized = parsed.normalized === true;
    const sources: CommunitySources = {
      zoundhub: Array.isArray(savedSources.zoundhub) ? (isPreNormalized ? stringList(savedSources.zoundhub) : normalizeNames(savedSources.zoundhub)) : [],
      lovedMusic: Array.isArray(savedSources.lovedMusic)
        ? isPreNormalized
          ? stringList(savedSources.lovedMusic)
          : normalizeNames(savedSources.lovedMusic)
        : [],
      soulOverAiChannels: Array.isArray(savedSources.soulOverAiChannels)
        ? isPreNormalized
          ? stringList(savedSources.soulOverAiChannels)
          : normalizeChannels(savedSources.soulOverAiChannels)
        : [],
    };
    return Promise.resolve({ updatedAt, etags, sources });
  } catch (error: unknown) {
    log.warn("Saved community AI artist list is unreadable; starting fresh", error);
    return Promise.resolve(null);
  }
}

export async function writeCommunityCache(file: string, snapshot: CommunityCacheSnapshot, log: CommunityLog): Promise<void> {
  const payload = JSON.stringify({
    version: CACHE_VERSION,
    normalized: true,
    updatedAt: snapshot.updatedAt,
    etags: snapshot.etags,
    sources: snapshot.sources,
  });
  const staging = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(staging, payload, "utf8");
    await rename(staging, file);
  } catch (error: unknown) {
    await unlink(staging).catch((cleanupError: unknown) => log.warn("Removing temporary community AI artist list file failed", cleanupError));
    throw error;
  }
}

export async function fetchCommunityFeeds(options: {
  fetcher: CommunityFetch;
  etags: CommunityEtags;
  sources: CommunitySources;
  signal: AbortSignal;
  log: CommunityLog;
}): Promise<CommunityFeedBatch> {
  const { fetcher, signal, log } = options;
  let etags = options.etags;
  let sources = options.sources;

  const [zoundhubResult, lovedMusicResult, soulOverAiResult] = await Promise.allSettled([
    fetchFeed(fetcher, ZOUNDHUB_URL, etags.zoundhub, signal, log, parseZoundhub),
    fetchFeed(fetcher, LOVED_MUSIC_URL, undefined, signal, log, parseLovedMusic),
    fetchFeed(fetcher, SOUL_OVER_AI_URL, etags.soulOverAi, signal, log, parseSoulOverAi),
  ]);

  let hasSourceChanges = false;
  let shouldPersist = false;
  const errors: string[] = [];

  if (zoundhubResult.status === "fulfilled") {
    if (zoundhubResult.value.kind === "updated") {
      sources = { ...sources, zoundhub: zoundhubResult.value.items };
      hasSourceChanges = true;
      shouldPersist = true;
    }
    if (zoundhubResult.value.etag !== etags.zoundhub) {
      etags = zoundhubResult.value.etag ? { ...etags, zoundhub: zoundhubResult.value.etag } : { ...(etags.soulOverAi ? { soulOverAi: etags.soulOverAi } : {}) };
      shouldPersist = true;
    }
  } else {
    errors.push(`zoundhub: ${errorMessage(zoundhubResult.reason)}`);
  }

  if (lovedMusicResult.status === "fulfilled") {
    if (lovedMusicResult.value.kind === "updated") {
      sources = { ...sources, lovedMusic: lovedMusicResult.value.items };
      hasSourceChanges = true;
      shouldPersist = true;
    }
  } else {
    errors.push(`loved.music: ${errorMessage(lovedMusicResult.reason)}`);
  }

  if (soulOverAiResult.status === "fulfilled") {
    if (soulOverAiResult.value.kind === "updated") {
      sources = { ...sources, soulOverAiChannels: soulOverAiResult.value.items };
      hasSourceChanges = true;
      shouldPersist = true;
    }
    if (soulOverAiResult.value.etag !== etags.soulOverAi) {
      etags = soulOverAiResult.value.etag ? { ...etags, soulOverAi: soulOverAiResult.value.etag } : { ...(etags.zoundhub ? { zoundhub: etags.zoundhub } : {}) };
      shouldPersist = true;
    }
  } else {
    errors.push(`soul-over-ai: ${errorMessage(soulOverAiResult.reason)}`);
  }

  return {
    sources,
    etags,
    hasSourceChanges,
    shouldPersist,
    errors,
    outcomes: {
      zoundhub: sourceOutcome(zoundhubResult),
      lovedMusic: sourceOutcome(lovedMusicResult),
      soulOverAi: sourceOutcome(soulOverAiResult),
    },
  };
}

export function createCommunityList(options: CommunityListOptions) {
  const { file, log } = options;
  const hasCustomFetcher = options.fetcher !== undefined;
  const fetcher: CommunityFetch = options.fetcher ?? mainFetch;
  const isTestEnvironment = Boolean(process.env.YTMD_TEST) || Boolean(process.env.YTMD_TEST_PROFILE);
  const isNetworkAllowed = options.allowNetwork ?? !isTestEnvironment;

  let names = new Set<string>();
  let channelIds = new Set<string>();
  let updatedAt = 0;
  let etags: CommunityEtags = {};
  let sources: CommunitySources | null = file === null ? { zoundhub: [], lovedMusic: [], soulOverAiChannels: [] } : null;
  let isRefreshing = false;
  let lastError: string | null = null;
  let retryAt = 0;
  let version = 0;
  let isDisposed = false;
  let activeController: AbortController | null = null;
  let loading: Promise<void> | null = null;
  let inFlight: Promise<void> | null = null;
  let writing: Promise<void> = Promise.resolve();

  const rebuildSets = (nextSources: CommunitySources) => {
    const nextNames = new Set<string>();
    for (const name of nextSources.zoundhub) nextNames.add(name);
    for (const name of nextSources.lovedMusic) nextNames.add(name);
    names = nextNames;
    channelIds = new Set(nextSources.soulOverAiChannels);
  };

  const persist = (nextSources: CommunitySources): Promise<boolean> => {
    if (!file || isDisposed) return Promise.resolve(false);
    const snapshot: CommunityCacheSnapshot = { updatedAt, etags, sources: nextSources };
    let isSaved = false;
    writing = writing
      .then(async () => {
        if (isDisposed) return;
        await writeCommunityCache(file, snapshot, log);
        isSaved = true;
      })
      .catch((error: unknown) => log.warn("Saving community AI artist list failed", error));
    return writing.then(() => isSaved);
  };

  const loadFromDisk = async (): Promise<boolean> => {
    if (!file) return false;
    const loaded = await readCommunityCache(file, log);
    if (loaded === null) return false;
    updatedAt = loaded.updatedAt;
    etags = loaded.etags;
    const previousNames = names;
    const previousChannelIds = channelIds;
    rebuildSets(loaded.sources);
    sources = null;
    const hasChanged = !sameSet(previousNames, names) || !sameSet(previousChannelIds, channelIds);
    if (hasChanged) version++;
    return hasChanged;
  };

  const runRefresh = async (isForced: boolean): Promise<void> => {
    if (loading) {
      await loading;
      if (isDisposed) return;
    }
    const now = Date.now();
    if (!isForced) {
      if (retryAt > now) return;
      if (updatedAt > 0 && now - updatedAt < REFRESH_INTERVAL_MS) return;
    }

    const controller = new AbortController();
    activeController = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]);

    isRefreshing = true;
    options.onChange?.({ dataChanged: false });
    let didDataChange = false;

    const isCancelled = () => isDisposed || controller.signal.aborted;

    try {
      if (!hasCustomFetcher && file !== null && canUseCommunityWorker()) {
        await writing;
        if (isCancelled()) return;
        const workerResult = await runCommunityWorker(file, controller.signal, FETCH_TIMEOUT_MS + 5_000);
        if (isCancelled()) return;
        if (workerResult !== null) {
          if (workerResult.hasSourceChanges) {
            didDataChange = await loadFromDisk();
            if (isCancelled()) return;
          } else {
            updatedAt = workerResult.updatedAt;
            etags = workerResult.etags;
          }
          if (workerResult.errors.length === 0) {
            lastError = null;
            retryAt = 0;
          } else {
            lastError = workerResult.errors.join("; ");
            retryAt = Date.now() + RETRY_BACKOFF_MS;
            log.warn("Community AI artist list refresh failed", lastError);
          }
          log.info(
            `Community AI artist list refreshed: ${names.size} artists, ${channelIds.size} channels ` +
              `(zoundhub=${workerResult.outcomes.zoundhub}, loved.music=${workerResult.outcomes.lovedMusic}, soul-over-ai=${workerResult.outcomes.soulOverAi})`
          );
          return;
        }
      }

      let baseSources: CommunitySources;
      let requestEtags: CommunityEtags = etags;
      let hasBaseFromStore = false;
      if (sources !== null) {
        baseSources = sources;
        hasBaseFromStore = true;
      } else if (file !== null) {
        const cached = await readCommunityCache(file, log);
        if (cached !== null) {
          baseSources = cached.sources;
          hasBaseFromStore = true;
        } else {
          baseSources = { zoundhub: [], lovedMusic: [], soulOverAiChannels: [] };
          requestEtags = {};
        }
      } else {
        baseSources = { zoundhub: [], lovedMusic: [], soulOverAiChannels: [] };
        requestEtags = {};
      }

      const batch = await fetchCommunityFeeds({ fetcher, etags: requestEtags, sources: baseSources, signal, log });
      if (isCancelled()) return;

      const updatedSources = batch.sources;
      let shouldPersist = batch.shouldPersist;
      const isPartialMissingRecovery = !hasBaseFromStore && batch.errors.length > 0 && (names.size > 0 || channelIds.size > 0);

      if (!isPartialMissingRecovery && (hasBaseFromStore || batch.hasSourceChanges)) {
        etags = batch.etags;
        if (batch.hasSourceChanges) {
          const previousNames = names;
          const previousChannelIds = channelIds;
          rebuildSets(updatedSources);
          didDataChange = !sameSet(previousNames, names) || !sameSet(previousChannelIds, channelIds);
          if (didDataChange) version++;
        }
      }

      if (batch.errors.length === 0) {
        updatedAt = Date.now();
        lastError = null;
        retryAt = 0;
        shouldPersist = true;
      } else {
        lastError = batch.errors.join("; ");
        retryAt = Date.now() + RETRY_BACKOFF_MS;
        log.warn("Community AI artist list refresh failed", lastError);
      }

      if (!isPartialMissingRecovery && (hasBaseFromStore || batch.hasSourceChanges)) {
        const isPersisted = shouldPersist ? await persist(updatedSources) : file !== null && existsSync(file);
        sources = isPersisted ? null : updatedSources;
      }
      log.info(
        `Community AI artist list refreshed: ${names.size} artists, ${channelIds.size} channels ` +
          `(zoundhub=${batch.outcomes.zoundhub}, loved.music=${batch.outcomes.lovedMusic}, soul-over-ai=${batch.outcomes.soulOverAi})`
      );
    } finally {
      isRefreshing = false;
      if (activeController === controller) activeController = null;
      if (!isDisposed) options.onChange?.({ dataChanged: didDataChange });
    }
  };

  return {
    load(): Promise<void> {
      if (isDisposed) return Promise.resolve();
      if (loading) return loading;
      loading = loadFromDisk()
        .then(() => undefined)
        .finally(() => {
          loading = null;
        });
      return loading;
    },
    refresh(refreshOptions?: { force?: boolean }): Promise<void> {
      if (isDisposed || !isNetworkAllowed) return Promise.resolve();
      if (inFlight) return inFlight;
      inFlight = runRefresh(refreshOptions?.force === true).finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
    hasMatch(track: Pick<Track, "artist" | "channelId">): boolean {
      const channelId = track.channelId?.trim();
      if (channelId && channelIds.has(channelId)) return true;
      const key = artistKey(track.artist);
      if (key.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH && names.has(key)) return true;
      if (!TOPIC_SUFFIX.test(track.artist)) return false;
      const stripped = artistKey(track.artist.replace(TOPIC_SUFFIX, ""));
      return stripped.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH && names.has(stripped);
    },
    get version() {
      return version;
    },
    snapshot(): { names: string[]; channelIds: string[] } {
      return { names: [...names], channelIds: [...channelIds] };
    },
    snapshotText(): { namesText: string; channelIdsText: string } {
      return { namesText: [...names].join("\n"), channelIdsText: [...channelIds].join("\n") };
    },
    status(): CommunityStatus {
      return {
        artistCount: names.size,
        channelCount: channelIds.size,
        updatedAt,
        refreshing: isRefreshing,
        lastError,
      };
    },
    dispose() {
      isDisposed = true;
      activeController?.abort();
      activeController = null;
    },
  };
}
