import path from "node:path";
import { setAddonSettingsMany } from "../../../main/addons/context";
import type { BundledAddonDefinition } from "../../../main/addons/managed-addon";
import { RepeatMode, type AddonSettingsSection, type PlayerQueue, type Unsubscribe, type VideoDetails } from "../../../shared/addons/sdk";
import { YtmViewUnavailableError } from "~shared/addons/errors";
import { aiLabelManifest } from "./manifest";
import { createLabelCache } from "./cache";
import { createChecker } from "./checker";
import { createCommunityList, type CommunityChangeEvent } from "./community";
import {
  artistKey,
  decide,
  indexRules,
  isDecidedByRules,
  readRules,
  removeRule,
  toggleArtist,
  toggleSong,
  type AiSource,
  type Rules,
  type RulesLookup,
  type Track,
} from "./rules";
import { ACTIONS, LIST_PAGE, buildSections, readMode, readRemoveKey, statusText } from "./settings-ui";
import { RESOLVE_WINDOW_MS, createSkipper } from "./skipper";
import { createLabelStore } from "./store";

import chipsCss from "./chips.user.css?raw";
import checkScript from "./scripts/check.script?raw";
import chipsScript from "./scripts/chips.script?raw";

export type ChipDirectory = {
  allowedSongs: string[];
  markedSongs: string[];
  allowedArtists: string[];
  markedArtists: string[];
  cachedSongs: string[];
  cachedArtists: string[];
  communityNames: string[];
  communityChannelIds: string[];
  communityNamesText?: string;
  communityChannelIdsText?: string;
};

function emptyDirectory(): ChipDirectory {
  return {
    allowedSongs: [],
    markedSongs: [],
    allowedArtists: [],
    markedArtists: [],
    cachedSongs: [],
    cachedArtists: [],
    communityNames: [],
    communityChannelIds: [],
  };
}

export const PREFETCH_AHEAD = 3;
export const QUEUE_SETTLE_MS = 1500;
export const HELD_SKIP_RETRY_MS = 15_000;
export const COMMUNITY_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const NOTIFY_TEXT_LIMIT = 80;

function trackOf(details: VideoDetails | null | undefined): Track | null {
  if (!details || details.id === "") return null;
  return {
    videoId: details.id,
    title: details.title,
    artist: details.author,
    ...(details.channelId ? { channelId: details.channelId } : {}),
  };
}

function queueItems(queue: PlayerQueue | null): Track[] {
  if (!queue) return [];
  const result: Track[] = [];
  for (const item of queue.items) {
    if (item) result.push({ videoId: item.videoId, title: item.title, artist: item.author });
  }
  for (const item of queue.automixItems) {
    if (item) result.push({ videoId: item.videoId, title: item.title, artist: item.author });
  }
  return result;
}

export function upcomingTracks(queue: PlayerQueue | null, count: number): Track[] {
  if (!queue || count <= 0) return [];
  const result: Track[] = [];
  for (let i = Math.max(queue.selectedItemIndex + 1, 0); i < queue.items.length && result.length < count; i++) {
    const item = queue.items[i];
    if (item) result.push({ videoId: item.videoId, title: item.title, artist: item.author });
  }
  for (let i = 0; i < queue.automixItems.length && result.length < count; i++) {
    const item = queue.automixItems[i];
    if (item) result.push({ videoId: item.videoId, title: item.title, artist: item.author });
  }
  return result;
}

export function hasNextTrack(queue: PlayerQueue | null): boolean {
  if (!queue) return false;
  return queue.selectedItemIndex < queue.items.length - 1 || queue.automixItems.length > 0 || queue.isInfinite || queue.repeatMode === RepeatMode.All;
}

function clip(text: string): string {
  const characters = Array.from(text.trim());
  return characters.length <= NOTIFY_TEXT_LIMIT ? characters.join("") : `${characters.slice(0, NOTIFY_TEXT_LIMIT - 1).join("")}…`;
}

