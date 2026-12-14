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
  let aiVersion = 0;

  const isFresh = (entry: CachedLabel, now: number) => entry.at <= now && now - entry.at < LABEL_TTL_MS[entry.label];

  const changed = (didAiChange: boolean) => {
    aiArtists = null;
    version++;
    if (didAiChange) aiVersion++;
  };

  const insert = (videoId: string, entry: CachedLabel): boolean => {
    entries.delete(videoId);
    entries.set(videoId, entry);
    let didDropAi = false;
    for (const oldest of entries.keys()) {
      if (entries.size <= limit) break;
      const evicted = entries.get(oldest);
      if (evicted?.label === "ai") didDropAi = true;
      entries.delete(oldest);
    }
    return didDropAi;
  };

  const aiSignature = (): Map<string, string> => {
    const signature = new Map<string, string>();
    for (const [videoId, entry] of entries) {
      if (entry.label === "ai") signature.set(videoId, artistKey(entry.artist));
    }
    return signature;
  };

  const sameAiSignature = (left: Map<string, string>, right: Map<string, string>): boolean => {
    if (left.size !== right.size) return false;
    for (const [videoId, key] of left) {
      if (right.get(videoId) !== key) return false;
    }
    return true;
  };

  return {
    get(videoId: string): CachedLabel | undefined {
      const entry = entries.get(videoId);
      if (!entry) return undefined;
      if (isFresh(entry, Date.now())) return entry;
      entries.delete(videoId);
      changed(entry.label === "ai");
      return undefined;
    },
    set(videoId: string, label: AiLabel, artist: string) {
      if (label === "unknown") return;
      const previous = entries.get(videoId);
      const didDropAi = insert(videoId, { label, at: Date.now(), artist: artist.slice(0, ARTIST_LIMIT) });
      changed(label === "ai" || previous?.label === "ai" || didDropAi);
    },
    hasAiArtist(name: string): boolean {
      if (!aiArtists) {
        const now = Date.now();
        aiArtists = new Set<string>();
        for (const entry of entries.values()) {
          if (entry.label === "ai" && isFresh(entry, now)) aiArtists.add(artistKey(entry.artist));
        }
      }
      return aiArtists.has(artistKey(name));
    },
    snapshotAi(): { videoIds: string[]; artistKeys: string[] } {
      const now = Date.now();
      const videoIds: string[] = [];
      const artistKeys = new Set<string>();
      let didPrune = false;
      let didPruneAi = false;
      for (const [videoId, entry] of entries) {
        if (!isFresh(entry, now)) {
          entries.delete(videoId);
          didPrune = true;
          if (entry.label === "ai") didPruneAi = true;
          continue;
        }
        if (entry.label !== "ai") continue;
        videoIds.push(videoId);
        const key = artistKey(entry.artist);
        if (key !== "") artistKeys.add(key);
      }
      if (didPrune) changed(didPruneAi);
      return { videoIds, artistKeys: [...artistKeys] };
    },
    clear() {
      let hasAi = false;
      for (const entry of entries.values()) {
        if (entry.label === "ai") {
          hasAi = true;
          break;
        }
      }
      entries.clear();
      changed(hasAi);
    },
    get size() {
      return entries.size;
    },
    get version() {
      return version;
    },
    get aiVersion() {
      return aiVersion;
    },
    toJSON() {
      return { version: CACHE_VERSION, entries: [...entries] };
    },
    load(data: unknown) {
      if (!isRecord(data) || data.version !== CACHE_VERSION || !Array.isArray(data.entries)) return;
      const now = Date.now();
      const beforeAi = aiSignature();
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
      changed(!sameAiSignature(beforeAi, aiSignature()));
    },
  };
}
