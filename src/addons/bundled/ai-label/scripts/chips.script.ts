import { type AiSource } from "../rules";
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

type State = {
  labels: Map<string, AiSource>;
  directory: DirectorySets;
  watches: Watch[];
  rafId: number | null;
  isQueued: boolean;
  isPendingWhileHidden: boolean;
  isDisposed: boolean;
  schedule: () => void;
  onVisibilityChange: () => void;
};

type PlannedPlacement = {
  host: Element;
  anchor: ChildNode | null;
  existing: HTMLElement | null;
  source: AiSource;
  videoId: string | null;
  aiKey: string | null;
};

type RenderPlan = {
  visibilityCache: WeakMap<Element, boolean>;
  removals: Set<Element>;
  placements: PlannedPlacement[];
};

const GLOBAL = "__ytmdAiChips";
const CHIP = "ytmd-ai-chip";
const TOOLTIPS = {
  youtube: "Labeled as AI by YouTube Music",
  you: "Marked as AI by you",
  artist: "Another song by this artist is labeled as AI",
  community: "On a community AI artist list",
} as const satisfies Record<AiSource, string>;

function isState(value: unknown): value is State {
  return isRecord(value) && value.labels instanceof Map && isRecord(value.directory) && Array.isArray(value.watches) && typeof value.schedule === "function";
}

function isQuickHidden(element: Element): boolean {
  return element.hasAttribute("hidden") || (element instanceof HTMLElement && (Boolean(element.hidden) || element.style.display === "none"));
}

function isElementHidden(element: Element, cache: WeakMap<Element, boolean>): boolean {
  const wasHidden = cache.get(element);
  if (wasHidden !== undefined) return wasHidden;
  if (isQuickHidden(element)) {
    cache.set(element, true);
    return true;
  }
  if (element.parentElement && isElementHidden(element.parentElement, cache)) {
    cache.set(element, true);
    return true;
  }
  const isHidden = typeof window.getComputedStyle === "function" && window.getComputedStyle(element).display === "none";
  cache.set(element, isHidden);
  return isHidden;
}

function isVisible(element: Element, cache: WeakMap<Element, boolean>): boolean {
  return !isElementHidden(element, cache);
}

function isChipNode(node: Node): boolean {
  return node instanceof HTMLElement && node.classList.contains(CHIP);
}

function isOnlyChipChildListMutation(record: MutationRecord): boolean {
  if (record.type !== "childList") return false;
  if (record.addedNodes.length === 0 && record.removedNodes.length === 0) return false;
  for (const node of record.addedNodes) {
    if (!isChipNode(node)) return false;
  }
  for (const node of record.removedNodes) {
    if (!isChipNode(node)) return false;
  }
  return true;
}

function nextNonChipSibling(node: Node | null): ChildNode | null {
  let next = node?.nextSibling ?? null;
  while (next && isChipNode(next)) next = next.nextSibling;
  return next;
}

function firstNonChipChild(parent: Element): ChildNode | null {
  let child = parent.firstChild;
  while (child && isChipNode(child)) child = child.nextSibling;
  return child;
}

