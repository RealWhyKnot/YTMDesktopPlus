import { type AiSource } from "../rules";
import {
  CHIP_CLASS,
  applyPlan,
  classifyChipMutations,
  clearDirtyTargets,
  createChipScheduler,
  findDirectChildById,
  findDirectChip,
  firstNonChipChild,
  hasMeasuredBox,
  isPlayerOwnedChip,
  isQuickHidden,
  isViewHidden,
  isVisible,
  nextNonChipSibling,
  queueClearChips,
  selectActiveHeader,
  type ChipScheduler,
  type DirtyTargets,
  type RenderPlan,
} from "./chips-dirty";
import {
  candidateKey,
  collectItemArtists,
  emptySets,
  extractCardShelf,
  extractListItem,
  extractTwoRowCard,
  firstItem,
  getProp,
  isDirectoryEmpty,
  isRecord,
  isSource,
  nonEmptyString,
  pageTypeOfBrowse,
  queryMainCard,
  readDirectory,
  resolveCandidate,
  runsText,
  type ArtistCandidate,
  type DirectorySets,
  type PageContext,
} from "./chips-extract";

type Watch = { element: Element; observer: MutationObserver };

type State = DirtyTargets & {
  labels: Map<string, AiSource>;
  directory: DirectorySets;
  watches: Watch[];
  rowObserver: IntersectionObserver | null;
  deferredRows: Set<Element>;
  readyRows: Set<Element>;
  seenRows: WeakSet<Element>;
  eagerItemsCount: number;
  scheduler: ChipScheduler;
  isDisposed: boolean;
  containerContexts: WeakMap<Element, PageContext>;
  cardArtistsMap: WeakMap<Element, ArtistCandidate[]>;
  schedule: () => void;
  onVisibilityChange: () => void;
  onNavigate: () => void;
};

const GLOBAL = "__ytmdAiChips";
const LAZY_ROW_THRESHOLD = 16;
const LAZY_ROW_ROOT_MARGIN = "800px 0px";
const EMPTY_PAGE_CONTEXT: PageContext = { artists: [], isArtistHeader: false };

function isState(value: unknown): value is State {
  return isRecord(value) && value.labels instanceof Map && isRecord(value.directory) && Array.isArray(value.watches) && typeof value.schedule === "function";
}

function resetRowObserver(state: State) {
  state.rowObserver?.disconnect();
  state.rowObserver = null;
  state.deferredRows.clear();
  state.readyRows.clear();
  state.seenRows = new WeakSet();
  state.eagerItemsCount = 0;
}

function ensureRowObserver(state: State): IntersectionObserver | null {
  if (state.rowObserver) return state.rowObserver;
  if (typeof IntersectionObserver !== "function") return null;
  state.rowObserver = new IntersectionObserver(
    (entries) => {
      if (state.isDisposed) return;
      let hasIntersecting = false;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target;
        state.rowObserver?.unobserve(target);
        state.deferredRows.delete(target);
        if (!target.isConnected) continue;
        state.readyRows.add(target);
        state.seenRows.add(target);
        if (target.tagName.toLowerCase() === "ytmusic-two-row-item-renderer") state.dirtyCards.add(target);
        else state.dirtyRows.add(target);
        hasIntersecting = true;
      }
      if (hasIntersecting) {
        state.scheduler.resetBurst();
        state.schedule();
      }
    },
    { rootMargin: LAZY_ROW_ROOT_MARGIN }
  );
  return state.rowObserver;
}

function planChip(
  plan: RenderPlan,
  host: Element | null,
  anchor: ChildNode | null,
  source: AiSource | null,
  videoId: string | null,
  aiKey: string | null,
  shouldRequireVisible = true
) {
  if (!host) return;
  const existing = findDirectChip(host);
  if (!source) {
    if (existing) plan.removals.add(existing);
    return;
  }
  if (shouldRequireVisible && !isVisible(host, plan.visibilityCache)) {
    if (existing) plan.removals.add(existing);
    return;
  }
  const isExistingUsable = existing !== null && (!shouldRequireVisible || isVisible(existing, plan.visibilityCache));
  if (
    isExistingUsable &&
    (aiKey === null ? existing.dataset.aiKey === undefined : existing.dataset.aiKey === aiKey) &&
    existing.dataset.source === source &&
    (existing.dataset.videoId ?? "") === (videoId ?? "")
  ) {
    return;
  }
  if (existing && !isExistingUsable) plan.removals.add(existing);
  plan.placements.push({ host, anchor, existing: isExistingUsable ? existing : null, source, videoId, aiKey });
}

