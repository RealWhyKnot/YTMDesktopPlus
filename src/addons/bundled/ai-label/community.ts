import { readFile, rename, writeFile } from "node:fs/promises";
import { isRecord } from "~shared/unknown";
import { artistKey, type Track } from "./rules";

export const ZOUNDHUB_URL = "https://zoundhub.com/data/artists-all.json";
export const LOVED_MUSIC_URL = "https://loved.music/ai-artists.json";
export const SOUL_OVER_AI_URL = "https://raw.githubusercontent.com/xoundbyte/soul-over-ai/main/dist/artists.json";

export const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const RETRY_BACKOFF_MS = 30 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 20_000;
export const MAX_BODY_BYTES = 10 * 1024 * 1024;

const CACHE_VERSION = 1;
const MIN_ARTIST_KEY_LENGTH = 5;
const CHANNEL_ID_PATTERN = /^UC[\w-]{20,64}$/;
const TOPIC_SUFFIX = /\s*-\s*topic$/i;

export type CommunityFetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

type CommunityLog = { warn(...details: unknown[]): void };

export type CommunityStatus = {
  artistCount: number;
  channelCount: number;
  updatedAt: number;
  refreshing: boolean;
  lastError: string | null;
};

export type CommunityListOptions = {
  file: string | null;
  log: CommunityLog;
  fetchFn?: CommunityFetch;
  allowNetwork?: boolean;
  onChange?: () => void;
};

type CommunityEtags = {
  zoundhub?: string;
  soulOverAi?: string;
};

type CommunitySources = {
  zoundhub: string[];
  lovedMusic: string[];
  soulOverAiChannels: string[];
};

type FeedOutcome<Value> = { kind: "updated"; items: Value; etag?: string } | { kind: "not-modified"; etag?: string };

export type CommunityList = ReturnType<typeof createCommunityList>;

