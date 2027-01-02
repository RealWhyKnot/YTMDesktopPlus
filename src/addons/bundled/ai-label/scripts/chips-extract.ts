import type { ChipDirectory } from "../index";
import { CHANNEL_ID_PATTERN, MIN_COMMUNITY_ARTIST_KEY_LENGTH, TOPIC_SUFFIX, artistKey, type AiSource } from "../rules";

export type ArtistCandidate = { name?: string; channelId?: string };

export type DirectorySets = {
  allowedSongs: Set<string>;
  markedSongs: Set<string>;
  allowedArtists: Set<string>;
  markedArtists: Set<string>;
  cachedSongs: Set<string>;
  cachedArtists: Set<string>;
  communityNames: Set<string>;
  communityChannelIds: Set<string>;
};

export type PageContext = {
  artists: ArtistCandidate[];
  isArtistHeader: boolean;
};

const TYPE_LABELS = new Set(["song", "video", "album", "single", "ep", "playlist", "artist", "podcast", "episode"]);
const SKIPPED_FIRST_LABELS = new Set(["playlist", "podcast", "episode", "profile"]);
const DURATION_PATTERN = /^\d+(?::\d{2})+$/;
const YEAR_PATTERN = /^\d{4}$/;
const COUNT_PATTERN = /^\d[\d.,]*\s*[KMBkmb]?\s*(?:plays?|views?|subscribers?|monthly\s+listeners?|listeners?|songs?|tracks?)$/i;
const SEPARATOR_PATTERN = /^[•·|,&/\-\s]+$/;
const BULLET_SPLIT_PATTERN = /[•·|]/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isSource(value: unknown): value is AiSource {
  return value === "youtube" || value === "you" || value === "artist" || value === "community";
}

