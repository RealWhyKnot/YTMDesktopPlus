import { isRecord } from "~shared/unknown";
import type { AiLabel } from "./label";
import { artistKey } from "./rules";

export type KnownLabel = Exclude<AiLabel, "unknown">;
export type CachedLabel = { label: KnownLabel; at: number; artist: string };

const DAY_MS = 24 * 60 * 60 * 1000;

export const LABEL_TTL_MS = { ai: 90 * DAY_MS, "not-ai": 7 * DAY_MS } as const satisfies Record<KnownLabel, number>;
export const CACHE_LIMIT = 5000;
const CACHE_VERSION = 1;
const ARTIST_LIMIT = 200;

function isKnownLabel(value: unknown): value is KnownLabel {
  return value === "ai" || value === "not-ai";
}

function isCachedLabel(value: unknown): value is CachedLabel {
  return isRecord(value) && isKnownLabel(value.label) && typeof value.at === "number" && Number.isFinite(value.at) && typeof value.artist === "string";
}

export type LabelCache = ReturnType<typeof createLabelCache>;

export function createLabelCache(limit = CACHE_LIMIT) {
  const entries = new Map<string, CachedLabel>();
  let aiArtists: Set<string> | null = null;
  let version = 0;

  const isFresh = (entry: CachedLabel, now: number) => entry.at <= now && now - entry.at < LABEL_TTL_MS[entry.label];

  const changed = () => {
    aiArtists = null;
    version++;
  };

  const insert = (videoId: string, entry: CachedLabel) => {
    entries.delete(videoId);
    entries.set(videoId, entry);
    for (const oldest of entries.keys()) {
      if (entries.size <= limit) break;
      entries.delete(oldest);
    }
  };

  return {
    get(videoId: string): CachedLabel | undefined {
      const entry = entries.get(videoId);
      if (!entry) return undefined;
      if (isFresh(entry, Date.now())) return entry;
      entries.delete(videoId);
      changed();
      return undefined;
    },
    set(videoId: string, label: AiLabel, artist: string) {
      if (label === "unknown") return;
      insert(videoId, { label, at: Date.now(), artist: artist.slice(0, ARTIST_LIMIT) });
      changed();
    },
    hasAiArtist(name: string): boolean {
      if (!aiArtists) {
        const now = Date.now();
        aiArtists = new Set([...entries.values()].filter((entry) => entry.label === "ai" && isFresh(entry, now)).map((entry) => artistKey(entry.artist)));
      }
      return aiArtists.has(artistKey(name));
    },
    clear() {
      entries.clear();
      changed();
    },
    get size() {
      return entries.size;
    },
    get version() {
      return version;
    },
    toJSON() {
      return { version: CACHE_VERSION, entries: [...entries] };
    },
    load(data: unknown) {
      if (!isRecord(data) || data.version !== CACHE_VERSION || !Array.isArray(data.entries)) return;
      const now = Date.now();
      const merged: [string, CachedLabel][] = [];
      for (const item of data.entries) {
        if (!Array.isArray(item) || item.length !== 2) continue;
        const videoId: unknown = item[0];
        const entry: unknown = item[1];
        if (typeof videoId === "string" && !entries.has(videoId) && isCachedLabel(entry) && isFresh(entry, now)) merged.push([videoId, entry]);
      }
      merged.push(...entries);
      merged.sort((left, right) => left[1].at - right[1].at);
      entries.clear();
      for (const [videoId, entry] of merged) insert(videoId, entry);
      changed();
    },
  };
}
