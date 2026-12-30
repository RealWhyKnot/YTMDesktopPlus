import {
  ANY_PLAYER_TAB_SELECTOR,
  LYRICS_ANCHOR,
  LYRICS_SCROLL_KEYS,
  LYRICS_TAB_SELECTOR,
  buildLyricLinesList,
  createAutoScrollToggle,
  createLyricsState,
  createSyncButton,
  isAdPlayingInStore,
  isLineOutOfView,
  isLyricsPayload,
  isLyricsTabElement,
  isPlayerPageVisible,
  isRecord,
  locateLyricLine,
  readCurrentVideoId,
  readSongTimeSeconds,
  resolveLyricsPlayerApi,
  shouldResumeAutoScroll,
  targetScrollTopForLine,
  type LyricsState,
} from "./lyrics-helpers";

export function runScript(payload: unknown) {
  const pageWindow: Omit<Window, "matchMedia" | "getSelection"> & {
    __ytmdLyrics?: LyricsState;
    __ytmdViewVisible?: boolean;
    ytmd?: { postAddonMessage?: (addonId: string, name: string, payload?: unknown) => unknown };
    matchMedia?: Window["matchMedia"];
    getSelection?: Window["getSelection"];
  } = window;

  const existing = pageWindow.__ytmdLyrics;
  if (existing?.apply) return existing.apply(payload);

  const leadMs = 120;
  const programmaticGuardMs = 650;
  const scrollEndFallbackMs = 140;

  const state = createLyricsState();

  const playerApi = () => resolveLyricsPlayerApi(state);
  const currentVideoId = () => readCurrentVideoId(playerApi());
  const findVideo = () => document.querySelector<HTMLVideoElement>("ytmusic-player video") ?? document.querySelector("video");
  const songTime = (video: HTMLVideoElement) => readSongTimeSeconds(playerApi(), video);
  const adPlaying = () => isAdPlayingInStore();

  const reducedMotion = () => pageWindow.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const isPageHidden = () => document.hidden || pageWindow.__ytmdViewVisible === false;
  const isTabShown = (tab: Element | null): tab is Element =>
    isLyricsTabElement(tab) && !isPageHidden() && isPlayerPageVisible(tab) && tab.getClientRects().length > 0;
  const isRootRenderable = (tab: Element): boolean =>
    Boolean(state.root?.isConnected && state.root.parentNode === tab && tab.classList.contains("ytmd-lyrics-on") && state.root.getClientRects().length > 0);

  const clearProgrammatic = () => {
    state.programmaticScroll = false;
    if (state.programmaticTimer !== 0) {
      clearTimeout(state.programmaticTimer);
      state.programmaticTimer = 0;
    }
  };

  const clearScrollEndTimer = () => {
    if (state.scrollEndTimer !== 0) {
      clearTimeout(state.scrollEndTimer);
      state.scrollEndTimer = 0;
    }
  };

  const resetScrollAway = () => {
    state.scrolledAway = false;
    state.sawActiveOutOfView = false;
    state.peakAwayDistance = 0;
    clearScrollEndTimer();
  };

  const updateSyncDirection = () => {
    const syncButton = state.syncButton;
    const tab = state.tab;
    const line = state.lines[state.active];
    if (!syncButton || !tab || !line || !isTabShown(tab) || !isRootRenderable(tab)) return;
    const targetTop = targetScrollTopForLine(tab, line);
    if (targetTop === null) return;
    syncButton.dataset.direction = targetTop < tab.scrollTop ? "up" : "down";
  };

  const updateControlsUI = () => {
    if (state.toggleButton) state.toggleButton.setAttribute("aria-checked", state.autoScroll ? "true" : "false");
    const syncButton = state.syncButton;
    if (!syncButton) return;
    const shouldShow = Boolean(state.autoScroll && state.scrolledAway && state.data?.timed && state.active >= 0);
    if (shouldShow) updateSyncDirection();
    if (shouldShow === (syncButton.dataset.visible === "true")) return;
    if (shouldShow) {
      syncButton.hidden = false;
      syncButton.dataset.visible = "true";
      return;
    }
    const wasFocused = document.activeElement === syncButton;
    syncButton.dataset.visible = "false";
    syncButton.hidden = true;
    if (wasFocused && state.tab instanceof HTMLElement) {
      if (!state.tab.hasAttribute("tabindex")) state.tab.tabIndex = -1;
      state.tab.focus({ preventScroll: true });
    }
  };

  const recordAwayPosition = () => {
    const tab = state.tab;
    const line = state.lines[state.active];
    if (!tab || !line || !isTabShown(tab) || !isRootRenderable(tab)) return;
    const targetTop = targetScrollTopForLine(tab, line);
    if (targetTop !== null) {
      state.peakAwayDistance = Math.max(state.peakAwayDistance, Math.abs(tab.scrollTop - targetTop));
      if (state.syncButton) state.syncButton.dataset.direction = targetTop < tab.scrollTop ? "up" : "down";
    }
    if (isLineOutOfView(tab, line)) state.sawActiveOutOfView = true;
  };

  const markUserScrolledAway = () => {
    clearProgrammatic();
    if (!state.autoScroll || !state.data?.timed) return;
    if (!state.scrolledAway) {
      state.scrolledAway = true;
      state.sawActiveOutOfView = false;
      state.peakAwayDistance = 0;
    }
    recordAwayPosition();
    updateControlsUI();
  };

  const onUserScrollSettled = () => {
    clearScrollEndTimer();
    const tab = state.tab;
    if (!state.autoScroll || !state.scrolledAway || !tab || !isTabShown(tab) || !isRootRenderable(tab)) return;
    const line = state.lines[state.active];
    if (!line) return;
    recordAwayPosition();
    const targetTop = targetScrollTopForLine(tab, line);
    if (targetTop === null) return;
    if (shouldResumeAutoScroll(tab, line, targetTop, state.sawActiveOutOfView, state.peakAwayDistance)) {
      resetScrollAway();
      updateControlsUI();
      kick();
    }
  };

  const onTabScroll = () => {
    if (state.programmaticScroll) {
      if (state.programmaticTimer !== 0) clearTimeout(state.programmaticTimer);
      state.programmaticTimer = setTimeout(clearProgrammatic, programmaticGuardMs);
      return;
    }
    const tab = state.tab;
    if (!state.autoScroll || !state.data?.timed || !isTabShown(tab)) return;
    if (!state.scrolledAway) {
      const line = state.lines[state.active];
      const targetTop = line ? targetScrollTopForLine(tab, line) : null;
      if (targetTop !== null && Math.abs(tab.scrollTop - targetTop) <= 36) return;
      state.scrolledAway = true;
      state.sawActiveOutOfView = false;
      state.peakAwayDistance = 0;
      updateControlsUI();
    }
    recordAwayPosition();
    clearScrollEndTimer();
    state.scrollEndTimer = setTimeout(onUserScrollSettled, scrollEndFallbackMs);
  };

  const onTabScrollEnd = () => {
    if (state.programmaticScroll) {
      clearProgrammatic();
      return;
    }
    onUserScrollSettled();
  };

  const onTabKeydown = (event: Event) => {
    if ("key" in event && typeof event.key === "string" && LYRICS_SCROLL_KEYS.has(event.key)) markUserScrolledAway();
  };

  const onTabPointerDown = (event: Event) => {
    if (event.target === event.currentTarget) markUserScrolledAway();
  };

  const kick = () => {
    if (!state.frame && state.root?.isConnected && state.data?.timed && isTabShown(state.tab)) {
      state.frame = requestAnimationFrame(tick);
    }
  };

  const detachVideo = () => {
    if (!state.video) return;
    state.video.removeEventListener("play", kick);
    state.video.removeEventListener("seeked", kick);
    state.video = null;
  };

  const bindVideo = (video: HTMLVideoElement | null) => {
    if (video === state.video) return;
    detachVideo();
    state.video = video;
    if (video) {
      video.addEventListener("play", kick);
      video.addEventListener("seeked", kick);
    }
  };

  const cancelFrame = () => {
    if (state.frame) {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
    }
  };

  const detachTab = () => {
    cancelFrame();
    clearProgrammatic();
    clearScrollEndTimer();
    state.resizeObserver?.disconnect();
    state.resizeObserver = null;
    if (!state.tab) return;
    state.tab.classList.remove("ytmd-lyrics-on");
    state.tab.removeEventListener("wheel", markUserScrolledAway);
    state.tab.removeEventListener("touchmove", markUserScrolledAway);
    state.tab.removeEventListener("keydown", onTabKeydown);
    state.tab.removeEventListener("pointerdown", onTabPointerDown);
    state.tab.removeEventListener("scroll", onTabScroll);
    state.tab.removeEventListener("scrollend", onTabScrollEnd);
    state.tab = null;
  };

  const scrollToActive = (isSmooth: boolean) => {
    const tab = state.tab;
    if (!state.autoScroll || !isTabShown(tab) || !isRootRenderable(tab)) return;
    const line = state.lines[state.active];
    if (!line) {
      if (state.snapNext && state.passed < 0) {
        state.programmaticScroll = true;
        if (state.programmaticTimer !== 0) clearTimeout(state.programmaticTimer);
        state.programmaticTimer = setTimeout(clearProgrammatic, programmaticGuardMs);
        tab.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }
    const top = targetScrollTopForLine(tab, line);
    if (top === null) return;
    state.programmaticScroll = true;
    if (state.programmaticTimer !== 0) clearTimeout(state.programmaticTimer);
    state.programmaticTimer = setTimeout(clearProgrammatic, programmaticGuardMs);
    tab.scrollTo({ top, behavior: isSmooth && !reducedMotion() ? "smooth" : "auto" });
  };

  const setAutoScroll = (isEnabled: boolean, shouldNotifyAddon: boolean) => {
    if (!isEnabled && state.programmaticScroll && isTabShown(state.tab) && isRootRenderable(state.tab)) {
      state.tab.scrollTo({ top: state.tab.scrollTop, behavior: "auto" });
      clearProgrammatic();
    }
    state.autoScroll = isEnabled;
    resetScrollAway();
    updateControlsUI();
    if (shouldNotifyAddon) {
      try {
        pageWindow.ytmd?.postAddonMessage?.("lyrics", "setAutoScroll", isEnabled);
      } catch (error: unknown) {
        console.warn("Lyrics could not save auto-scroll preference", error);
      }
    }
    if (isEnabled && state.active >= 0) scrollToActive(true);
  };

  const build = () => {
    const root = document.createElement("div");
    root.className = "ytmd-lyrics";
    root.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest(".ytmd-lyrics-line[data-start]") : null;
      if (!target) return;
      const selection = pageWindow.getSelection?.();
      if (selection && String(selection).length > 0) return;
      const api = playerApi();
      if (!api?.seekTo) return;
      api.seekTo(Number(target.getAttribute("data-start")) / 1000, true);
      resetScrollAway();
      updateControlsUI();
      state.snapNext = false;
    });
    return root;
  };

  const render = () => {
    const data = state.data;
    const root = state.root ?? (state.root = build());
    root.textContent = "";
    state.lines = [];
    state.active = -1;
    state.passed = -1;
    state.word = -1;
    state.snapNext = true;
    state.toggleButton = null;
    state.syncButton = null;
    root.dataset.timed = data?.timed ? "true" : "false";
    if (!data || !Array.isArray(data.lines)) return;

    if (data.timed) {
      const { container, button } = createAutoScrollToggle(state.autoScroll, () => setAutoScroll(!state.autoScroll, true));
      root.appendChild(container);
      state.toggleButton = button;
    }

    const body = document.createElement("div");
    body.className = "ytmd-lyrics-body";
    const built = buildLyricLinesList(data);
    state.lines = built.lines;
    body.appendChild(built.list);

    if (data.source) {
      const source = document.createElement("div");
      source.className = "ytmd-lyrics-source";
      source.textContent = data.source;
      body.appendChild(source);
    }
    root.appendChild(body);

    if (data.timed) {
      const { container, button } = createSyncButton(() => {
        resetScrollAway();
        updateControlsUI();
        scrollToActive(true);
      });
      root.appendChild(container);
      state.syncButton = button;
    }
  };

  const tick = () => {
    state.frame = 0;
    const tab = state.tab;
    if (!tab || !state.data || !state.data.timed || !isTabShown(tab) || !isRootRenderable(tab)) {
      if (tab && !isLyricsTabElement(tab)) detachTab();
      return;
    }

    const video = state.video?.isConnected ? state.video : findVideo();
    bindVideo(video);
    const time = video && !adPlaying() ? songTime(video) * 1000 + leadMs : -1;
    const spot = time < 0 ? { passed: -1, active: -1 } : locateLyricLine(state.lines, time);

    if (spot.active !== state.active || spot.passed !== state.passed) {
      const from = Math.min(state.passed, spot.passed);
      const to = Math.max(state.passed, spot.passed);
      for (let index = Math.max(0, from); index <= to && index < state.lines.length; index++) {
        state.lines[index]?.element.toggleAttribute("data-past", index <= spot.passed && index !== spot.active);
      }
      const activeLine = state.lines[state.active];
      if (state.active >= 0 && activeLine) {
        activeLine.element.removeAttribute("aria-current");
        for (const span of activeLine.spans) span.removeAttribute("data-sung");
      }
      if (spot.active >= 0) state.lines[spot.active]?.element.setAttribute("aria-current", "true");
      const isMoved = spot.active >= 0 && spot.active !== state.active;
      state.active = spot.active;
      state.passed = spot.passed;
      state.word = -1;
      if (isMoved && !state.snapNext && state.autoScroll && !state.scrolledAway) scrollToActive(true);
      else if (state.scrolledAway) recordAwayPosition();
      updateControlsUI();
    }

    if (state.snapNext) {
      if (state.autoScroll && !state.scrolledAway) scrollToActive(false);
      state.snapNext = false;
      updateControlsUI();
    }

    const line = state.lines[state.active];
    if (line?.spans.length === line?.words?.length && line?.words) {
      let sung = -1;
      while (sung + 1 < line.words.length && (line.words[sung + 1]?.start ?? Infinity) <= time) sung++;
      if (sung !== state.word) {
        line.spans.forEach((span, index) => span.toggleAttribute("data-sung", index <= sung));
        state.word = sung;
      }
    }

    if (video !== null && !video.paused) state.frame = requestAnimationFrame(tick);
  };

  const stopTimer = () => {
    if (state.timer !== 0) {
      clearInterval(state.timer);
      state.timer = 0;
    }
  };

  const ensureTimer = (shouldRun: boolean) => {
    if (shouldRun) {
      if (state.timer === 0) state.timer = setInterval(sync, 400);
    } else {
      stopTimer();
    }
  };

  const ensureObservers = (candidateTab: Element | null) => {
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

    const hasSameTabs =
      allTabs.length === state.observedTabs.length &&
      allTabs.every((el, idx) => el === state.observedTabs[idx]) &&
      parents.length === state.observedTabParents.length &&
      parents.every((el, idx) => el === state.observedTabParents[idx]);
    if (!hasSameTabs) {
      state.tabObserver?.disconnect();
      state.tabObserver = null;
      state.observedTabs = allTabs;
      state.observedTabParents = parents;
      if (allTabs.length > 0 || parents.length > 0) {
        const observer = new MutationObserver(() => sync());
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
        const observer = new MutationObserver(() => sync());
        if (layout) observer.observe(layout, { attributes: true, attributeFilter: ["player-page-open"] });
        if (playerPage) observer.observe(playerPage, { attributes: true, attributeFilter: ["player-page-open", "player-page-open_", "hidden"] });
        state.layoutObserver = observer;
      }
    }
  };

  const sync = () => {
    if (isPageHidden()) {
      cancelFrame();
      stopTimer();
      return;
    }

    if (state.tab && !isLyricsTabElement(state.tab)) detachTab();

    const tab = isLyricsTabElement(state.tab) ? state.tab : document.querySelector(LYRICS_TAB_SELECTOR);
    ensureObservers(tab);

    if (tab !== state.tab) {
      detachTab();
      state.tab = tab;
      state.snapNext = true;
      if (tab) {
        tab.addEventListener("wheel", markUserScrolledAway, { passive: true });
        tab.addEventListener("touchmove", markUserScrolledAway, { passive: true });
        tab.addEventListener("keydown", onTabKeydown);
        tab.addEventListener("pointerdown", onTabPointerDown);
        tab.addEventListener("scroll", onTabScroll, { passive: true });
        tab.addEventListener("scrollend", onTabScrollEnd, { passive: true });
        if (typeof ResizeObserver === "function") {
          const ro = new ResizeObserver(() => {
            state.layout = "";
            sync();
          });
          ro.observe(tab);
          state.resizeObserver = ro;
        }
      }
    }

    const data = state.data;
    if (!tab) {
      ensureTimer(Boolean(data && Array.isArray(data.lines)) && state.observedTabs.length === 0);
      return;
    }
    if (!data || !Array.isArray(data.lines)) {
      tab.classList.remove("ytmd-lyrics-on");
      cancelFrame();
      stopTimer();
      return;
    }
    if (!isTabShown(tab)) {
      state.snapNext = true;
      cancelFrame();
      stopTimer();
      return;
    }
    const isShowing = data.videoId === currentVideoId();
    if (!isShowing || !state.root) {
      tab.classList.remove("ytmd-lyrics-on");
      cancelFrame();
      ensureTimer(true);
      return;
    }
    if (state.root.parentNode !== tab) {
      tab.appendChild(state.root);
      state.snapNext = true;
    }
    tab.classList.add("ytmd-lyrics-on");
    ensureTimer(true);
    const height = tab.clientHeight;
    const layout = `${height}x${state.root.clientWidth}x${getComputedStyle(state.root).fontSize}`;
    if (layout !== state.layout) {
      state.layout = layout;
      state.snapNext = true;
      state.root.style.setProperty("--ytmd-lyrics-tail", `${Math.round(height * (1 - LYRICS_ANCHOR))}px`);
    }
    updateControlsUI();
    const video = findVideo();
    if (video !== state.video) state.snapNext = true;
    bindVideo(video);
    if (data.timed && !state.frame && ((video !== null && !video.paused) || state.snapNext)) {
      state.frame = requestAnimationFrame(tick);
    }
  };

  state.apply = (next: unknown) => {
    if (isRecord(next) && next.disable) {
      stopTimer();
      state.tabObserver?.disconnect();
      state.tabObserver = null;
      state.observedTabs = [];
      state.observedTabParents = [];
      state.layoutObserver?.disconnect();
      state.layoutObserver = null;
      state.observedLayout = null;
      state.observedPlayerPage = null;
      cancelFrame();
      if (state.onVisibilityChange) {
        document.removeEventListener("visibilitychange", state.onVisibilityChange);
        window.removeEventListener("ytmd-visibility-change", state.onVisibilityChange);
      }
      if (state.onNavigate) {
        window.removeEventListener("yt-navigate-finish", state.onNavigate);
        window.removeEventListener("popstate", state.onNavigate);
      }
      detachVideo();
      detachTab();
      if (state.root) state.root.remove();
      delete pageWindow.__ytmdLyrics;
      return true;
    }
    if (isLyricsPayload(next)) {
      if (typeof next.autoScroll === "boolean") state.autoScroll = next.autoScroll;
      if (next.videoId !== state.data?.videoId) resetScrollAway();
      state.data = next;
      state.layout = "";
      render();
      sync();
    } else if (isRecord(next) && typeof next.autoScroll === "boolean") {
      setAutoScroll(next.autoScroll, false);
    }
    return {
      videoId: currentVideoId(),
      mounted: Boolean(state.root?.isConnected),
      active: state.active,
      autoScroll: state.autoScroll,
      scrolledAway: state.scrolledAway,
    };
  };

  const onVisibilityChange = () => {
    if (isPageHidden()) {
      cancelFrame();
      stopTimer();
    } else {
      sync();
    }
  };
  const onNavigate = () => sync();
  state.onVisibilityChange = onVisibilityChange;
  state.onNavigate = onNavigate;
  state.root = build();
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("ytmd-visibility-change", onVisibilityChange);
  window.addEventListener("yt-navigate-finish", onNavigate);
  window.addEventListener("popstate", onNavigate);
  pageWindow.__ytmdLyrics = state;
  return state.apply(payload);
}
