export type LyricWord = { text: string; start: number };
export type LyricLine = { text: string; start: number | null; end: number | null; words?: LyricWord[] };
export type LyricsPayload = { videoId: string; lines?: LyricLine[] | null; timed?: boolean; source?: string | null; autoScroll?: boolean };
export type MountedLyricLine = Omit<LyricLine, "text"> & { element: HTMLDivElement; spans: readonly Element[] };
export type LyricsPlayerApi = {
  getVideoData?: () => unknown;
  getCurrentTime?: () => unknown;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => unknown;
};

export type LyricsState = {
  data: LyricsPayload | null;
  root: HTMLDivElement | null;
  lines: MountedLyricLine[];
  active: number;
  passed: number;
  word: number;
  frame: number;
  resizeFrame: number;
  lastTailPx: number;
  cueTimer: ReturnType<typeof setTimeout> | 0;
  timer: ReturnType<typeof setInterval> | 0;
  autoScroll: boolean;
  scrolledAway: boolean;
  sawActiveOutOfView: boolean;
  peakAwayDistance: number;
  programmaticScroll: boolean;
  programmaticTimer: ReturnType<typeof setTimeout> | 0;
  scrollEndTimer: ReturnType<typeof setTimeout> | 0;
  bar: Element | null;
  tab: Element | null;
  observedTabs: Element[];
  observedTabParents: Element[];
  observedLayout: Element | null;
  observedPlayerPage: Element | null;
  video: HTMLVideoElement | null;
  layout: string;
  cachedFontSize: string;
  snapNext: boolean;
  toggleButton: HTMLButtonElement | null;
  syncButton: HTMLButtonElement | null;
  onVisibilityChange?: () => void;
  onNavigate?: () => void;
  tabObserver?: MutationObserver | null;
  layoutObserver?: MutationObserver | null;
  resizeObserver?: ResizeObserver | null;
  apply?: (next: unknown) => unknown;
};

export function createLyricsState(): LyricsState {
  return {
    data: null,
    root: null,
    lines: [],
    active: -1,
    passed: -1,
    word: -1,
    frame: 0,
    resizeFrame: 0,
    lastTailPx: -1,
    cueTimer: 0,
    timer: 0,
    autoScroll: true,
    scrolledAway: false,
    sawActiveOutOfView: false,
    peakAwayDistance: 0,
    programmaticScroll: false,
    programmaticTimer: 0,
    scrollEndTimer: 0,
    bar: null,
    tab: null,
    observedTabs: [],
    observedTabParents: [],
    observedLayout: null,
    observedPlayerPage: null,
    video: null,
    layout: "",
    cachedFontSize: "",
    snapNext: true,
    toggleButton: null,
    syncButton: null,
  };
}

export const LYRICS_PAGE_TYPE = "MUSIC_PAGE_TYPE_TRACK_LYRICS";
export const LYRICS_TAB_SELECTOR = `ytmusic-player-page ytmusic-tab-renderer[page-type="${LYRICS_PAGE_TYPE}"]:not([hidden])`;
export const ANY_PLAYER_TAB_SELECTOR = "ytmusic-player-page ytmusic-tab-renderer";
export const LYRICS_ANCHOR = 0.35;
export const LYRICS_SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

const SVG_NS = "http://www.w3.org/2000/svg";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isWord(value: unknown): value is LyricWord {
  return isRecord(value) && typeof value.text === "string" && typeof value.start === "number";
}

export function isLine(value: unknown): value is LyricLine {
  return (
    isRecord(value) &&
    typeof value.text === "string" &&
    (value.start === null || typeof value.start === "number") &&
    (value.end === null || typeof value.end === "number") &&
    (value.words === undefined || (Array.isArray(value.words) && value.words.every(isWord)))
  );
}

