import type { AddonSettingsField, AddonSettingsSection } from "~shared/addons/sdk";
import type { CommunityStatus } from "./community";
import { hasArtist, hasSong, type ArtistList, type Rules, type SongList, type Track, type Verdict } from "./rules";

export const MODES = ["off", "label", "skip"] as const;
export type Mode = (typeof MODES)[number];

export function readMode(value: unknown): Mode {
  return MODES.find((mode) => mode === value) ?? "label";
}

export const LIST_PAGE = 20;
const LABEL_LIMIT = 80;

export const ACTIONS = {
  markSong: "now-mark-song",
  allowSong: "now-allow-song",
  markArtist: "now-mark-artist",
  allowArtist: "now-allow-artist",
  playSkipped: "last-play",
  allowSkippedArtist: "last-allow-artist",
  moreMarked: "more-marked",
  moreAllowed: "more-allowed",
  clearLabels: "clear-labels",
  refreshCommunity: "refresh-community",
} as const;

const REMOVE_PREFIX = "remove:";

export type RemoveAction = { list: SongList | ArtistList; id: string };

export function removeKey(list: SongList | ArtistList, id: string): string {
  return `${REMOVE_PREFIX}${list}:${id}`;
}

export function readRemoveKey(key: string): RemoveAction | null {
  if (!key.startsWith(REMOVE_PREFIX)) return null;
  const rest = key.slice(REMOVE_PREFIX.length);
  const split = rest.indexOf(":");
  if (split < 0) return null;
  const list = rest.slice(0, split);
  const id = rest.slice(split + 1);
  if (list !== "markedSongs" && list !== "allowedSongs" && list !== "markedArtists" && list !== "allowedArtists") return null;
  return id === "" ? null : { list, id };
}

export const STATUS_TEXT = {
  youtube: "Labeled as AI by YouTube Music",
  you: "Marked as AI by you",
  artist: "Another song by this artist is labeled as AI",
  community: "On a community AI artist list",
  allowed: "Always allowed by you",
  clear: "Not labeled as AI",
  unknown: "No label found",
} as const;

const ARTIST_TEXT = {
  plain: "Artist",
  allowed: "Artist, always allowed by you",
  marked: "Artist, marked as AI by you",
} as const;

export function statusText(verdict: Verdict): string {
  return verdict.kind === "ai" ? STATUS_TEXT[verdict.source] : STATUS_TEXT[verdict.kind];
}

export type SettingsModel = {
  now: { track: Track; verdict: Verdict; isLabeledByYouTube: boolean } | null;
  lastSkipped: Track | null;
  rules: Rules;
  listLimit: { marked: number; allowed: number };
  savedLabels: number;
  community: CommunityStatus & { enabled: boolean };
};

function formatAge(updatedAt: number): string {
  const ageMs = Math.max(0, Date.now() - updatedAt);
  if (ageMs < 60_000) return "just now";
  if (ageMs < 60 * 60_000) return `${Math.floor(ageMs / 60_000)}m ago`;
  if (ageMs < 24 * 60 * 60_000) return `${Math.floor(ageMs / (60 * 60_000))}h ago`;
  return `${Math.floor(ageMs / (24 * 60 * 60_000))}d ago`;
}

function communityDescription(community: SettingsModel["community"]): string {
  if (community.refreshing) return "Updating list...";
  const hasCache = community.artistCount > 0 || community.channelCount > 0;
  const hasChannelsOnly = community.artistCount === 0 && community.channelCount > 0;
  const count = hasChannelsOnly ? community.channelCount : community.artistCount;
  const unit = hasChannelsOnly ? (count === 1 ? "channel" : "channels") : count === 1 ? "artist" : "artists";
  const formattedCount = count.toLocaleString("en-US");
  if (community.lastError) return hasCache ? `Update failed, using ${formattedCount} cached ${unit}` : "Update failed";
  if (!hasCache && community.updatedAt === 0) return "Not downloaded yet";
  return `${formattedCount} ${unit}, updated ${formatAge(community.updatedAt)}`;
}

function clip(text: string): string {
  const characters = Array.from(text.trim());
  return characters.length <= LABEL_LIMIT ? characters.join("") : `${characters.slice(0, LABEL_LIMIT - 1).join("")}…`;
}

function listFields(rules: Rules, songs: SongList, artists: ArtistList, limit: number, moreKey: string): AddonSettingsField[] {
  const songRules = rules[songs];
  const artistRules = rules[artists];
  const entries: ({ at: number; kind: "song"; index: number } | { at: number; kind: "artist"; index: number })[] = [];
  for (let index = 0; index < songRules.length; index++) {
    const rule = songRules[index];
    if (rule) entries.push({ at: rule.at, kind: "song", index });
  }
  for (let index = 0; index < artistRules.length; index++) {
    const rule = artistRules[index];
    if (rule) entries.push({ at: rule.at, kind: "artist", index });
  }
  entries.sort((left, right) => right.at - left.at);
  const fields: AddonSettingsField[] = [];
  const visibleCount = Math.min(limit, entries.length);
  for (let i = 0; i < visibleCount; i++) {
    const entry = entries[i];
    if (!entry) continue;
    if (entry.kind === "song") {
      const rule = songRules[entry.index];
      if (!rule) continue;
      fields.push({
        key: removeKey(songs, rule.videoId),
        type: "button",
        label: clip(rule.title || rule.videoId),
        description: clip(rule.artist ? `Song by ${rule.artist}` : "Song"),
        buttonText: "Remove",
      });
    } else {
      const rule = artistRules[entry.index];
      if (!rule) continue;
      fields.push({
        key: removeKey(artists, rule.name),
        type: "button",
        label: clip(rule.name),
        description: "Artist",
        buttonText: "Remove",
      });
    }
  }
  const hidden = entries.length - fields.length;
  if (hidden > 0) fields.push({ key: moreKey, type: "button", label: `${hidden} more`, buttonText: "Show more" });
  return fields;
}