function normalizeNames(values: unknown[]): string[] {
  const unique = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const key = artistKey(value);
    if (key.length >= MIN_ARTIST_KEY_LENGTH) unique.add(key);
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

export function parseZoundhub(data: unknown): string[] {
  if (!isRecord(data) || !Array.isArray(data.artists)) throw new Error("Unexpected Zoundhub response");
  const unique = new Set<string>();
  for (const entry of data.artists) {
    if (!isRecord(entry) || entry.rating !== 5 || typeof entry.name !== "string") continue;
    const key = artistKey(entry.name);
    if (key.length >= MIN_ARTIST_KEY_LENGTH) unique.add(key);
  }
  return [...unique];
}

export function parseLovedMusic(data: unknown): string[] {
  if (!isRecord(data) || !Array.isArray(data.artists)) throw new Error("Unexpected loved.music response");
  const unique = new Set<string>();
  for (const entry of data.artists) {
    if (!isRecord(entry) || typeof entry.name !== "string") continue;
    const key = artistKey(entry.name);
    if (key.length >= MIN_ARTIST_KEY_LENGTH) unique.add(key);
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

async function cancelBody(body: ReadableStream<Uint8Array> | ReadableStreamDefaultReader<Uint8Array>, log: CommunityLog): Promise<void> {
  try {
    await body.cancel();
  } catch (error: unknown) {
    log.warn("Cancelling oversized community list stream failed", error);
  }
}

async function readJsonWithLimit(response: Response, maxBytes: number, log: CommunityLog): Promise<unknown> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      if (response.body) await cancelBody(response.body, log);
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
        await cancelBody(reader, log);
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
  fetchFn: CommunityFetch,
  url: string,
  etag: string | undefined,
  signal: AbortSignal,
  log: CommunityLog,
  parse: (data: unknown) => Value
): Promise<FeedOutcome<Value>> {
  const init: RequestInit = {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal,
    ...(etag ? { headers: { "If-None-Match": etag } } : {}),
  };
  const response = await fetchFn(url, init);
  const rawEtag = response.headers.get("etag")?.trim();
  const responseEtag = rawEtag !== undefined && rawEtag !== "" ? rawEtag : undefined;
  if (response.status === 304) return { kind: "not-modified", etag: responseEtag ?? etag };
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  const data = await readJsonWithLimit(response, MAX_BODY_BYTES, log);
  return { kind: "updated", items: parse(data), etag: responseEtag };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createCommunityList(options: CommunityListOptions) {
  const { file, log } = options;
  const fetchFn: CommunityFetch = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
  const isNetworkAllowed = options.allowNetwork ?? (!process.env.YTMD_TEST && !process.env.YTMD_TEST_PROFILE);

  let names = new Set<string>();
  let channelIds = new Set<string>();
  let updatedAt = 0;
  let etags: CommunityEtags = {};
  let sources: CommunitySources = { zoundhub: [], lovedMusic: [], soulOverAiChannels: [] };
  let isRefreshing = false;
  let lastError: string | null = null;
  let retryAt = 0;
  let isDisposed = false;
  const isGone = () => isDisposed;
  let activeController: AbortController | null = null;
  let loading: Promise<void> | null = null;
  let inFlight: Promise<void> | null = null;
  let writing: Promise<void> = Promise.resolve();

  const rebuildSets = () => {
    names = new Set([...sources.zoundhub, ...sources.lovedMusic]);
    channelIds = new Set(sources.soulOverAiChannels);
  };

  const persist = () => {
    if (!file || isGone()) return Promise.resolve();
    const payload = JSON.stringify({ version: CACHE_VERSION, updatedAt, etags, sources });
    writing = writing
      .then(async () => {
        if (isGone()) return;
        const staging = `${file}.tmp`;
        await writeFile(staging, payload, "utf8");
        await rename(staging, file);
      })
      .catch((error: unknown) => log.warn("Saving community AI artist list failed", error));
    return writing;
  };

  const loadFromDisk = async () => {
    if (!file) return;
    let text: string;
    try {
      text = await readFile(file, "utf8");
    } catch (error: unknown) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) log.warn("Reading community AI artist list failed", error);
      return;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      if (!isRecord(parsed) || parsed.version !== CACHE_VERSION) {
        log.warn("Saved community AI artist list has an unexpected format; starting fresh");
        return;
      }
      updatedAt = typeof parsed.updatedAt === "number" && Number.isFinite(parsed.updatedAt) && parsed.updatedAt >= 0 ? parsed.updatedAt : 0;
      const savedEtags = isRecord(parsed.etags) ? parsed.etags : {};
      etags = {
        ...(typeof savedEtags.zoundhub === "string" && savedEtags.zoundhub.trim() !== "" ? { zoundhub: savedEtags.zoundhub.trim() } : {}),
        ...(typeof savedEtags.soulOverAi === "string" && savedEtags.soulOverAi.trim() !== "" ? { soulOverAi: savedEtags.soulOverAi.trim() } : {}),
      };
      const savedSources = isRecord(parsed.sources) ? parsed.sources : {};
      sources = {
        zoundhub: Array.isArray(savedSources.zoundhub) ? normalizeNames(savedSources.zoundhub) : [],
        lovedMusic: Array.isArray(savedSources.lovedMusic) ? normalizeNames(savedSources.lovedMusic) : [],
        soulOverAiChannels: Array.isArray(savedSources.soulOverAiChannels) ? normalizeChannels(savedSources.soulOverAiChannels) : [],
      };
      rebuildSets();
    } catch (error: unknown) {
      log.warn("Saved community AI artist list is unreadable; starting fresh", error);
    }
  };

  const runRefresh = async (isForced: boolean): Promise<void> => {
    if (loading) await loading;
    if (isGone() || !isNetworkAllowed) return;
    const now = Date.now();
    if (!isForced) {
      if (retryAt > now) return;
      if (updatedAt > 0 && now - updatedAt < REFRESH_INTERVAL_MS) return;
    }

    const controller = new AbortController();
    activeController = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]);

    isRefreshing = true;
    options.onChange?.();

    try {
      const [zoundhubResult, lovedMusicResult, soulOverAiResult] = await Promise.allSettled([
        fetchFeed(fetchFn, ZOUNDHUB_URL, etags.zoundhub, signal, log, parseZoundhub),
        fetchFeed(fetchFn, LOVED_MUSIC_URL, undefined, signal, log, parseLovedMusic),
        fetchFeed(fetchFn, SOUL_OVER_AI_URL, etags.soulOverAi, signal, log, parseSoulOverAi),
      ]);

      if (isGone() || controller.signal.aborted) return;

      let hasChanges = false;
      const errors: string[] = [];

      if (zoundhubResult.status === "fulfilled") {
        if (zoundhubResult.value.kind === "updated") {
          sources = { ...sources, zoundhub: zoundhubResult.value.items };
          hasChanges = true;
        }
        if (zoundhubResult.value.etag !== etags.zoundhub) {
          etags = zoundhubResult.value.etag
            ? { ...etags, zoundhub: zoundhubResult.value.etag }
            : { ...(etags.soulOverAi ? { soulOverAi: etags.soulOverAi } : {}) };
          hasChanges = true;
        }
      } else {
        errors.push(`zoundhub: ${errorMessage(zoundhubResult.reason)}`);
      }

      if (lovedMusicResult.status === "fulfilled") {
        if (lovedMusicResult.value.kind === "updated") {
          sources = { ...sources, lovedMusic: lovedMusicResult.value.items };
          hasChanges = true;
        }
      } else {
        errors.push(`loved.music: ${errorMessage(lovedMusicResult.reason)}`);
      }

      if (soulOverAiResult.status === "fulfilled") {
        if (soulOverAiResult.value.kind === "updated") {
          sources = { ...sources, soulOverAiChannels: soulOverAiResult.value.items };
          hasChanges = true;
        }
        if (soulOverAiResult.value.etag !== etags.soulOverAi) {
          etags = soulOverAiResult.value.etag
            ? { ...etags, soulOverAi: soulOverAiResult.value.etag }
            : { ...(etags.zoundhub ? { zoundhub: etags.zoundhub } : {}) };
          hasChanges = true;
        }
      } else {
        errors.push(`soul-over-ai: ${errorMessage(soulOverAiResult.reason)}`);
      }

      if (hasChanges) rebuildSets();

      if (errors.length === 0) {
        updatedAt = Date.now();
        lastError = null;
        retryAt = 0;
        hasChanges = true;
      } else {
        lastError = errors.join("; ");
        retryAt = Date.now() + RETRY_BACKOFF_MS;
        log.warn("Community AI artist list refresh failed", lastError);
      }

      if (hasChanges) await persist();
    } finally {
      isRefreshing = false;
      if (activeController === controller) activeController = null;
      if (!isGone()) options.onChange?.();
    }
  };

  return {
    load(): Promise<void> {
      if (isGone()) return Promise.resolve();
      if (loading) return loading;
      loading = loadFromDisk().finally(() => {
        loading = null;
      });
      return loading;
    },
    refresh(refreshOptions?: { force?: boolean }): Promise<void> {
      if (isGone() || !isNetworkAllowed) return Promise.resolve();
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
      if (key.length >= MIN_ARTIST_KEY_LENGTH && names.has(key)) return true;
      const stripped = artistKey(track.artist.replace(TOPIC_SUFFIX, ""));
      return stripped.length >= MIN_ARTIST_KEY_LENGTH && names.has(stripped);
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