export function isLyricsPayload(value: unknown): value is LyricsPayload {
  return (
    isRecord(value) &&
    typeof value.videoId === "string" &&
    (value.lines === undefined || value.lines === null || (Array.isArray(value.lines) && value.lines.every(isLine))) &&
    (value.timed === undefined || typeof value.timed === "boolean") &&
    (value.source === undefined || value.source === null || typeof value.source === "string") &&
    (value.autoScroll === undefined || typeof value.autoScroll === "boolean")
  );
}

export function isPlayerApi(value: unknown): value is LyricsPlayerApi {
  return (
    isRecord(value) &&
    (value.getVideoData === undefined || typeof value.getVideoData === "function") &&
    (value.getCurrentTime === undefined || typeof value.getCurrentTime === "function") &&
    (value.seekTo === undefined || typeof value.seekTo === "function")
  );
}

export function isStore(value: unknown): value is { getState(): unknown } {
  return isRecord(value) && typeof value.getState === "function";
}

export type ElementLike = {
  readonly isConnected: boolean;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  closest(selector: string): ElementLike | null;
};

export type RectLike = {
  readonly top: number;
  readonly bottom: number;
  readonly height: number;
};

export type ScrollContainerLike = {
  readonly scrollTop: number;
  readonly clientHeight: number;
  getBoundingClientRect(): RectLike;
};

export type LineElementLike = {
  readonly isConnected: boolean;
  readonly offsetHeight: number;
  getClientRects(): { readonly length: number };
  getBoundingClientRect(): RectLike;
};

export type MountedLineLike = { readonly element: LineElementLike };

export function resolveLyricsPlayerApi(state: LyricsState): LyricsPlayerApi | undefined {
  if (!state.bar?.isConnected) state.bar = document.querySelector("ytmusic-app-layout>ytmusic-player-bar");
  const bar = state.bar;
  const api = bar && "playerApi" in bar ? bar.playerApi : undefined;
  return isPlayerApi(api) ? api : undefined;
}

export function readCurrentVideoId(api: LyricsPlayerApi | undefined): string | null {
  try {
    const data = api?.getVideoData?.();
    return isRecord(data) && typeof data.video_id === "string" ? data.video_id || null : null;
  } catch (error: unknown) {
    console.warn("Lyrics could not read the current track", error);
    return null;
  }
}

export function readSongTimeSeconds(api: LyricsPlayerApi | undefined, video: HTMLVideoElement): number {
  let seconds: unknown;
  try {
    seconds = api?.getCurrentTime?.();
  } catch {
    seconds = undefined;
  }
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0 ? seconds : video.currentTime;
}

export function isAdPlayingInStore(): boolean {
  try {
    const hook: unknown = Reflect.get(window, "__YTMD_HOOK__");
    const store = isRecord(hook) && isStore(hook.ytmStore) ? hook.ytmStore : undefined;
    const snapshot = store?.getState();
    return isRecord(snapshot) && isRecord(snapshot.player) && Boolean(snapshot.player.adPlaying);
  } catch (error: unknown) {
    console.warn("Lyrics could not read the ad state", error);
    return false;
  }
}

export function isLyricsTabElement<T extends ElementLike>(tab: T | null): tab is T {
  return tab !== null && tab.isConnected && tab.getAttribute("page-type") === LYRICS_PAGE_TYPE && !tab.hasAttribute("hidden");
}

export function isPlayerPageVisible(tab: ElementLike): boolean {
  const playerPage = tab.closest("ytmusic-player-page");
  if (!playerPage) return true;
  if (playerPage.hasAttribute("hidden")) return false;
  const layout = playerPage.closest("ytmusic-app-layout");
  if (layout && !layout.hasAttribute("player-page-open") && !playerPage.hasAttribute("player-page-open_") && !playerPage.hasAttribute("player-page-open")) {
    return false;
  }
  return true;
}

export function locateLyricLine(lines: readonly Pick<LyricLine, "start" | "end">[], time: number): { passed: number; active: number } {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const start = lines[mid]?.start;
    if (typeof start === "number" && start <= time) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  if (found < 0) return { passed: -1, active: -1 };
  const line = lines[found];
  if (!line) return { passed: -1, active: -1 };
  const next = lines[found + 1];
  const isEnded = typeof line.end === "number" && time >= line.end && (!next || typeof next.start !== "number" || next.start > line.end);
  return { passed: found, active: isEnded ? -1 : found };
}

