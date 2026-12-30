import { isRecord } from "../../../shared/unknown";
import type { AiLabel } from "./label";

export type Track = { videoId: string; title: string; artist: string; channelId?: string };
export type SongRule = Track & { at: number };
export type ArtistRule = { name: string; at: number };

export const SONG_LISTS = ["markedSongs", "allowedSongs"] as const;
export const ARTIST_LISTS = ["markedArtists", "allowedArtists"] as const;
export type SongList = (typeof SONG_LISTS)[number];
export type ArtistList = (typeof ARTIST_LISTS)[number];
export type RuleList = SongList | ArtistList;

export type Rules = Record<SongList, SongRule[]> & Record<ArtistList, ArtistRule[]>;

export const RULE_LIMIT = 500;
export const CHANNEL_ID_PATTERN = /^UC[\w-]{20,64}$/;
export const TOPIC_SUFFIX = /\s*-\s*topic$/i;
export const MIN_COMMUNITY_ARTIST_KEY_LENGTH = 5;
const TEXT_LIMIT = 200;

export type AiSource = "youtube" | "you" | "artist" | "community";
export type Verdict = { kind: "ai"; source: AiSource } | { kind: "allowed" } | { kind: "clear" } | { kind: "unknown" };

const NON_ASCII_PATTERN = /[^\x20-\x7e]/;
const MULTI_SPACE_PATTERN = /\s{2,}/;