function planPlayerChip(plan: RenderPlan, state: State, host: Element | null, videoId: string | null) {
  const source = videoId ? (state.labels.get(videoId) ?? null) : null;
  const anchor = host ? (findDirectChildById(host, "badges") ?? firstNonChipChild(host)) : null;
  planChip(plan, host, anchor, source, videoId, null, false);
}

function planMultiChip(
  plan: RenderPlan,
  state: State,
  host: Element | null,
  anchor: ChildNode | null,
  videoId: string | null,
  artists: ArtistCandidate[]
): AiSource | null {
  const source = host && (artists.length > 0 || videoId) ? resolveCandidate(state.directory, videoId, artists) : null;
  const aiKey = source ? candidateKey(videoId, artists) : null;
  planChip(plan, host, anchor, source, videoId, aiKey);
  return source;
}

function planImmersiveHeader(plan: RenderPlan, state: State, header: Element): PageContext {
  const data: unknown = Reflect.get(header, "data");
  const subscribe = getProp(data, "subscriptionButton", "subscribeButtonRenderer");
  const firstEndpoint = firstItem(getProp(subscribe, "serviceEndpoints"));
  const firstChannelId = firstItem(getProp(firstEndpoint, "subscribeEndpoint", "channelIds"));
  const pathMatch = /^\/channel\/(UC[\w-]+)/.exec(window.location.pathname);
  const channelId = nonEmptyString(getProp(subscribe, "channelId")) ?? nonEmptyString(firstChannelId) ?? pathMatch?.[1] ?? null;
  const titleEl = header.querySelector("h1 yt-formatted-string.title");
  const name = runsText(getProp(data, "title", "runs")) || (titleEl?.textContent.trim() ?? "");
  const artists: ArtistCandidate[] = name || channelId ? [{ ...(name ? { name } : {}), ...(channelId ? { channelId } : {}) }] : [];
  planMultiChip(plan, state, titleEl?.parentElement ?? null, nextNonChipSibling(titleEl), null, artists);
  return { artists, isArtistHeader: true };
}

function planResponsiveHeader(plan: RenderPlan, state: State, header: Element): PageContext {
  const data: unknown = Reflect.get(header, "data");
  const subtitleText = runsText(getProp(data, "subtitle", "runs")) || (header.querySelector(".subtitle")?.textContent.trim() ?? "");
  const straplineRuns = getProp(data, "straplineTextOne", "runs");
  const straplineArray = Array.isArray(straplineRuns) ? straplineRuns : [];
  const hasUserChannel = straplineArray.some(
    (run) => pageTypeOfBrowse(getProp(run, "navigationEndpoint", "browseEndpoint")) === "MUSIC_PAGE_TYPE_USER_CHANNEL"
  );
  const hasArtistStrapline = straplineArray.some((run) => pageTypeOfBrowse(getProp(run, "navigationEndpoint", "browseEndpoint")) === "MUSIC_PAGE_TYPE_ARTIST");
  const isPlaylist = /^playlist\b/i.test(subtitleText);
  const isPodcast = /^podcast\b/i.test(subtitleText);
  const isAlbumSubtitle = /^(?:album|single|ep)\b/i.test(subtitleText);

  let artists: ArtistCandidate[] = [];
  if (!hasUserChannel && !isPlaylist && !isPodcast) {
    artists = collectItemArtists(
      [straplineRuns],
      () => header.querySelectorAll('.strapline a[href*="channel/UC"]'),
      () => {
        const straplineEl = header.querySelector("div.strapline yt-formatted-string.strapline-text");
        return runsText(straplineRuns) || (straplineEl?.textContent.trim() ?? "");
      },
      straplineRuns,
      isAlbumSubtitle
    ).artists;
  }

  const strapline = header.querySelector("div.strapline");
  const straplineText = strapline?.querySelector("yt-formatted-string.strapline-text") ?? null;
  planMultiChip(plan, state, strapline && straplineText ? strapline : null, nextNonChipSibling(straplineText), null, artists);

  const canFallback = !isPlaylist && !isPodcast && (hasArtistStrapline || isAlbumSubtitle);
  return { artists: canFallback ? artists : [], isArtistHeader: false };
}