export type LineLayoutMeasurement = {
  targetTop: number;
  isInZone: boolean;
  isOutOfView: boolean;
  hasRealLayout: boolean;
};

export function measureLineLayout(tab: ScrollContainerLike, line: MountedLineLike): LineLayoutMeasurement | null {
  if (!line.element.isConnected || line.element.getClientRects().length === 0) return null;
  const tabRect = tab.getBoundingClientRect();
  const lineRect = line.element.getBoundingClientRect();
  if (tabRect.height > 0 && lineRect.height <= 0) return null;
  const hasRealLayout = tabRect.height > 0 && lineRect.height > 0;
  const offset = lineRect.top - tabRect.top + tab.scrollTop;
  const targetTop = Math.max(0, offset - tab.clientHeight * LYRICS_ANCHOR + line.element.offsetHeight / 2);
  const margin = hasRealLayout ? Math.min(24, tabRect.height * 0.08) : 0;
  const isInZone = hasRealLayout && lineRect.bottom > tabRect.top + margin && lineRect.top < tabRect.bottom - margin;
  const isOutOfView = hasRealLayout && (lineRect.bottom <= tabRect.top || lineRect.top >= tabRect.bottom);
  return { targetTop, isInZone, isOutOfView, hasRealLayout };
}

export function shouldResumeFromMeasurement(
  scrollTop: number,
  clientHeight: number,
  measurement: LineLayoutMeasurement,
  hasSeenActiveOutOfView: boolean,
  peakAwayDistance: number
): boolean {
  const dist = Math.abs(scrollTop - measurement.targetTop);
  const reenterDist = Math.max(48, Math.min(96, clientHeight * 0.15));
  const hasReturnedToAnchor = peakAwayDistance > reenterDist && dist <= reenterDist;
  const hasReturnedFromShortScroll = peakAwayDistance > 36 && dist <= Math.min(24, peakAwayDistance * 0.5);
  if (!measurement.hasRealLayout) return hasReturnedToAnchor || hasReturnedFromShortScroll;
  return measurement.isInZone && (hasSeenActiveOutOfView || hasReturnedToAnchor || hasReturnedFromShortScroll);
}

export function nextLyricWakeDelayMs(
  lines: readonly MountedLyricLine[],
  activeIndex: number,
  passedIndex: number,
  timeMs: number,
  playbackRate: number
): number | null {
  let nextCueMs = Infinity;
  const activeLine = activeIndex >= 0 ? lines[activeIndex] : undefined;
  if (activeLine) {
    if (typeof activeLine.end === "number" && activeLine.end > timeMs && activeLine.end < nextCueMs) {
      nextCueMs = activeLine.end;
    }
    const lineWords = activeLine.words ?? [];
    if (lineWords.length === activeLine.spans.length && lineWords.length > 0) {
      for (const word of lineWords) {
        if (word.start > timeMs) {
          if (word.start < nextCueMs) nextCueMs = word.start;
          break;
        }
      }
    }
  }
  const nextIndex = Math.max(0, passedIndex + 1);
  for (let i = nextIndex; i < lines.length; i++) {
    const start = lines[i]?.start;
    if (typeof start === "number" && start > timeMs) {
      if (start < nextCueMs) nextCueMs = start;
      break;
    }
  }
  if (!Number.isFinite(nextCueMs)) return null;
  const rate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
  return Math.max(16, Math.min(15_000, Math.ceil((nextCueMs - timeMs) / rate)));
}

export function targetScrollTopForLine(tab: ScrollContainerLike, line: MountedLineLike): number | null {
  if (!line.element.isConnected || line.element.getClientRects().length === 0) return null;
  const tabRect = tab.getBoundingClientRect();
  const lineRect = line.element.getBoundingClientRect();
  if (tabRect.height > 0 && lineRect.height <= 0) return null;
  const offset = lineRect.top - tabRect.top + tab.scrollTop;
  return Math.max(0, offset - tab.clientHeight * LYRICS_ANCHOR + line.element.offsetHeight / 2);
}