function setChipContent(chip: HTMLElement, source: AiSource, videoId: string | null, aiKey: string | null) {
  if (chip.className !== CHIP) chip.className = CHIP;
  if (aiKey !== null) {
    if (chip.dataset.aiKey !== aiKey) chip.dataset.aiKey = aiKey;
  } else if (chip.dataset.aiKey !== undefined) {
    delete chip.dataset.aiKey;
  }
  if (videoId) {
    if (chip.dataset.videoId !== videoId) chip.dataset.videoId = videoId;
  } else if (chip.dataset.videoId !== undefined) {
    delete chip.dataset.videoId;
  }
  if (chip.dataset.source !== source) chip.dataset.source = source;
  const tooltip = TOOLTIPS[source];
  if (chip.title !== tooltip) chip.title = tooltip;
  if (chip.getAttribute("aria-label") !== tooltip) chip.setAttribute("aria-label", tooltip);
  if (chip.textContent !== "AI") chip.textContent = "AI";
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
  const existing = host.querySelector(`:scope > .${CHIP}`);
  if (!source) {
    if (existing) plan.removals.add(existing);
    return;
  }
  if (shouldRequireVisible && !isVisible(host, plan.visibilityCache)) {
    if (existing) plan.removals.add(existing);
    return;
  }
  const isExistingUsable = existing instanceof HTMLElement && (!shouldRequireVisible || isVisible(existing, plan.visibilityCache));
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
  const anchor = host ? (host.querySelector(":scope > #badges") ?? firstNonChipChild(host)) : null;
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

function hasMeasuredBox(element: Element): boolean {
  if (typeof element.getBoundingClientRect !== "function") return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0;
}

function selectActiveHeader(headers: Element[], visibilityCache: WeakMap<Element, boolean>): Element | null {
  const visibleHeaders = headers.filter((header) => isVisible(header, visibilityCache));
  if (visibleHeaders.length === 0) return null;
  if (visibleHeaders.length === 1) return visibleHeaders[0] ?? null;
  const measured = visibleHeaders.filter(hasMeasuredBox);
  return measured[0] ?? visibleHeaders[0] ?? null;
}

function isPlayerOwnedChip(chip: Element): boolean {
  return chip.closest("ytmusic-player-bar, ytmusic-player-queue") !== null;
}

function queueClearChips(plan: RenderPlan, root: Element) {
  for (const chip of root.querySelectorAll(`.${CHIP}`)) {
    if (!isPlayerOwnedChip(chip)) plan.removals.add(chip);
  }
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

function render(state: State) {
  if (state.isDisposed) return;
  state.watches = state.watches.filter((item) => {
    if (item.element.isConnected) return true;
    item.observer.disconnect();
    return false;
  });

  const watchElement = (element: Element | null, options: MutationObserverInit) => {
    if (!element || state.watches.some((item) => item.element === element)) return;
    const observer = new MutationObserver((records) => {
      if (records.every(isOnlyChipChildListMutation)) return;
      state.schedule();
    });
    observer.observe(element, options);
    state.watches.push({ element, observer });
  };

  const plan: RenderPlan = {
    visibilityCache: new WeakMap(),
    removals: new Set(),
    placements: [],
  };

  const bar = document.querySelector("ytmusic-app-layout>ytmusic-player-bar");
  if (bar) {
    watchElement(bar.querySelector(".content-info-wrapper"), { subtree: true, childList: true });
    const api: unknown = Reflect.get(bar, "playerApi");
    const getVideoData: unknown = isRecord(api) ? api.getVideoData : undefined;
    const data: unknown = typeof getVideoData === "function" ? Reflect.apply(getVideoData, api, []) : undefined;
    const videoId = isRecord(data) ? nonEmptyString(data.video_id) : null;
    planPlayerChip(plan, state, bar.querySelector(".content-info-wrapper .byline-wrapper"), videoId);
  }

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
  const containers = document.querySelectorAll("ytmusic-browse-response, ytmusic-search-page");
  for (const container of containers) {
    if (!isVisible(container, plan.visibilityCache)) {
      queueClearChips(plan, container);
      continue;
    }
    const headers = [...container.querySelectorAll("ytmusic-immersive-header-renderer, ytmusic-responsive-header-renderer")];
    const activeHeader = selectActiveHeader(headers, plan.visibilityCache);
    let pageContext: PageContext = { artists: [], isArtistHeader: false };
    for (const header of headers) {
      if (header !== activeHeader) queueClearChips(plan, header);
    }
    if (activeHeader) {
      pageContext =
        activeHeader.tagName.toLowerCase() === "ytmusic-immersive-header-renderer"
          ? planImmersiveHeader(plan, state, activeHeader)
          : planResponsiveHeader(plan, state, activeHeader);
    }
    for (const card of container.querySelectorAll("ytmusic-card-shelf-renderer")) {
      if (!isVisible(card, plan.visibilityCache)) {
        queueClearChips(plan, card);
        continue;
      }
      cardArtistsMap.set(card, planCardShelf(plan, state, card));
    }
    for (const row of container.querySelectorAll("ytmusic-responsive-list-item-renderer")) {
      if (isQuickHidden(row)) {
        queueClearChips(plan, row);
        continue;
      }
      planListItem(plan, state, row, pageContext, cardArtistsMap);
    }
    for (const card of container.querySelectorAll("ytmusic-two-row-item-renderer")) {
      if (isQuickHidden(card)) {
        queueClearChips(plan, card);
        continue;
      }
      planTwoRowCard(plan, state, card, pageContext);
    }
    for (const chip of container.querySelectorAll(`.${CHIP}`)) {
      if (!plan.removals.has(chip) && !isPlayerOwnedChip(chip) && !isVisible(chip, plan.visibilityCache)) plan.removals.add(chip);
    }
  }

  for (const chip of plan.removals) chip.remove();
  for (const item of plan.placements) {
    const chip = item.existing ?? document.createElement("span");
    setChipContent(chip, item.source, item.videoId, item.aiKey);
    if (!chip.isConnected) {
      const before = item.anchor?.parentNode === item.host ? item.anchor : null;
      item.host.insertBefore(chip, before);
    }
  }
}

function stopState(state: State) {
  state.isDisposed = true;
  for (const watch of state.watches) watch.observer.disconnect();
  state.watches = [];
  window.removeEventListener("yt-navigate-finish", state.schedule);
  window.removeEventListener("popstate", state.schedule);
  document.removeEventListener("visibilitychange", state.onVisibilityChange);
  if (state.rafId !== null && typeof window.cancelAnimationFrame === "function") {
    window.cancelAnimationFrame(state.rafId);
  }
  state.rafId = null;
  state.isQueued = false;
}

export function runScript(payload: unknown) {
  const existing: unknown = Reflect.get(window, GLOBAL);
  const current = isState(existing) ? existing : null;

  if (isRecord(payload) && payload.disable === true) {
    if (current) stopState(current);
    for (const chip of document.querySelectorAll(`.${CHIP}`)) chip.remove();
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

  const incomingDirectory = isRecord(payload) ? readDirectory(payload.directory) : null;
  const directory = incomingDirectory ?? (current ? current.directory : emptySets());

  if (labels.size === 0 && isDirectoryEmpty(directory)) {
    if (current) stopState(current);
    for (const chip of document.querySelectorAll(`.${CHIP}`)) chip.remove();
    Reflect.deleteProperty(window, GLOBAL);
    return true;
  }

  if (current && !current.isDisposed) {
    if (current.rafId !== null && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(current.rafId);
    }
    current.rafId = null;
    current.isQueued = false;
    current.labels = labels;
    current.directory = directory;
    render(current);
    return true;
  }

  const state: State = {
    labels,
    directory,
    watches: [],
    rafId: null,
    isQueued: false,
    isPendingWhileHidden: false,
    isDisposed: false,
    schedule: () => undefined,
    onVisibilityChange: () => undefined,
  };

  const flush = () => {
    state.rafId = null;
    state.isQueued = false;
    if (state.isDisposed || Reflect.get(window, GLOBAL) !== state) return;
    if (document.hidden) {
      state.isPendingWhileHidden = true;
      return;
    }
    state.isPendingWhileHidden = false;
    render(state);
  };

  state.schedule = () => {
    if (state.isDisposed || state.rafId !== null || state.isQueued) return;
    if (document.hidden) {
      state.isPendingWhileHidden = true;
      return;
    }
    if (typeof window.requestAnimationFrame === "function") {
      state.rafId = window.requestAnimationFrame(flush);
    } else {
      state.isQueued = true;
      queueMicrotask(flush);
    }
  };

  state.onVisibilityChange = () => {
    if (!document.hidden && state.isPendingWhileHidden) {
      state.isPendingWhileHidden = false;
      state.schedule();
    }
  };

  window.addEventListener("yt-navigate-finish", state.schedule);
  window.addEventListener("popstate", state.schedule);
  document.addEventListener("visibilitychange", state.onVisibilityChange);
  Reflect.set(window, GLOBAL, state);
  render(state);
  return true;
}