function planCardShelf(plan: RenderPlan, state: State, card: Element): ArtistCandidate[] {
  const subtitleContainer = queryMainCard(card, "div.subtitle-container");
  const subtitleEl = subtitleContainer?.querySelector("yt-formatted-string.subtitle") ?? null;
  const host = subtitleContainer && subtitleEl ? subtitleContainer : null;
  const { videoId, artists } = extractCardShelf(card, subtitleEl);
  planMultiChip(plan, state, host, subtitleEl, videoId, artists);
  return artists;
}

function planListItem(plan: RenderPlan, state: State, row: Element, pageContext: PageContext, cardArtistsMap: WeakMap<Element, ArtistCandidate[]>) {
  const titleColumn = row.querySelector("div.title-column");
  const titleEl = titleColumn?.querySelector("yt-formatted-string.title") ?? null;
  const host = titleColumn && titleEl ? titleColumn : null;
  const anchor = nextNonChipSibling(titleEl);
  const { videoId, artists } = extractListItem(row, titleEl, pageContext, cardArtistsMap);
  planMultiChip(plan, state, host, anchor, videoId, artists);
}

function planTwoRowCard(plan: RenderPlan, state: State, card: Element, pageContext: PageContext) {
  const group = card.querySelector("span.substring-group");
  const subtitleEl = group?.querySelector("yt-formatted-string.subtitle") ?? null;
  const host = group && subtitleEl ? group : null;
  const { videoId, artists } = extractTwoRowCard(card, subtitleEl, pageContext);
  planMultiChip(plan, state, host, subtitleEl, videoId, artists);
}

function renderPlayerBar(plan: RenderPlan, state: State, watchElement?: (element: Element | null, options: MutationObserverInit) => void) {
  const bar = document.querySelector("ytmusic-app-layout>ytmusic-player-bar");
  if (!bar) return;
  watchElement?.(bar.querySelector(".content-info-wrapper"), { subtree: true, childList: true });
  const api: unknown = Reflect.get(bar, "playerApi");
  const getVideoData: unknown = isRecord(api) ? api.getVideoData : undefined;
  const data: unknown = typeof getVideoData === "function" ? Reflect.apply(getVideoData, api, []) : undefined;
  const videoId = isRecord(data) ? nonEmptyString(data.video_id) : null;
  planPlayerChip(plan, state, bar.querySelector(".content-info-wrapper .byline-wrapper"), videoId);
}