export function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function getProp(root: unknown, ...keys: string[]): unknown {
  let current = root;
  for (const key of keys) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

export function firstItem(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : undefined;
}

export function runsText(runs: unknown): string {
  if (!Array.isArray(runs)) return "";
  let text = "";
  for (const run of runs) {
    if (isRecord(run) && typeof run.text === "string") text += run.text;
  }
  return text.trim();
}

export function emptySets(): DirectorySets {
  return {
    allowedSongs: new Set(),
    markedSongs: new Set(),
    allowedArtists: new Set(),
    markedArtists: new Set(),
    cachedSongs: new Set(),
    cachedArtists: new Set(),
    communityNames: new Set(),
    communityChannelIds: new Set(),
  };
}

export function isDirectoryEmpty(dir: DirectorySets): boolean {
  return (
    dir.allowedSongs.size === 0 &&
    dir.markedSongs.size === 0 &&
    dir.allowedArtists.size === 0 &&
    dir.markedArtists.size === 0 &&
    dir.cachedSongs.size === 0 &&
    dir.cachedArtists.size === 0 &&
    dir.communityNames.size === 0 &&
    dir.communityChannelIds.size === 0
  );
}

export function buildDirectorySets(raw: ChipDirectory): DirectorySets {
  const sets = emptySets();
  const addIds = (items: string[], target: Set<string>) => {
    for (const id of items) {
      if (typeof id === "string" && id !== "") target.add(id);
    }
  };
  const addArtists = (items: string[], target: Set<string>, minLength = 1) => {
    for (const name of items) {
      if (typeof name !== "string") continue;
      const key = artistKey(name);
      if (key.length >= minLength) target.add(key);
    }
  };
  addIds(raw.allowedSongs, sets.allowedSongs);
  addIds(raw.markedSongs, sets.markedSongs);
  addIds(raw.cachedSongs, sets.cachedSongs);
  addArtists(raw.allowedArtists, sets.allowedArtists);
  addArtists(raw.markedArtists, sets.markedArtists);
  addArtists(raw.cachedArtists, sets.cachedArtists);
  addArtists(raw.communityNames, sets.communityNames, MIN_COMMUNITY_ARTIST_KEY_LENGTH);
  for (const id of raw.communityChannelIds) {
    if (typeof id !== "string") continue;
    const trimmed = id.trim();
    if (CHANNEL_ID_PATTERN.test(trimmed)) sets.communityChannelIds.add(trimmed);
  }
  return sets;
}

export function readDirectory(value: unknown, isPreNormalized = false): Partial<DirectorySets> | null {
  if (!isRecord(value)) return null;
  const patch: Partial<DirectorySets> = {};
  const readStrings = (key: string): string[] | null => {
    if (!Object.hasOwn(value, key)) return null;
    const raw = value[key];
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  };
  const makeIdSet = (items: string[]): Set<string> => {
    const target = new Set<string>();
    for (const id of items) if (id !== "") target.add(id);
    return target;
  };
  const makeArtistSet = (items: string[], minLength = 1): Set<string> => {
    const target = new Set<string>();
    for (const name of items) {
      const key = isPreNormalized ? name : artistKey(name);
      if (key.length >= minLength) target.add(key);
    }
    return target;
  };
  const allowedSongs = readStrings("allowedSongs");
  if (allowedSongs !== null) patch.allowedSongs = makeIdSet(allowedSongs);
  const markedSongs = readStrings("markedSongs");
  if (markedSongs !== null) patch.markedSongs = makeIdSet(markedSongs);
  const cachedSongs = readStrings("cachedSongs");
  if (cachedSongs !== null) patch.cachedSongs = makeIdSet(cachedSongs);
  const allowedArtists = readStrings("allowedArtists");
  if (allowedArtists !== null) patch.allowedArtists = makeArtistSet(allowedArtists);
  const markedArtists = readStrings("markedArtists");
  if (markedArtists !== null) patch.markedArtists = makeArtistSet(markedArtists);
  const cachedArtists = readStrings("cachedArtists");
  if (cachedArtists !== null) patch.cachedArtists = makeArtistSet(cachedArtists);
  const readDelimited = (key: string): string[] | null => {
    if (!Object.hasOwn(value, key)) return null;
    const raw = value[key];
    if (typeof raw !== "string") return [];
    return raw === "" ? [] : raw.split("\n");
  };
  const communityNames = readDelimited("communityNamesText") ?? readStrings("communityNames");
  if (communityNames !== null) patch.communityNames = makeArtistSet(communityNames, MIN_COMMUNITY_ARTIST_KEY_LENGTH);
  const communityChannelIds = readDelimited("communityChannelIdsText") ?? readStrings("communityChannelIds");
  if (communityChannelIds !== null) {
    const target = new Set<string>();
    for (const id of communityChannelIds) {
      if (isPreNormalized) {
        if (id !== "") target.add(id);
      } else {
        const trimmed = id.trim();
        if (CHANNEL_ID_PATTERN.test(trimmed)) target.add(trimmed);
      }
    }
    patch.communityChannelIds = target;
  }
  return patch;
}

export function resolveCandidate(dir: DirectorySets, videoId: string | null, artists: ArtistCandidate[]): AiSource | null {
  if (videoId && dir.allowedSongs.has(videoId)) return null;
  if (videoId && dir.markedSongs.has(videoId)) return "you";

  const activeArtists: { artist: ArtistCandidate; key: string }[] = [];
  const names: string[] = [];
  for (const artist of artists) {
    const rawName = artist.name?.trim() ?? "";
    if (rawName !== "") names.push(rawName);
    const key = rawName !== "" ? artistKey(rawName) : "";
    if (key !== "" && dir.allowedArtists.has(key)) continue;
    activeArtists.push({ artist, key });
  }

  const combinedKeys = names.length > 1 ? [artistKey(names.join(", ")), artistKey(names.join(" & "))] : [];
  for (const key of combinedKeys) {
    if (key !== "" && dir.allowedArtists.has(key)) return null;
  }
  if (artists.length > 0 && activeArtists.length === 0) return null;

  for (const entry of activeArtists) {
    if (entry.key !== "" && dir.markedArtists.has(entry.key)) return "you";
  }
  for (const key of combinedKeys) {
    if (key !== "" && dir.markedArtists.has(key)) return "you";
  }
  if (videoId && dir.cachedSongs.has(videoId)) return "youtube";
  for (const entry of activeArtists) {
    if (entry.key !== "" && dir.cachedArtists.has(entry.key)) return "artist";
  }
  for (const key of combinedKeys) {
    if (key !== "" && dir.cachedArtists.has(key)) return "artist";
  }

  for (const entry of activeArtists) {
    const channelId = entry.artist.channelId?.trim() ?? "";
    if (CHANNEL_ID_PATTERN.test(channelId) && dir.communityChannelIds.has(channelId)) return "community";
    if (entry.key === "") continue;
    if (entry.key.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH && dir.communityNames.has(entry.key)) return "community";
    if (TOPIC_SUFFIX.test(entry.key)) {
      const stripped = entry.key.replace(TOPIC_SUFFIX, "");
      if (stripped.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH && dir.communityNames.has(stripped)) return "community";
    }
  }
  for (const key of combinedKeys) {
    if (key.length >= MIN_COMMUNITY_ARTIST_KEY_LENGTH && dir.communityNames.has(key)) return "community";
  }
  return null;
}

function isSkippedPageType(pageType: unknown): boolean {
  if (typeof pageType !== "string") return false;
  return (
    pageType === "MUSIC_PAGE_TYPE_PLAYLIST" ||
    pageType === "MUSIC_PAGE_TYPE_USER_CHANNEL" ||
    pageType.includes("PODCAST") ||
    pageType.includes("MOOD") ||
    pageType.includes("GENRE")
  );
}

const VIDEO_ID_HREF_PATTERN = /[?&]v=([\w-]{6,20})(?:[&#]|$)/;

export function videoIdFromHref(href: string | null): string | null {
  if (!href) return null;
  if (!href.includes("%")) {
    const match = VIDEO_ID_HREF_PATTERN.exec(href);
    return match?.[1] ?? null;
  }
  try {
    const param = new URL(href, "https://music.youtube.com").searchParams.get("v");
    return param && /^[\w-]{6,20}$/.test(param) ? param : null;
  } catch {
    const match = /[?&]v=([\w-]{6,20})/.exec(href);
    return match?.[1] ?? null;
  }
}

export function channelIdFromHref(href: string | null): string | null {
  if (!href) return null;
  const match = /(?:^|\/)channel\/(UC[\w-]+)/.exec(href);
  return match?.[1] ?? null;
}

export function pageTypeOfBrowse(browse: unknown): unknown {
  return getProp(browse, "browseEndpointContextSupportedConfigs", "browseEndpointContextMusicConfig", "pageType");
}

export function extractLinkedArtistsFromRuns(runs: unknown, excludedChannelIds: Set<string>): ArtistCandidate[] {
  if (!Array.isArray(runs)) return [];
  const result: ArtistCandidate[] = [];
  for (const run of runs) {
    if (!isRecord(run)) continue;
    const browse = getProp(run, "navigationEndpoint", "browseEndpoint");
    if (!isRecord(browse)) continue;
    const browseId = nonEmptyString(browse.browseId) ?? "";
    const pageType = pageTypeOfBrowse(browse);
    if (!browseId.startsWith("UC")) continue;
    if (pageType === "MUSIC_PAGE_TYPE_USER_CHANNEL") {
      excludedChannelIds.add(browseId);
      continue;
    }
    const name = nonEmptyString(run.text) ?? "";
    if (name !== "" || browseId !== "") {
      result.push({ ...(name ? { name } : {}), channelId: browseId });
    }
  }
  return result;
}

function extractDomChannelArtists(elements: Iterable<Element>, excludedChannelIds: Set<string>): ArtistCandidate[] {
  const result: ArtistCandidate[] = [];
  const seen = new Set<string>();
  for (const anchor of elements) {
    const channelId = channelIdFromHref(anchor.getAttribute("href"));
    if (!channelId || excludedChannelIds.has(channelId) || seen.has(channelId)) continue;
    seen.add(channelId);
    const name = anchor.textContent.trim();
    result.push({ ...(name ? { name } : {}), channelId });
  }
  return result;
}

function isMetadataToken(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed === "" || SEPARATOR_PATTERN.test(trimmed)) return true;
  if (TYPE_LABELS.has(trimmed.toLowerCase())) return true;
  return DURATION_PATTERN.test(trimmed) || YEAR_PATTERN.test(trimmed) || COUNT_PATTERN.test(trimmed);
}

function firstTextSegment(runs: unknown): string {
  if (!Array.isArray(runs)) return "";
  for (const run of runs) {
    if (!isRecord(run) || typeof run.text !== "string") continue;
    for (const part of run.text.split(BULLET_SPLIT_PATTERN)) {
      const trimmed = part.trim();
      if (trimmed !== "" && !SEPARATOR_PATTERN.test(trimmed)) return trimmed;
    }
  }
  return "";
}

export function extractPlainArtistsFromRuns(runs: unknown, fallbackText: string): ArtistCandidate[] {
  if (Array.isArray(runs)) {
    type Segment = { tokens: string[]; hasLink: boolean };
    const segments: Segment[] = [{ tokens: [], hasLink: false }];
    const pushSegment = () => {
      const last = segments.at(-1);
      if (last && (last.tokens.length > 0 || last.hasLink)) segments.push({ tokens: [], hasLink: false });
    };
    for (const run of runs) {
      if (!isRecord(run)) continue;
      const text = typeof run.text === "string" ? run.text : "";
      if (isRecord(run.navigationEndpoint)) {
        const last = segments.at(-1);
        if (last) last.hasLink = true;
        continue;
      }
      const parts = text.split(BULLET_SPLIT_PATTERN);
      for (let index = 0; index < parts.length; index++) {
        if (index > 0) pushSegment();
        const part = parts[index]?.trim() ?? "";
        if (part !== "" && !SEPARATOR_PATTERN.test(part)) segments.at(-1)?.tokens.push(part);
      }
    }
    for (const segment of segments) {
      if (segment.hasLink || segment.tokens.length === 0) continue;
      const joined = segment.tokens.join(" ").trim();
      if (isMetadataToken(joined)) continue;
      const artists = segment.tokens.filter((token) => !isMetadataToken(token)).map((name) => ({ name }));
      if (artists.length > 0) return artists;
    }
    return [];
  }

  for (const part of fallbackText.split(BULLET_SPLIT_PATTERN)) {
    const trimmed = part.trim();
    if (!isMetadataToken(trimmed)) return [{ name: trimmed }];
  }
  return [];
}

function dedupeArtists(artists: ArtistCandidate[]): ArtistCandidate[] {
  if (artists.length === 0) return artists;
  if (artists.length === 1) {
    const single = artists[0];
    return single && (single.channelId || (single.name && artistKey(single.name) !== "")) ? artists : [];
  }
  const result: ArtistCandidate[] = [];
  const seen = new Set<string>();
  for (const artist of artists) {
    const key = `${artist.channelId ?? ""}|${artist.name ? artistKey(artist.name) : ""}`;
    if (key === "|" || seen.has(key)) continue;
    seen.add(key);
    result.push(artist);
  }
  return result;
}

export function candidateKey(videoId: string | null, artists: ArtistCandidate[]): string {
  const artistPart = artists.map((artist) => `${artist.channelId ?? ""}:${artist.name ? artistKey(artist.name) : ""}`).join(",");
  return `${videoId ?? ""}|${artistPart}`;
}

export function queryMainCard(card: Element, selector: string): Element | null {
  for (const match of card.querySelectorAll(selector)) {
    if (!match.closest("#undercards")) return match;
  }
  return null;
}

function queryAllMainCard(card: Element, selector: string): Element[] {
  const result: Element[] = [];
  for (const match of card.querySelectorAll(selector)) {
    if (!match.closest("#undercards")) result.push(match);
  }
  return result;
}

export function collectItemArtists(
  runsList: unknown[],
  getDomLinks: () => Iterable<Element>,
  getFallbackText: () => string,
  plainRuns: unknown,
  canUsePlain = true
): { artists: ArtistCandidate[]; hasExcluded: boolean } {
  const excluded = new Set<string>();
  const linked: ArtistCandidate[] = [];
  for (const runs of runsList) {
    linked.push(...extractLinkedArtistsFromRuns(runs, excluded));
  }
  let resolved = linked;
  if (resolved.length === 0) {
    resolved = extractDomChannelArtists(getDomLinks(), excluded);
  }
  if (canUsePlain && resolved.length === 0 && excluded.size === 0) {
    resolved = extractPlainArtistsFromRuns(plainRuns, getFallbackText());
  }
  return { artists: dedupeArtists(resolved), hasExcluded: excluded.size > 0 };
}

function isSkippedBrowseItem(
  videoId: string | null,
  pageType: string | null,
  browseId: string | null,
  firstLabel: string,
  shouldSkipPlaylistPrefix: boolean
): boolean {
  if (videoId) return false;
  if (isSkippedPageType(pageType)) return true;
  if (browseId !== null && (browseId.startsWith("FEmusic_") || (shouldSkipPlaylistPrefix && browseId.startsWith("VL")))) return true;
  return typeof pageType !== "string" && SKIPPED_FIRST_LABELS.has(firstLabel);
}

export function extractCardShelf(card: Element, subtitleEl: Element | null): { videoId: string | null; artists: ArtistCandidate[] } {
  const data: unknown = Reflect.get(card, "data");
  const titleRuns = getProp(data, "title", "runs");
  const onTapNav = getProp(data, "onTap");
  const titleNav = getProp(firstItem(titleRuns), "navigationEndpoint");
  const browse = getProp(onTapNav, "browseEndpoint") ?? getProp(titleNav, "browseEndpoint");
  const watch = getProp(onTapNav, "watchEndpoint") ?? getProp(titleNav, "watchEndpoint");
  const browseId = nonEmptyString(getProp(browse, "browseId"));
  const pageType = nonEmptyString(pageTypeOfBrowse(browse));
  const hasBrowseEndpoint = isRecord(browse);
  const videoId =
    nonEmptyString(getProp(watch, "videoId")) ??
    (!hasBrowseEndpoint ? videoIdFromHref(queryMainCard(card, '.title a[href*="watch?v="]')?.getAttribute("href") ?? null) : null);

  const subtitleRuns = getProp(data, "subtitle", "runs");
  if (!videoId) {
    const firstSubtitleLabel = (firstTextSegment(subtitleRuns) || (subtitleEl?.textContent.split(BULLET_SPLIT_PATTERN)[0] ?? "")).trim().toLowerCase();
    if (isSkippedBrowseItem(videoId, pageType, browseId, firstSubtitleLabel, true)) {
      return { videoId: null, artists: [] };
    }
  }

  let artists: ArtistCandidate[] = [];
  if (!videoId && (pageType === "MUSIC_PAGE_TYPE_ARTIST" || browseId?.startsWith("UC"))) {
    const titleText = runsText(titleRuns) || (queryMainCard(card, "yt-formatted-string.title")?.textContent.trim() ?? "");
    if (titleText !== "" || browseId) artists = [{ ...(titleText ? { name: titleText } : {}), ...(browseId ? { channelId: browseId } : {}) }];
  } else if (videoId || pageType === "MUSIC_PAGE_TYPE_ALBUM") {
    artists = collectItemArtists(
      [subtitleRuns],
      () => queryAllMainCard(card, '.subtitle a[href*="channel/UC"]'),
      () => subtitleEl?.textContent.trim() ?? "",
      subtitleRuns
    ).artists;
  }

  return { videoId, artists };
}

export function extractListItem(
  row: Element,
  titleEl: Element | null,
  pageContext: PageContext,
  cardArtistsMap: WeakMap<Element, ArtistCandidate[]>
): { videoId: string | null; artists: ArtistCandidate[] } {
  const data: unknown = Reflect.get(row, "data");
  const flexColumnsRaw = getProp(data, "flexColumns");
  const flexColumns = Array.isArray(flexColumnsRaw) ? flexColumnsRaw : [];
  const col0Runs = getProp(flexColumns[0], "musicResponsiveListItemFlexColumnRenderer", "text", "runs");
  const col1Runs = getProp(flexColumns[1], "musicResponsiveListItemFlexColumnRenderer", "text", "runs");

  const videoId =
    nonEmptyString(getProp(data, "playlistItemData", "videoId")) ??
    nonEmptyString(
      getProp(data, "overlay", "musicItemThumbnailOverlayRenderer", "content", "musicPlayButtonRenderer", "playNavigationEndpoint", "watchEndpoint", "videoId")
    ) ??
    videoIdFromHref(row.querySelector('a[href*="watch?v="]')?.getAttribute("href") ?? null);

  if (!videoId) {
    const navBrowse = getProp(data, "navigationEndpoint", "browseEndpoint") ?? getProp(firstItem(col0Runs), "navigationEndpoint", "browseEndpoint");
    const browseId =
      nonEmptyString(getProp(navBrowse, "browseId")) ??
      channelIdFromHref(row.querySelector('.title-column a[href*="channel/UC"]')?.getAttribute("href") ?? null);
    const pageType = nonEmptyString(pageTypeOfBrowse(navBrowse));

    const firstSecondaryLabel = (firstTextSegment(col1Runs) || (row.querySelector(".secondary-flex-columns")?.textContent.split(BULLET_SPLIT_PATTERN)[0] ?? ""))
      .trim()
      .toLowerCase();
    if (isSkippedBrowseItem(videoId, pageType, browseId, firstSecondaryLabel, false)) return { videoId: null, artists: [] };

    if (pageType === "MUSIC_PAGE_TYPE_ARTIST" || browseId?.startsWith("UC")) {
      const artistName = runsText(col0Runs) || (titleEl?.textContent.trim() ?? "");
      const artists = artistName !== "" || browseId ? [{ ...(artistName ? { name: artistName } : {}), ...(browseId ? { channelId: browseId } : {}) }] : [];
      return { videoId: null, artists };
    }
  }

  let runsList: unknown[];
  if (flexColumns.length <= 1) {
    runsList = [];
  } else if (flexColumns.length === 2) {
    runsList = [col1Runs];
  } else {
    runsList = [col1Runs];
    for (let index = 2; index < flexColumns.length; index++) {
      runsList.push(getProp(flexColumns[index], "musicResponsiveListItemFlexColumnRenderer", "text", "runs"));
    }
  }
  const resolved = collectItemArtists(
    runsList,
    () => {
      const secondary = row.querySelector(".secondary-flex-columns");
      return secondary
        ? secondary.querySelectorAll('a[href*="channel/UC"]')
        : [...row.querySelectorAll('a[href*="channel/UC"]')].filter((link) => !link.closest("yt-formatted-string.title"));
    },
    () => row.querySelector(".secondary-flex-columns")?.textContent.trim() ?? "",
    col1Runs
  );

  let artists = resolved.artists;
  if (artists.length === 0 && videoId && !resolved.hasExcluded) {
    const parentCard = row.closest("#undercards") ? row.closest("ytmusic-card-shelf-renderer") : null;
    if (parentCard) {
      artists = cardArtistsMap.get(parentCard) ?? [];
    } else if (pageContext.artists.length > 0) {
      artists = pageContext.artists;
    }
  }

  return { videoId, artists };
}

export function extractTwoRowCard(card: Element, subtitleEl: Element | null, pageContext: PageContext): { videoId: string | null; artists: ArtistCandidate[] } {
  const data: unknown = Reflect.get(card, "data");
  const nav = getProp(data, "navigationEndpoint");
  const videoId =
    nonEmptyString(getProp(nav, "watchEndpoint", "videoId")) ??
    videoIdFromHref(card.querySelector('a.image-wrapper[href*="watch?v="]')?.getAttribute("href") ?? null);
  const browse = getProp(nav, "browseEndpoint");
  const browseId = nonEmptyString(getProp(browse, "browseId"));
  const pageType = nonEmptyString(pageTypeOfBrowse(browse));

  const subtitleRuns = getProp(data, "subtitle", "runs");
  if (!videoId) {
    const firstSubtitleLabel = (firstTextSegment(subtitleRuns) || (subtitleEl?.textContent.split(BULLET_SPLIT_PATTERN)[0] ?? "")).trim().toLowerCase();
    if (isSkippedBrowseItem(videoId, pageType, browseId, firstSubtitleLabel, true)) return { videoId: null, artists: [] };
  }

  if (!videoId && (pageType === "MUSIC_PAGE_TYPE_ARTIST" || browseId?.startsWith("UC"))) {
    const titleText = runsText(getProp(data, "title", "runs")) || (card.querySelector("yt-formatted-string.title")?.textContent.trim() ?? "");
    const artists: ArtistCandidate[] =
      titleText !== "" || browseId ? [{ ...(titleText ? { name: titleText } : {}), ...(browseId ? { channelId: browseId } : {}) }] : [];
    return { videoId: null, artists };
  }

  const resolved = collectItemArtists(
    [subtitleRuns],
    () => card.querySelectorAll('.subtitle a[href*="channel/UC"]'),
    () => subtitleEl?.textContent.trim() ?? "",
    subtitleRuns
  );
  let artists = resolved.artists;

  if (
    artists.length === 0 &&
    !videoId &&
    pageType === "MUSIC_PAGE_TYPE_ALBUM" &&
    !resolved.hasExcluded &&
    pageContext.isArtistHeader &&
    pageContext.artists.length > 0
  ) {
    artists = pageContext.artists;
  }

  return { videoId, artists };
}
