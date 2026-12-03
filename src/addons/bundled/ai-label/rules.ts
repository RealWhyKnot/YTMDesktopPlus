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

export function artistKey(name: string): string {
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

export function hasSong(rules: Rules, list: SongList, videoId: string): boolean {
  return rules[list].some((rule) => rule.videoId === videoId);
}

export function hasArtist(rules: Rules, list: ArtistList, name: string): boolean {
  const key = artistKey(name);
  return key !== "" && rules[list].some((rule) => artistKey(rule.name) === key);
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

export function isDecidedByRules(rules: Rules, track: Pick<Track, "videoId" | "artist">): boolean {
  return (
    hasSong(rules, "allowedSongs", track.videoId) ||
    hasSong(rules, "markedSongs", track.videoId) ||
    hasArtist(rules, "allowedArtists", track.artist) ||
    hasArtist(rules, "markedArtists", track.artist)
  );
}

export type VerdictInput = {
  rules: Rules;
  label: AiLabel;
  isArtistRuleOn: boolean;
  hasAiArtist: (name: string) => boolean;
  isCommunityListOn: boolean;
  hasCommunityMatch: boolean;
};

export function decide(track: Pick<Track, "videoId" | "artist">, input: VerdictInput): Verdict {
  const { rules } = input;
  if (hasSong(rules, "allowedSongs", track.videoId)) return { kind: "allowed" };
  if (hasSong(rules, "markedSongs", track.videoId)) return { kind: "ai", source: "you" };
  if (hasArtist(rules, "allowedArtists", track.artist)) return { kind: "allowed" };
  if (hasArtist(rules, "markedArtists", track.artist)) return { kind: "ai", source: "you" };
  if (input.label === "ai") return { kind: "ai", source: "youtube" };
  if (input.isArtistRuleOn && track.artist.trim() !== "" && input.hasAiArtist(track.artist)) return { kind: "ai", source: "artist" };
  if (input.isCommunityListOn && input.hasCommunityMatch) return { kind: "ai", source: "community" };
  return input.label === "not-ai" ? { kind: "clear" } : { kind: "unknown" };
}