function renderIncremental(state: State) {
  const plan: RenderPlan = { visibilityCache: new WeakMap(), removals: new Set(), placements: [] };
  if (state.isPlayerBarDirty) renderPlayerBar(plan, state);
  for (const item of state.dirtyQueueItems) {
    if (!item.isConnected) continue;
    const data: unknown = Reflect.get(item, "data");
    const videoId = isRecord(data) ? nonEmptyString(data.videoId) : null;
    planPlayerChip(plan, state, item.querySelector(".byline-wrapper"), videoId);
  }
  const measuredContainers = new Map<Element, boolean>();
  const isContainerMeasured = (container: Element) => {
    const wasMeasured = measuredContainers.get(container);
    if (wasMeasured !== undefined) return wasMeasured;
    const isMeasured = hasMeasuredBox(container);
    measuredContainers.set(container, isMeasured);
    return isMeasured;
  };
  const drainDirtyItems = (items: Set<Element>, renderItem: (item: Element, container: Element) => void) => {
    let unreadyCount = 0;
    for (const item of items) {
      if (!state.readyRows.has(item) && !state.seenRows.has(item) && !isQuickHidden(item)) unreadyCount++;
    }
    const shouldDeferNew = state.eagerItemsCount + unreadyCount > LAZY_ROW_THRESHOLD;
    for (const item of items) {
      const isReady = state.readyRows.delete(item);
      if (!item.isConnected) {
        state.rowObserver?.unobserve(item);
        state.deferredRows.delete(item);
        continue;
      }
      const container = item.closest("ytmusic-browse-response, ytmusic-search-page");
      if (!container) continue;
      if (!isVisible(container, plan.visibilityCache) || isQuickHidden(item)) {
        state.rowObserver?.unobserve(item);
        state.deferredRows.delete(item);
        queueClearChips(plan, item);
        continue;
      }
      if (!isReady && state.deferredRows.has(item)) continue;
      if (!isReady && !state.seenRows.has(item) && (shouldDeferNew || state.rowObserver !== null) && isContainerMeasured(container)) {
        const observer = ensureRowObserver(state);
        if (observer) {
          state.deferredRows.add(item);
          observer.observe(item);
          continue;
        }
      }
      if (!state.seenRows.has(item)) {
        state.seenRows.add(item);
        state.eagerItemsCount++;
      }
      renderItem(item, container);
    }
  };
  drainDirtyItems(state.dirtyRows, (row, container) =>
    planListItem(plan, state, row, state.containerContexts.get(container) ?? EMPTY_PAGE_CONTEXT, state.cardArtistsMap)
  );
  drainDirtyItems(state.dirtyCards, (card, container) => planTwoRowCard(plan, state, card, state.containerContexts.get(container) ?? EMPTY_PAGE_CONTEXT));
  state.readyRows.clear();
  clearDirtyTargets(state);
  applyPlan(plan);
}