export function buildSections(model: SettingsModel): AddonSettingsSection[] {
  const topFields: AddonSettingsField[] = [
    {
      key: "mode",
      type: "select",
      label: "AI-labeled songs",
      options: [
        { label: "Off", value: "off" },
        { label: "Label only", value: "label" },
        { label: "Skip", value: "skip" },
      ],
    },
    { key: "artistRule", type: "toggle", label: "Labeled artists", description: "Treat other songs by a labeled artist as AI." },
    {
      key: "useCommunityList",
      type: "toggle",
      label: "Use community AI artist list",
      description:
        "Treat songs by artists on the Zoundhub, loved.music, and Soul Over AI (souloverai.com) lists as AI. Filtered locally; CC BY 4.0 (creativecommons.org/licenses/by/4.0/) and MIT.",
    },
  ];
  if (model.community.enabled) {
    topFields.push({
      key: ACTIONS.refreshCommunity,
      type: "button",
      label: "Community list",
      description: communityDescription(model.community),
      buttonText: model.community.refreshing ? "Refreshing..." : "Refresh",
    });
  }
  const sections: AddonSettingsSection[] = [{ fields: topFields }];

  if (model.now) {
    const { track, verdict, isLabeledByYouTube } = model.now;
    const isAiSong = isLabeledByYouTube || verdict.kind === "ai";
    const songAction = hasSong(model.rules, "allowedSongs", track.videoId)
      ? { key: ACTIONS.allowSong, buttonText: "Undo" }
      : hasSong(model.rules, "markedSongs", track.videoId)
        ? { key: ACTIONS.markSong, buttonText: "Undo" }
        : isAiSong
          ? { key: ACTIONS.allowSong, buttonText: "Always allow" }
          : { key: ACTIONS.markSong, buttonText: "Mark as AI" };
    const fields: AddonSettingsField[] = [{ ...songAction, type: "button", label: clip(track.title || track.videoId), description: statusText(verdict) }];
    if (track.artist.trim() !== "") {
      const artistAction = hasArtist(model.rules, "allowedArtists", track.artist)
        ? { key: ACTIONS.allowArtist, description: ARTIST_TEXT.allowed, buttonText: "Undo" }
        : hasArtist(model.rules, "markedArtists", track.artist)
          ? { key: ACTIONS.markArtist, description: ARTIST_TEXT.marked, buttonText: "Undo" }
          : isAiSong
            ? { key: ACTIONS.allowArtist, description: ARTIST_TEXT.plain, buttonText: "Always allow" }
            : { key: ACTIONS.markArtist, description: ARTIST_TEXT.plain, buttonText: "Mark as AI" };
      fields.push({ ...artistAction, type: "button", label: clip(track.artist) });
    }
    sections.push({ title: "Now playing", fields });
  }

  if (model.lastSkipped) {
    const track = model.lastSkipped;
    const fields: AddonSettingsField[] = [
      { key: ACTIONS.playSkipped, type: "button", label: clip(track.title || track.videoId), description: "Skipped as AI", buttonText: "Play anyway" },
    ];
    if (track.artist.trim() !== "") {
      const isArtistAllowed = hasArtist(model.rules, "allowedArtists", track.artist);
      fields.push({
        key: ACTIONS.allowSkippedArtist,
        type: "button",
        label: clip(track.artist),
        description: isArtistAllowed ? ARTIST_TEXT.allowed : ARTIST_TEXT.plain,
        buttonText: isArtistAllowed ? "Undo" : "Always allow",
      });
    }
    sections.push({ title: "Last skipped", fields });
  }

  const marked = listFields(model.rules, "markedSongs", "markedArtists", model.listLimit.marked, ACTIONS.moreMarked);
  if (marked.length > 0) sections.push({ title: "Marked as AI", fields: marked });
  const allowed = listFields(model.rules, "allowedSongs", "allowedArtists", model.listLimit.allowed, ACTIONS.moreAllowed);
  if (allowed.length > 0) sections.push({ title: "Always allowed", fields: allowed });

  if (model.savedLabels > 0) {
    sections.push({
      title: "Saved labels",
      fields: [
        {
          key: ACTIONS.clearLabels,
          type: "button",
          label: model.savedLabels === 1 ? "1 song checked" : `${model.savedLabels} songs checked`,
          description: "Cleared songs get checked again the next time they play.",
          buttonText: "Clear saved labels",
        },
      ],
    });
  }
  return sections;
}