const aiLabelAddon = {
  manifest: aiLabelManifest,

  activate(ctx) {
    ctx.settings.registerDefaults({
      mode: "label",
      artistRule: false,
      useCommunityList: true,
      markedSongs: [],
      allowedSongs: [],
      markedArtists: [],
      allowedArtists: [],
    });
    ctx.ytmview.registerScript("check", checkScript);
    ctx.ytmview.registerScript("chips", chipsScript);
    const css = ctx.ytmview.insertCSS(chipsCss);

    const cache = createLabelCache();
    const store = createLabelStore(ctx.paths.data ? path.join(ctx.paths.data, "labels.json") : null, cache, ctx.log);
    let onCommunityChanged: (event: CommunityChangeEvent) => void = () => undefined;
    const community = createCommunityList({
      file: ctx.paths.data ? path.join(ctx.paths.data, "community-artists.json") : null,
      log: ctx.log,
      onChange: (event) => onCommunityChanged(event),
    });
    const actions = new Map<string, Unsubscribe>();
    const listLimit = { marked: LIST_PAGE, allowed: LIST_PAGE };
    let isActive = true;
    let isViewLoaded = false;
    let lastSkipped: Track | null = null;
    let queueTimer: ReturnType<typeof setTimeout> | null = null;
    let heldSkip: { track: Track; source: AiSource; at: number } | null = null;
    let matchedTrack: { videoId: string; isMatched: boolean } | null = null;
    let shownChips = "";
    let shownRulesKey = "";
    let shownCachedKey = "";
    let shownCommunityKey = "";
    let isDirectoryInitialized = false;
    let isShownOn = false;
    let rulesVersion = 0;
    let shownBadge = "";
    let shownSections = "";

    const mode = () => readMode(ctx.settings.get("mode"));
    const isArtistRuleEnabled = () => ctx.settings.get("artistRule") === true;
    const isCommunityListOn = () => ctx.settings.get("useCommunityList") === true;
    let cachedRules: { rules: Rules; lookup: RulesLookup } | null = null;
    const readRuleState = (): { rules: Rules; lookup: RulesLookup } => {
      if (!cachedRules) {
        const parsed = readRules((key) => ctx.settings.get(key));
        cachedRules = { rules: parsed, lookup: indexRules(parsed) };
      }
      return cachedRules;
    };
    const currentTrack = () => trackOf(ctx.player.getState().videoDetails);
    const syncCommunityMatch = (track: Track | null) => {
      matchedTrack = track ? { videoId: track.videoId, isMatched: community.hasMatch(track) } : null;
    };
    const verdictFor = (track: Pick<Track, "videoId" | "artist" | "channelId">, state: { rules: Rules; lookup: RulesLookup } = readRuleState()) =>
      decide(track, {
        rules: state.rules,
        lookup: state.lookup,
        label: cache.get(track.videoId)?.label ?? "unknown",
        isArtistRuleOn: isArtistRuleEnabled(),
        hasAiArtist: (name) => cache.hasAiArtist(name),
        isCommunityListOn: isCommunityListOn(),
        hasCommunityMatch: community.hasMatch(track),
      });

    const resetShownChips = () => {
      shownChips = "";
      shownRulesKey = "";
      shownCachedKey = "";
      shownCommunityKey = "";
      isDirectoryInitialized = false;
      isShownOn = false;
    };

    const pushChips = (entries: [string, AiSource][], isOn: boolean, current: Rules) => {
      if (!isViewLoaded) return;
      const entriesKey = JSON.stringify(entries);
      const hasEntriesChange = entriesKey !== shownChips;
      if (!isOn) {
        const needsOffPush = !isDirectoryInitialized || isShownOn;
        if (!hasEntriesChange && !needsOffPush) return;
        const previousState = {
          entries: shownChips,
          rules: shownRulesKey,
          cached: shownCachedKey,
          community: shownCommunityKey,
          isInit: isDirectoryInitialized,
          isOn: isShownOn,
        };
        shownChips = entriesKey;
        shownRulesKey = "off";
        shownCachedKey = "off";
        shownCommunityKey = "off";
        isDirectoryInitialized = true;
        isShownOn = false;
        const payload = needsOffPush ? { entries: [], directory: emptyDirectory() } : { entries: [] };
        void ctx.ytmview.invokeScript("chips", payload).catch((error: unknown) => {
          if (shownChips === entriesKey && shownRulesKey === "off") {
            shownChips = previousState.entries;
            shownRulesKey = previousState.rules;
            shownCachedKey = previousState.cached;
            shownCommunityKey = previousState.community;
            isDirectoryInitialized = previousState.isInit;
            isShownOn = previousState.isOn;
          }
          ctx.log.warn("AI chips could not be drawn", error);
        });
        return;
      }

      const isArtistRuleOn = isArtistRuleEnabled();
      const isCommunityOn = isCommunityListOn();
      const needsFull = !isDirectoryInitialized || !isShownOn;
      const rulesKey = String(rulesVersion);
      const cachedKeyFor = (aiVersion: number) => `${aiVersion}:${isArtistRuleOn ? 1 : 0}`;
      const cachedKey = cachedKeyFor(cache.aiVersion);
      const communityKey = isCommunityOn ? `${community.version}:1` : "0";
      const hasRulesChange = needsFull || rulesKey !== shownRulesKey;
      const hasCachedChange = needsFull || cachedKey !== shownCachedKey;
      const hasCommunityChange = needsFull || communityKey !== shownCommunityKey;
      const hasDirectoryChange = hasRulesChange || hasCachedChange || hasCommunityChange;
      if (!hasEntriesChange && !hasDirectoryChange) return;

      const patch: Partial<ChipDirectory> = {};
      if (hasRulesChange) {
        patch.allowedSongs = current.allowedSongs.map((rule) => rule.videoId);
        patch.markedSongs = current.markedSongs.map((rule) => rule.videoId);
        patch.allowedArtists = current.allowedArtists.map((rule) => artistKey(rule.name)).filter((name) => name !== "");
        patch.markedArtists = current.markedArtists.map((rule) => artistKey(rule.name)).filter((name) => name !== "");
      }
      if (hasCachedChange) {
        const aiSnapshot = cache.snapshotAi();
        patch.cachedSongs = aiSnapshot.videoIds;
        patch.cachedArtists = isArtistRuleOn ? aiSnapshot.artistKeys : [];
      }
      const isPreNormalizedCommunity = hasCommunityChange && isCommunityOn;
      if (hasCommunityChange) {
        const snapshot = isCommunityOn ? community.snapshotText() : { namesText: "", channelIdsText: "" };
        patch.communityNamesText = snapshot.namesText;
        patch.communityChannelIdsText = snapshot.channelIdsText;
      }

      const finalCachedKey = hasCachedChange ? cachedKeyFor(cache.aiVersion) : cachedKey;
      const previousState = {
        entries: shownChips,
        rules: shownRulesKey,
        cached: shownCachedKey,
        community: shownCommunityKey,
        isInit: isDirectoryInitialized,
        isOn: isShownOn,
      };
      shownChips = entriesKey;
      shownRulesKey = rulesKey;
      shownCachedKey = finalCachedKey;
      shownCommunityKey = communityKey;
      isDirectoryInitialized = true;
      isShownOn = true;
      const payload: { entries: [string, AiSource][]; directory?: Partial<ChipDirectory>; directoryNormalized?: boolean } = hasDirectoryChange
        ? isPreNormalizedCommunity
          ? { entries, directory: patch, directoryNormalized: true }
          : { entries, directory: patch }
        : { entries };
      void ctx.ytmview.invokeScript("chips", payload).catch((error: unknown) => {
        if (hasEntriesChange && shownChips === entriesKey) shownChips = previousState.entries;
        if (hasRulesChange && shownRulesKey === rulesKey) shownRulesKey = previousState.rules;
        if (hasCachedChange && shownCachedKey === finalCachedKey) shownCachedKey = previousState.cached;
        if (hasCommunityChange && shownCommunityKey === communityKey) shownCommunityKey = previousState.community;
        if (needsFull) {
          isDirectoryInitialized = previousState.isInit;
          isShownOn = previousState.isOn;
        }
        ctx.log.warn("AI chips could not be drawn", error);
      });
    };

    const syncActions = (sections: AddonSettingsSection[]) => {
      const keys = new Set(sections.flatMap((section) => section.fields.filter((field) => field.type === "button").map((field) => field.key)));
      for (const [key, unsubscribe] of actions) {
        if (keys.has(key)) continue;
        unsubscribe();
        actions.delete(key);
      }
      for (const key of keys)
        if (!actions.has(key))
          actions.set(
            key,
            ctx.settings.onAction(key, () => handleAction(key))
          );
    };

    const refresh = () => {
      if (!isActive) return;
      const ruleState = readRuleState();
      const current = ruleState.rules;
      const now = currentTrack();
      const isOn = mode() !== "off";
      const entries = new Map<string, AiSource>();
      if (isOn) {
        for (const track of now ? [now, ...queueItems(ctx.player.getQueue())] : queueItems(ctx.player.getQueue())) {
          if (entries.has(track.videoId)) continue;
          const verdict = verdictFor(track, ruleState);
          if (verdict.kind === "ai") entries.set(track.videoId, verdict.source);
        }
      }
      pushChips([...entries], isOn, current);

      const nowVerdict = now ? verdictFor(now, ruleState) : null;
      const badge = isOn && nowVerdict?.kind === "ai" ? { icon: "info", text: "AI", tooltip: statusText(nowVerdict) } : null;
      const badgeKey = JSON.stringify(badge);
      if (badgeKey !== shownBadge) {
        shownBadge = badgeKey;
        ctx.titlebar.setBadge(badge);
      }

      const sections = buildSections({
        now: now && nowVerdict ? { track: now, verdict: nowVerdict, isLabeledByYouTube: cache.get(now.videoId)?.label === "ai" } : null,
        lastSkipped,
        rules: current,
        listLimit,
        savedLabels: cache.size,
        community: { ...community.status(), enabled: isCommunityListOn() },
      });
      const sectionsKey = JSON.stringify(sections);
      if (sectionsKey !== shownSections) {
        shownSections = sectionsKey;
        ctx.settings.registerSettingsUI(sections);
        syncActions(sections);
      }
    };

    const checker = createChecker({
      check: (videoId, timeoutMs) => ctx.ytmview.invokeScript("check", { videoId, timeoutMs }),
      cache,
      onLabel: (videoId, label) => {
        ctx.log.info(`AI label ${videoId} ${label}`);
        store.schedule();
        refresh();
      },
      log: ctx.log,
    });

    const prefetch = () => {
      if (!isActive || !isViewLoaded) return;
      if (mode() === "off") {
        checker.want([]);
        return;
      }
      const ruleState = readRuleState();
      const now = currentTrack();
      const targets = [...(now ? [now] : []), ...upcomingTracks(ctx.player.getQueue(), PREFETCH_AHEAD)];
      checker.want(targets.filter((track) => !isDecidedByRules(ruleState.rules, track, ruleState.lookup)));
    };

    const playAnyway = (track: Track) => {
      if (!isActive) return;
      skipper.allowOnce(track.videoId);
      const index = queueItems(ctx.player.getQueue()).findIndex((item) => item.videoId === track.videoId);
      if (index >= 0 && ctx.playback.playQueueIndex(index)) return;
      void ctx.playback
        .cueTrack({ videoId: track.videoId, playlistId: null, anchor: null })
        .catch((error: unknown) => ctx.log.warn("Playing the skipped song failed", error));
    };

    const skipper = createSkipper({
      currentId: () => currentTrack()?.videoId ?? null,
      isAdPlaying: () => ctx.player.getState().adPlaying,
      hasNext: () => hasNextTrack(ctx.player.getQueue()),
      next: () => ctx.playback.next(),
      onSkipped: (track) => {
        lastSkipped = track;
        const title = clip(track.title || track.videoId);
        ctx.notifications.show({
          title: "Skipped an AI song",
          body: track.artist
            ? `${title} by ${clip(track.artist)}. Click to play it anyway. Always allow this artist in Settings > Addons > AI song labels.`
            : `${title}. Click to play it anyway.`,
          onClick: () => playAnyway(track),
        });
        refresh();
      },
      onHalted: (count) => {
        ctx.notifications.show({ title: "Stopped skipping AI songs", body: `${count} songs in a row were AI. Skipping starts again after a song that isn't.` });
      },
      log: ctx.log,
    });

    const considerSkip = (track: Track, source: AiSource) => {
      const outcome = skipper.consider(track, source);
      heldSkip = outcome === "no-next" ? { track, source, at: Date.now() } : null;
    };

    onCommunityChanged = ({ dataChanged }) => {
      if (!isActive) return;
      const now = currentTrack();
      const wasCommunityMatch = now !== null && matchedTrack?.videoId === now.videoId && matchedTrack.isMatched;
      syncCommunityMatch(now);
      refresh();
      if (!dataChanged) return;
      if (now && mode() === "skip" && !wasCommunityMatch) {
        const verdict = verdictFor(now);
        if (verdict.kind === "ai" && verdict.source === "community") considerSkip(now, verdict.source);
      }
    };

    const retryHeldSkip = () => {
      const held = heldSkip;
      heldSkip = null;
      if (!held || !isActive || mode() !== "skip" || currentTrack()?.videoId !== held.track.videoId) return;
      if (Date.now() - held.at <= HELD_SKIP_RETRY_MS) considerSkip(held.track, held.source);
    };

    const evaluateSkip = (track: Track) => {
      if (!isActive || mode() !== "skip") return;
      const verdict = verdictFor(track);
      if (verdict.kind === "ai") {
        considerSkip(track, verdict.source);
        return;
      }
      if (verdict.kind !== "unknown") {
        skipper.cleared();
        return;
      }
      const startedAt = Date.now();
      void checker
        .resolve(track)
        .then(() => {
          if (!isActive || mode() !== "skip" || currentTrack()?.videoId !== track.videoId) return;
          const later = verdictFor(track);
          if (later.kind === "ai" && Date.now() - startedAt <= RESOLVE_WINDOW_MS) considerSkip(track, later.source);
          else if (later.kind !== "ai") skipper.cleared();
        })
        .catch((error: unknown) => ctx.log.warn("AI skip check failed", error));
    };

    const applyRules = (changes: Partial<Rules>) => {
      setAddonSettingsMany(ctx.settings, changes);
      cachedRules = null;
      rulesVersion++;
      refresh();
      prefetch();
    };

    const handleAction = (key: string) => {
      const now = currentTrack();
      const current = readRuleState().rules;
      switch (key) {
        case ACTIONS.markSong:
        case ACTIONS.markArtist:
          if (!now) return;
          applyRules(key === ACTIONS.markSong ? toggleSong(current, "markedSongs", now) : toggleArtist(current, "markedArtists", now.artist));
          evaluateSkip(now);
          return;
        case ACTIONS.allowSong:
          if (now) applyRules(toggleSong(current, "allowedSongs", now));
          return;
        case ACTIONS.allowArtist:
          if (now) applyRules(toggleArtist(current, "allowedArtists", now.artist));
          return;
        case ACTIONS.playSkipped:
          if (lastSkipped) playAnyway(lastSkipped);
          return;
        case ACTIONS.allowSkippedArtist:
          if (lastSkipped) applyRules(toggleArtist(current, "allowedArtists", lastSkipped.artist));
          return;
        case ACTIONS.moreMarked:
          listLimit.marked += LIST_PAGE;
          refresh();
          return;
        case ACTIONS.moreAllowed:
          listLimit.allowed += LIST_PAGE;
          refresh();
          return;
        case ACTIONS.clearLabels:
          cache.clear();
          void store.flush().catch((error: unknown) => ctx.log.warn("Clearing saved AI labels failed", error));
          refresh();
          prefetch();
          return;
        case ACTIONS.refreshCommunity:
          if (isCommunityListOn()) {
            void community.refresh({ force: true }).catch((error: unknown) => ctx.log.warn("Refreshing community AI artist list failed", error));
          }
          return;
        default: {
          const removal = readRemoveKey(key);
          if (removal) applyRules(removeRule(current, removal.list, removal.id));
        }
      }
    };

    const refreshCommunityIfNeeded = () => {
      if (!isActive || mode() === "off" || !isCommunityListOn()) return;
      void community.refresh().catch((error: unknown) => ctx.log.warn("Refreshing community AI artist list failed", error));
    };

    const onSettingChanged = () => {
      cachedRules = null;
      rulesVersion++;
      if (mode() === "off") skipper.reset();
      refresh();
      prefetch();
      refreshCommunityIfNeeded();
    };

    const unsubscribes = [
      ...["mode", "artistRule", "useCommunityList", "markedSongs", "allowedSongs", "markedArtists", "allowedArtists"].map((key) =>
        ctx.settings.onDidChange(key, onSettingChanged)
      ),
      ctx.ytmview.onLoaded(() => {
        isViewLoaded = true;
        resetShownChips();
        refresh();
        prefetch();
      }),
      ctx.player.on("trackChanged", ({ current }) => {
        const track = trackOf(current);
        heldSkip = null;
        syncCommunityMatch(track);
        prefetch();
        refresh();
        if (track) evaluateSkip(track);
      }),
      ctx.player.on("queueChanged", () => {
        if (queueTimer) clearTimeout(queueTimer);
        queueTimer = setTimeout(() => {
          queueTimer = null;
          prefetch();
          refresh();
          retryHeldSkip();
        }, QUEUE_SETTLE_MS);
      }),
      ctx.player.on("adStateChanged", ({ adPlaying }) => {
        if (adPlaying) return;
        const waiting = skipper.adEnded();
        if (waiting) evaluateSkip(waiting);
      }),
    ];

    const communityTimer = setInterval(refreshCommunityIfNeeded, COMMUNITY_CHECK_INTERVAL_MS);

    const loadInitialData = async () => {
      await Promise.allSettled([
        store.load().catch((error: unknown) => ctx.log.warn("Loading saved AI labels failed", error)),
        community.load().catch((error: unknown) => ctx.log.warn("Loading community AI artist list failed", error)),
      ]);
      if (!isActive) return;
      const now = currentTrack();
      syncCommunityMatch(now);
      refresh();
      prefetch();
      if (now && mode() === "skip") {
        const verdict = verdictFor(now);
        if (verdict.kind === "ai" && verdict.source === "community") considerSkip(now, verdict.source);
      }
      refreshCommunityIfNeeded();
    };
    void loadInitialData().catch((error: unknown) => ctx.log.warn("Loading AI label data failed", error));

    syncCommunityMatch(currentTrack());
    refresh();

    return {
      async destroy() {
        isActive = false;
        resetShownChips();
        for (const unsubscribe of unsubscribes) unsubscribe();
        for (const unsubscribe of actions.values()) unsubscribe();
        actions.clear();
        if (queueTimer) clearTimeout(queueTimer);
        queueTimer = null;
        clearInterval(communityTimer);
        community.dispose();
        checker.dispose();
        ctx.titlebar.setBadge(null);
        void css.remove().catch((error: unknown) => ctx.log.warn("Removing AI chip styles failed", error));
        void ctx.ytmview.invokeScript("chips", { disable: true }).catch((error: unknown) => {
          if (error instanceof YtmViewUnavailableError) ctx.log.debug("Skipped removing AI chips because YouTube Music is unloaded");
          else ctx.log.warn("Removing AI chips failed", error);
        });
        await store.flush();
      },
    };
  },
} satisfies BundledAddonDefinition;

export { aiLabelAddon };