function render(state: State) {
  if (state.isDisposed) return;
  if (!state.isFullDirty) {
    renderIncremental(state);
    return;
  }
  clearDirtyTargets(state);
  resetRowObserver(state);

  state.watches = state.watches.filter((item) => {
    if (item.element.isConnected) return true;
    item.observer.disconnect();
    return false;
  });

  const watchElement = (element: Element | null, options: MutationObserverInit) => {
    if (!element || state.watches.some((item) => item.element === element)) return;
    const observer = new MutationObserver((records) => {
      if (classifyChipMutations(state, records)) state.schedule();
    });
    observer.observe(element, options);
    state.watches.push({ element, observer });
  };

  const plan: RenderPlan = {
    visibilityCache: new WeakMap(),
    removals: new Set(),
    placements: [],
  };

  renderPlayerBar(plan, state, watchElement);

  for (const queue of document.querySelectorAll("ytmusic-player-queue")) {
    watchElement(queue, { subtree: true, childList: true });
    for (const row of queue.querySelectorAll("ytmusic-player-queue-item")) {
      const data: unknown = Reflect.get(row, "data");
      const videoId = isRecord(data) ? nonEmptyString(data.videoId) : null;
      planPlayerChip(plan, state, row.querySelector(".byline-wrapper"), videoId);
    }
  }

  const contentWatchOptions: MutationObserverInit = { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "href"] };
  const contentContainer = document.querySelector("ytmusic-app-layout#layout #content") ?? document.querySelector("ytmusic-app-layout #content");
  if (contentContainer) {
    watchElement(contentContainer, contentWatchOptions);
  } else {
    for (const page of document.querySelectorAll("ytmusic-browse-response, ytmusic-search-page")) {
      watchElement(page, contentWatchOptions);
    }
  }

  const cardArtistsMap = new WeakMap<Element, ArtistCandidate[]>();
  const containerContexts = new WeakMap<Element, PageContext>();
  state.cardArtistsMap = cardArtistsMap;
  state.containerContexts = containerContexts;
  const containers = document.querySelectorAll("ytmusic-browse-response, ytmusic-search-page");
  for (const container of containers) {
    if (!isVisible(container, plan.visibilityCache)) {
      queueClearChips(plan, container);
      continue;
    }
    const headers = [...container.querySelectorAll("ytmusic-immersive-header-renderer, ytmusic-responsive-header-renderer")];
    const activeHeader = selectActiveHeader(headers, plan.visibilityCache);
    let pageContext: PageContext = EMPTY_PAGE_CONTEXT;
    for (const header of headers) {
      if (header !== activeHeader) queueClearChips(plan, header);
    }
    if (activeHeader) {
      pageContext =
        activeHeader.tagName.toLowerCase() === "ytmusic-immersive-header-renderer"
          ? planImmersiveHeader(plan, state, activeHeader)
          : planResponsiveHeader(plan, state, activeHeader);
    }
    containerContexts.set(container, pageContext);
    for (const card of container.querySelectorAll("ytmusic-card-shelf-renderer")) {
      if (!isVisible(card, plan.visibilityCache)) {
        queueClearChips(plan, card);
        continue;
      }
      cardArtistsMap.set(card, planCardShelf(plan, state, card));
    }
    let hasMeasuredContainer: boolean | null = null;
    const isMeasured = () => (hasMeasuredContainer ??= hasMeasuredBox(container));
    const rows = container.querySelectorAll("ytmusic-responsive-list-item-renderer");
    const cards = container.querySelectorAll("ytmusic-two-row-item-renderer");
    const lazyObserver = rows.length + cards.length > LAZY_ROW_THRESHOLD && isMeasured() ? ensureRowObserver(state) : null;
    for (const row of rows) {
      if (isQuickHidden(row)) {
        queueClearChips(plan, row);
        continue;
      }
      if (lazyObserver) {
        state.deferredRows.add(row);
        lazyObserver.observe(row);
        continue;
      }
      state.seenRows.add(row);
      state.eagerItemsCount++;
      planListItem(plan, state, row, pageContext, cardArtistsMap);
    }
    for (const card of cards) {
      if (isQuickHidden(card)) {
        queueClearChips(plan, card);
        continue;
      }
      if (lazyObserver) {
        state.deferredRows.add(card);
        lazyObserver.observe(card);
        continue;
      }
      state.seenRows.add(card);
      state.eagerItemsCount++;
      planTwoRowCard(plan, state, card, pageContext);
    }
    for (const chip of container.querySelectorAll(`.${CHIP_CLASS}`)) {
      if (plan.removals.has(chip) || isPlayerOwnedChip(chip)) continue;
      if (state.deferredRows.size > 0) {
        const chipItem = chip.closest("ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer");
        if (chipItem && state.deferredRows.has(chipItem)) continue;
      }
      if (!isVisible(chip, plan.visibilityCache)) plan.removals.add(chip);
    }
  }

  applyPlan(plan);
}

function stopState(state: State) {
  state.isDisposed = true;
  resetRowObserver(state);
  for (const watch of state.watches) watch.observer.disconnect();
  state.watches = [];
  window.removeEventListener("yt-navigate-finish", state.onNavigate);
  window.removeEventListener("popstate", state.onNavigate);
  document.removeEventListener("visibilitychange", state.onVisibilityChange);
  window.removeEventListener("ytmd-visibility-change", state.onVisibilityChange);
  state.scheduler.cancel();
  clearDirtyTargets(state);
}