export function artistKey(name: string): string {
  if (!NON_ASCII_PATTERN.test(name)) {
    const trimmed = name.trim();
    return (MULTI_SPACE_PATTERN.test(trimmed) ? trimmed.replace(/\s+/g, " ") : trimmed).toLowerCase();
  }
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function clip(text: string): string {
  return text.trim().slice(0, TEXT_LIMIT);
}

function isSongRule(value: unknown): value is SongRule {
  return (
    isRecord(value) &&
    typeof value.videoId === "string" &&
    /^[\w-]{6,20}$/.test(value.videoId) &&
    typeof value.title === "string" &&
    typeof value.artist === "string" &&
    typeof value.at === "number"
  );
}

function isArtistRule(value: unknown): value is ArtistRule {
  return isRecord(value) && typeof value.name === "string" && value.name.trim() !== "" && typeof value.at === "number";
}

export function readRules(read: (key: RuleList) => unknown): Rules {
  const songs = (key: SongList) => {
    const value = read(key);
    return (Array.isArray(value) ? value : []).filter(isSongRule).slice(0, RULE_LIMIT);
  };
  const artists = (key: ArtistList) => {
    const value = read(key);
    return (Array.isArray(value) ? value : []).filter(isArtistRule).slice(0, RULE_LIMIT);
  };
  return {
    markedSongs: songs("markedSongs"),
    allowedSongs: songs("allowedSongs"),
    markedArtists: artists("markedArtists"),
    allowedArtists: artists("allowedArtists"),
  };
}

export type RulesLookup = {
  markedSongs: ReadonlySet<string>;
  allowedSongs: ReadonlySet<string>;
  markedArtists: ReadonlySet<string>;
  allowedArtists: ReadonlySet<string>;
};

export function indexRules(rules: Rules): RulesLookup {
  const markedSongs = new Set<string>();
  for (const rule of rules.markedSongs) markedSongs.add(rule.videoId);
  const allowedSongs = new Set<string>();
  for (const rule of rules.allowedSongs) allowedSongs.add(rule.videoId);
  const markedArtists = new Set<string>();
  for (const rule of rules.markedArtists) {
    const key = artistKey(rule.name);
    if (key !== "") markedArtists.add(key);
  }
  const allowedArtists = new Set<string>();
  for (const rule of rules.allowedArtists) {
    const key = artistKey(rule.name);
    if (key !== "") allowedArtists.add(key);
  }
  return { markedSongs, allowedSongs, markedArtists, allowedArtists };
}

function hasArtistKey(list: readonly ArtistRule[], key: string): boolean {
  return list.some((rule) => artistKey(rule.name) === key);
}

export function hasSong(rules: Rules, list: SongList, videoId: string): boolean {
  return rules[list].some((rule) => rule.videoId === videoId);
}

export function hasArtist(rules: Rules, list: ArtistList, name: string): boolean {
  const key = artistKey(name);
  return key !== "" && hasArtistKey(rules[list], key);
}

const OPPOSITE = {
  markedSongs: "allowedSongs",
  allowedSongs: "markedSongs",
  markedArtists: "allowedArtists",
  allowedArtists: "markedArtists",
} as const satisfies Record<RuleList, RuleList>;

export function toggleSong(rules: Rules, list: SongList, track: Track): Partial<Rules> {
  if (hasSong(rules, list, track.videoId)) return { [list]: rules[list].filter((rule) => rule.videoId !== track.videoId) };
  const added: SongRule = { videoId: track.videoId, title: clip(track.title), artist: clip(track.artist), at: Date.now() };
  const opposite = OPPOSITE[list];
  return {
    [list]: [added, ...rules[list]].slice(0, RULE_LIMIT),
    [opposite]: rules[opposite].filter((rule) => rule.videoId !== track.videoId),
  };
}

export function toggleArtist(rules: Rules, list: ArtistList, name: string): Partial<Rules> {
  const key = artistKey(name);
  if (key === "") return {};
  if (hasArtist(rules, list, name)) return { [list]: rules[list].filter((rule) => artistKey(rule.name) !== key) };
  const opposite = OPPOSITE[list];
  return {
    [list]: [{ name: clip(name), at: Date.now() }, ...rules[list]].slice(0, RULE_LIMIT),
    [opposite]: rules[opposite].filter((rule) => artistKey(rule.name) !== key),
  };
}

export function removeRule(rules: Rules, list: RuleList, id: string): Partial<Rules> {
  if (list === "markedSongs" || list === "allowedSongs") return { [list]: rules[list].filter((rule) => rule.videoId !== id) };
  const key = artistKey(id);
  return { [list]: rules[list].filter((rule) => artistKey(rule.name) !== key) };
}

export function isDecidedByRules(rules: Rules, track: Pick<Track, "videoId" | "artist">, lookup?: RulesLookup): boolean {
  if (lookup) {
    if (lookup.allowedSongs.has(track.videoId) || lookup.markedSongs.has(track.videoId)) return true;
    const key = artistKey(track.artist);
    return key !== "" && (lookup.allowedArtists.has(key) || lookup.markedArtists.has(key));
  }
  if (hasSong(rules, "allowedSongs", track.videoId) || hasSong(rules, "markedSongs", track.videoId)) return true;
  const key = artistKey(track.artist);
  return key !== "" && (hasArtistKey(rules.allowedArtists, key) || hasArtistKey(rules.markedArtists, key));
}

export type VerdictInput = {
  rules: Rules;
  lookup?: RulesLookup;
  label: AiLabel;
  isArtistRuleOn: boolean;
  hasAiArtist: (name: string) => boolean;
  isCommunityListOn: boolean;
  hasCommunityMatch: boolean;
};

export function decide(track: Pick<Track, "videoId" | "artist">, input: VerdictInput): Verdict {
  const { rules, lookup } = input;
  if (lookup ? lookup.allowedSongs.has(track.videoId) : hasSong(rules, "allowedSongs", track.videoId)) return { kind: "allowed" };
  if (lookup ? lookup.markedSongs.has(track.videoId) : hasSong(rules, "markedSongs", track.videoId)) return { kind: "ai", source: "you" };
  const key = artistKey(track.artist);
  if (key !== "") {
    if (lookup ? lookup.allowedArtists.has(key) : hasArtistKey(rules.allowedArtists, key)) return { kind: "allowed" };
    if (lookup ? lookup.markedArtists.has(key) : hasArtistKey(rules.markedArtists, key)) return { kind: "ai", source: "you" };
  }
  if (input.label === "ai") return { kind: "ai", source: "youtube" };
  if (input.isArtistRuleOn && key !== "" && input.hasAiArtist(track.artist)) return { kind: "ai", source: "artist" };
  if (input.isCommunityListOn && input.hasCommunityMatch) return { kind: "ai", source: "community" };
  return input.label === "not-ai" ? { kind: "clear" } : { kind: "unknown" };
}
