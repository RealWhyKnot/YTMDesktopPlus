export function runScript(payload: unknown) {
  type Source = "youtube" | "you" | "artist" | "community";
  type Watch = { element: Element; observer: MutationObserver };
  type State = { entries: Map<string, Source>; watches: Watch[]; timer: ReturnType<typeof setTimeout> | null; schedule: () => void };

  const GLOBAL = "__ytmdAiChips";
  const CHIP = "ytmd-ai-chip";
  const TOOLTIPS = {
    youtube: "Labeled as AI by YouTube Music",
    you: "Marked as AI by you",
    artist: "Another song by this artist is labeled as AI",
    community: "On a community AI artist list",
  } as const satisfies Record<Source, string>;

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  function isSource(value: unknown): value is Source {
    return value === "youtube" || value === "you" || value === "artist" || value === "community";
  }
  function isState(value: unknown): value is State {
    return isRecord(value) && value.entries instanceof Map && Array.isArray(value.watches) && typeof value.schedule === "function";
  }

  function stop(state: State) {
    for (const watch of state.watches) watch.observer.disconnect();
    state.watches = [];
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
  }

  const existing: unknown = Reflect.get(window, GLOBAL);
  const current = isState(existing) ? existing : null;

  const entries = new Map<string, Source>();
  const incoming = isRecord(payload) ? payload.entries : undefined;
  for (const entry of Array.isArray(incoming) ? incoming : []) {
    if (!Array.isArray(entry)) continue;
    const videoId: unknown = entry[0];
    const source: unknown = entry[1];
    if (typeof videoId === "string" && isSource(source)) entries.set(videoId, source);
  }

  if ((isRecord(payload) && payload.disable === true) || entries.size === 0) {
    if (current) stop(current);
    for (const chip of document.querySelectorAll(`.${CHIP}`)) chip.remove();
    Reflect.deleteProperty(window, GLOBAL);
    return true;
  }

  const playerVideoId = (bar: Element): string | null => {
    const api: unknown = Reflect.get(bar, "playerApi");
    const getVideoData: unknown = isRecord(api) ? api.getVideoData : undefined;
    if (typeof getVideoData !== "function") return null;
    const data: unknown = Reflect.apply(getVideoData, api, []);
    return isRecord(data) && typeof data.video_id === "string" ? data.video_id : null;
  };

  const rowVideoId = (row: Element): string | null => {
    const data: unknown = Reflect.get(row, "data");
    return isRecord(data) && typeof data.videoId === "string" ? data.videoId : null;
  };

  const place = (state: State, host: Element | null, videoId: string | null) => {
    if (!host) return;
    const chip = host.querySelector(`:scope > .${CHIP}`);
    const source = videoId ? state.entries.get(videoId) : undefined;
    if (!videoId || !source) {
      chip?.remove();
      return;
    }
    if (chip instanceof HTMLElement && chip.dataset.videoId === videoId && chip.dataset.source === source) return;
    const next = chip instanceof HTMLElement ? chip : document.createElement("span");
    next.className = CHIP;
    next.dataset.videoId = videoId;
    next.dataset.source = source;
    next.title = TOOLTIPS[source];
    next.setAttribute("aria-label", TOOLTIPS[source]);
    next.textContent = "AI";
    if (!next.isConnected) host.insertBefore(next, host.querySelector(":scope > #badges") ?? host.firstChild);
  };

  const watch = (state: State, element: Element | null) => {
    if (!element || state.watches.some((item) => item.element === element)) return;
    const observer = new MutationObserver(state.schedule);
    observer.observe(element, { subtree: true, childList: true });
    state.watches.push({ element, observer });
  };

  const render = (state: State) => {
    state.watches = state.watches.filter((item) => {
      if (item.element.isConnected) return true;
      item.observer.disconnect();
      return false;
    });
    const bar = document.querySelector("ytmusic-app-layout>ytmusic-player-bar");
    if (bar) {
      watch(state, bar.querySelector(".content-info-wrapper"));
      place(state, bar.querySelector(".content-info-wrapper .byline-wrapper"), playerVideoId(bar));
    }
    for (const queue of document.querySelectorAll("ytmusic-player-queue")) {
      watch(state, queue);
      for (const row of queue.querySelectorAll("ytmusic-player-queue-item")) place(state, row.querySelector(".byline-wrapper"), rowVideoId(row));
    }
  };

  const state: State = current ?? {
    entries,
    watches: [],
    timer: null,
    schedule: () => undefined,
  };
  state.entries = entries;
  state.schedule = () => {
    if (state.timer) return;
    state.timer = setTimeout(() => {
      state.timer = null;
      render(state);
    }, 120);
  };
  for (const item of state.watches) item.observer.disconnect();
  state.watches = [];
  Reflect.set(window, GLOBAL, state);
  render(state);
  return true;
}