export function runScript(payload: unknown) {
  const existing: unknown = Reflect.get(window, GLOBAL);
  const current = isState(existing) ? existing : null;

  if (isRecord(payload) && payload.disable === true) {
    if (current) stopState(current);
    for (const chip of document.querySelectorAll(`.${CHIP_CLASS}`)) chip.remove();
    Reflect.deleteProperty(window, GLOBAL);
    return true;
  }

  let labels = current ? current.labels : new Map<string, AiSource>();
  if (isRecord(payload) && Array.isArray(payload.entries)) {
    labels = new Map<string, AiSource>();
    for (const entry of payload.entries) {
      if (!Array.isArray(entry)) continue;
      const videoId: unknown = entry[0];
      const source: unknown = entry[1];
      if (typeof videoId === "string" && isSource(source)) labels.set(videoId, source);
    }
  }

  const isPreNormalized = isRecord(payload) && payload.directoryNormalized === true;
  const incomingDirectory = isRecord(payload) ? readDirectory(payload.directory, isPreNormalized) : null;
  const directory = incomingDirectory ? { ...(current ? current.directory : emptySets()), ...incomingDirectory } : current ? current.directory : emptySets();

  if (labels.size === 0 && isDirectoryEmpty(directory)) {
    if (current) stopState(current);
    for (const chip of document.querySelectorAll(`.${CHIP_CLASS}`)) chip.remove();
    Reflect.deleteProperty(window, GLOBAL);
    return true;
  }

  if (current && !current.isDisposed) {
    current.scheduler.cancel();
    current.scheduler.resetBurst();
    current.labels = labels;
    current.directory = directory;
    const isWatched = (element: Element | null) => element === null || current.watches.some((item) => item.element === element);
    let hasAllWatches = current.watches.length > 0 && current.watches.every((item) => item.element.isConnected);
    if (hasAllWatches && incomingDirectory === null) {
      const barInfo = document.querySelector("ytmusic-app-layout>ytmusic-player-bar .content-info-wrapper");
      const contentContainer = document.querySelector("ytmusic-app-layout#layout #content") ?? document.querySelector("ytmusic-app-layout #content");
      if (!isWatched(barInfo) || !isWatched(contentContainer)) {
        hasAllWatches = false;
      } else {
        if (!contentContainer) {
          for (const page of document.querySelectorAll("ytmusic-browse-response, ytmusic-search-page")) {
            if (!isWatched(page)) {
              hasAllWatches = false;
              break;
            }
          }
        }
        if (hasAllWatches) {
          for (const queue of document.querySelectorAll("ytmusic-player-queue")) {
            if (!isWatched(queue)) {
              hasAllWatches = false;
              break;
            }
          }
        }
      }
    }
    if (incomingDirectory !== null || !hasAllWatches) {
      current.isFullDirty = true;
    } else {
      current.isPlayerBarDirty = true;
      for (const item of document.querySelectorAll("ytmusic-player-queue ytmusic-player-queue-item")) {
        current.dirtyQueueItems.add(item);
      }
    }
    if (isViewHidden()) {
      current.scheduler.markPending();
      return true;
    }
    render(current);
    return true;
  }

  const noopScheduler: ChipScheduler = {
    schedule: () => undefined,
    cancel: () => undefined,
    resetBurst: () => undefined,
    markPending: () => undefined,
    flushPendingIfVisible: () => undefined,
  };
  const state: State = {
    labels,
    directory,
    watches: [],
    rowObserver: null,
    deferredRows: new Set(),
    readyRows: new Set(),
    seenRows: new WeakSet(),
    eagerItemsCount: 0,
    scheduler: noopScheduler,
    isDisposed: false,
    isFullDirty: true,
    isPlayerBarDirty: false,
    dirtyQueueItems: new Set(),
    dirtyRows: new Set(),
    dirtyCards: new Set(),
    containerContexts: new WeakMap(),
    cardArtistsMap: new WeakMap(),
    schedule: () => undefined,
    onVisibilityChange: () => undefined,
    onNavigate: () => undefined,
  };

  state.scheduler = createChipScheduler(
    () => state.isDisposed || Reflect.get(window, GLOBAL) !== state,
    () => render(state)
  );
  state.schedule = () => state.scheduler.schedule();
  state.onVisibilityChange = () => state.scheduler.flushPendingIfVisible();
  state.onNavigate = () => {
    state.scheduler.cancel();
    state.scheduler.resetBurst();
    state.isFullDirty = true;
    state.schedule();
  };

  window.addEventListener("yt-navigate-finish", state.onNavigate);
  window.addEventListener("popstate", state.onNavigate);
  document.addEventListener("visibilitychange", state.onVisibilityChange);
  window.addEventListener("ytmd-visibility-change", state.onVisibilityChange);
  Reflect.set(window, GLOBAL, state);
  render(state);
  return true;
}