export function isLineInReadingZone(tab: ScrollContainerLike, line: MountedLineLike): boolean {
  const tabRect = tab.getBoundingClientRect();
  const lineRect = line.element.getBoundingClientRect();
  if (tabRect.height <= 0 || lineRect.height <= 0) return false;
  const margin = Math.min(24, tabRect.height * 0.08);
  return lineRect.bottom > tabRect.top + margin && lineRect.top < tabRect.bottom - margin;
}

export function isLineOutOfView(tab: ScrollContainerLike, line: MountedLineLike): boolean {
  const tabRect = tab.getBoundingClientRect();
  const lineRect = line.element.getBoundingClientRect();
  if (tabRect.height <= 0 || lineRect.height <= 0) return false;
  return lineRect.bottom <= tabRect.top || lineRect.top >= tabRect.bottom;
}

export function shouldResumeAutoScroll(
  tab: ScrollContainerLike,
  line: MountedLineLike,
  targetTop: number,
  hasSeenActiveOutOfView: boolean,
  peakAwayDistance: number
): boolean {
  const dist = Math.abs(tab.scrollTop - targetTop);
  const tabRect = tab.getBoundingClientRect();
  const lineRect = line.element.getBoundingClientRect();
  const hasRealLayout = tabRect.height > 0 && lineRect.height > 0;
  const reenterDist = Math.max(48, Math.min(96, tab.clientHeight * 0.15));
  const hasReturnedToAnchor = peakAwayDistance > reenterDist && dist <= reenterDist;
  const hasReturnedFromShortScroll = peakAwayDistance > 36 && dist <= Math.min(24, peakAwayDistance * 0.5);
  if (!hasRealLayout) return hasReturnedToAnchor || hasReturnedFromShortScroll;
  const isInZone = isLineInReadingZone(tab, line);
  return isInZone && (hasSeenActiveOutOfView || hasReturnedToAnchor || hasReturnedFromShortScroll);
}

export function createSyncIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", "M12 5v14m-6-6 6 6 6-6");
  svg.appendChild(path);
  return svg;
}

export function createAutoScrollToggle(isEnabled: boolean, onToggle: () => void): { container: HTMLDivElement; button: HTMLButtonElement } {
  const container = document.createElement("div");
  container.className = "ytmd-lyrics-controls";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ytmd-lyrics-toggle";
  button.setAttribute("role", "switch");
  button.setAttribute("aria-checked", isEnabled ? "true" : "false");
  const label = document.createElement("span");
  label.textContent = "Auto-scroll";
  const track = document.createElement("span");
  track.className = "ytmd-lyrics-switch-track";
  track.setAttribute("aria-hidden", "true");
  const thumb = document.createElement("span");
  thumb.className = "ytmd-lyrics-switch-thumb";
  track.appendChild(thumb);
  button.appendChild(label);
  button.appendChild(track);
  button.addEventListener("click", onToggle);
  container.appendChild(button);
  return { container, button };
}

export function createSyncButton(onClick: () => void): { container: HTMLDivElement; button: HTMLButtonElement } {
  const container = document.createElement("div");
  container.className = "ytmd-lyrics-sync-wrap";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ytmd-lyrics-sync";
  button.hidden = true;
  button.dataset.visible = "false";
  button.appendChild(createSyncIcon());
  const label = document.createElement("span");
  label.textContent = "Back to current";
  button.appendChild(label);
  button.addEventListener("click", onClick);
  container.appendChild(button);
  return { container, button };
}

export function sameElements(left: readonly Element[], right: readonly Element[]): boolean {
  return left.length === right.length && left.every((el, index) => el === right[index]);
}

export function syncLyricsObservers(state: LyricsState, candidateTab: Element | null, onChange: () => void): void {
  if (typeof MutationObserver !== "function") return;
  const allTabs = [...document.querySelectorAll(ANY_PLAYER_TAB_SELECTOR)];
  if (candidateTab && !allTabs.includes(candidateTab)) allTabs.push(candidateTab);
  const parents: Element[] = [];
  for (const entry of allTabs) {
    if (entry.parentElement && !parents.includes(entry.parentElement)) parents.push(entry.parentElement);
  }
  const playerPage =
    candidateTab?.closest("ytmusic-player-page") ?? allTabs[0]?.closest("ytmusic-player-page") ?? document.querySelector("ytmusic-player-page");
  if (playerPage && !parents.includes(playerPage)) parents.push(playerPage);

  if (!sameElements(allTabs, state.observedTabs) || !sameElements(parents, state.observedTabParents)) {
    state.tabObserver?.disconnect();
    state.tabObserver = null;
    state.observedTabs = allTabs;
    state.observedTabParents = parents;
    if (allTabs.length > 0 || parents.length > 0) {
      const observer = new MutationObserver(onChange);
      for (const entry of allTabs) observer.observe(entry, { attributes: true, attributeFilter: ["hidden", "page-type"] });
      for (const parent of parents) observer.observe(parent, { childList: true });
      state.tabObserver = observer;
    }
  }
  const layout = playerPage?.closest("ytmusic-app-layout") ?? null;
  if (playerPage !== state.observedPlayerPage || layout !== state.observedLayout) {
    state.layoutObserver?.disconnect();
    state.layoutObserver = null;
    state.observedPlayerPage = playerPage;
    state.observedLayout = layout;
    if (playerPage || layout) {
      const observer = new MutationObserver(onChange);
      if (layout) observer.observe(layout, { attributes: true, attributeFilter: ["player-page-open"] });
      if (playerPage) observer.observe(playerPage, { attributes: true, attributeFilter: ["player-page-open", "player-page-open_", "hidden"] });
      state.layoutObserver = observer;
    }
  }
}

export function buildLyricLinesList(data: LyricsPayload): { list: HTMLDivElement; lines: MountedLyricLine[] } {
  const list = document.createElement("div");
  list.className = "ytmd-lyrics-lines";
  const mounted: MountedLyricLine[] = [];
  for (const line of data.lines ?? []) {
    const element = document.createElement("div");
    element.className = "ytmd-lyrics-line";
    element.dir = "auto";
    const text = typeof line.text === "string" ? line.text : "";
    const spans: Element[] = [];
    if (data.timed && typeof line.start === "number") {
      element.dataset.start = String(line.start);
      if (!text) {
        element.setAttribute("data-break", "");
        element.textContent = "♪";
      } else if (Array.isArray(line.words) && line.words.length > 0) {
        line.words.forEach((word, index) => {
          if (index > 0) element.appendChild(document.createTextNode(" "));
          const span = document.createElement("span");
          span.className = "ytmd-lyrics-word";
          span.textContent = word.text;
          element.appendChild(span);
          spans.push(span);
        });
      } else {
        element.textContent = text;
      }
    } else if (!text) {
      element.setAttribute("data-gap", "");
    } else {
      element.textContent = text;
    }
    list.appendChild(element);
    mounted.push({ element, start: line.start, end: line.end, words: line.words, spans });
  }
  return { list, lines: mounted };
}

export function cancelLyricsResizeFrame(state: LyricsState): void {
  if (!state.resizeFrame) return;
  cancelAnimationFrame(state.resizeFrame);
  state.resizeFrame = 0;
}

export function attachLyricsResizeObserver(state: LyricsState, tab: Element, onResize: () => void): void {
  if (typeof ResizeObserver !== "function") return;
  const observer = new ResizeObserver(() => {
    state.layout = "";
    state.cachedFontSize = "";
    if (!state.resizeFrame) {
      state.resizeFrame = requestAnimationFrame(() => {
        state.resizeFrame = 0;
        onResize();
      });
    }
  });
  observer.observe(tab);
  if (state.root) observer.observe(state.root);
  state.resizeObserver = observer;
}
