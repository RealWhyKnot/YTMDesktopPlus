import { createThemeMotion } from "~shared/themes/motion";

type Playhead = { ratio: number; seconds: number; duration: number };
type FlowParams = { flow: number; rise: number };
type LayerKind = "browse" | "player";

export type ThemePlayheadHandle = {
  updateThemeCss(cssText: string): void;
};

const TICK_INTERVAL_MS = 950;
const BROWSE_SELECTOR = "ytmusic-app-layout > #content::before";
const PLAYER_SELECTOR = "ytmusic-player-page:not([is-fullscreen])::before";
const PLAYHEAD_STYLE_ID = "ytmd-playhead";

type PlayheadSheet = {
  browse: CSSStyleDeclaration;
  player: CSSStyleDeclaration;
  dispose(): void;
};

function isStyleRule(rule: CSSRule | undefined): rule is CSSStyleRule {
  return rule !== undefined && "style" in rule;
}

function createPlayheadSheet(): PlayheadSheet | null {
  const initialCss = `${BROWSE_SELECTOR} {}\n${PLAYER_SELECTOR} {}`;
  if (typeof CSSStyleSheet === "function" && Array.isArray(document.adoptedStyleSheets)) {
    try {
      const sheet = new CSSStyleSheet();
      if (typeof sheet.replaceSync === "function") {
        sheet.replaceSync(initialCss);
        const browseRule = sheet.cssRules[0];
        const playerRule = sheet.cssRules[1];
        if (isStyleRule(browseRule) && isStyleRule(playerRule)) {
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          return {
            browse: browseRule.style,
            player: playerRule.style,
            dispose() {
              document.adoptedStyleSheets = document.adoptedStyleSheets.filter((candidate) => candidate !== sheet);
            },
          };
        }
      }
    } catch {
      return createFallbackPlayheadSheet(initialCss);
    }
  }

  return createFallbackPlayheadSheet(initialCss);
}

function createFallbackPlayheadSheet(initialCss: string): PlayheadSheet | null {
  const styleEl = document.createElement("style");
  styleEl.id = PLAYHEAD_STYLE_ID;
  styleEl.textContent = initialCss;
  document.head.appendChild(styleEl);
  const sheet = styleEl.sheet;
  const browseRule = sheet?.cssRules[0];
  const playerRule = sheet?.cssRules[1];
  if (!isStyleRule(browseRule) || !isStyleRule(playerRule)) {
    styleEl.remove();
    return null;
  }
  return {
    browse: browseRule.style,
    player: playerRule.style,
    dispose() {
      styleEl.remove();
    },
  };
}

function parsePercentToken(cssText: string, name: string): number {
  const match = new RegExp(`${name}\\s*:\\s*([+-]?(?:\\d+\\.?\\d*|\\.\\d+))%`).exec(cssText);
  if (!match) return 0;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : 0;
}

function parsePercentValue(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed.endsWith("%")) return 0;
  const value = Number(trimmed.slice(0, -1));
  return Number.isFinite(value) ? value : 0;
}

function readFlowParams(cssText?: string): FlowParams {
  if (typeof cssText === "string") {
    return {
      flow: parsePercentToken(cssText, "--ytmd-flow"),
      rise: parsePercentToken(cssText, "--ytmd-rise"),
    };
  }
  if (typeof window.getComputedStyle !== "function") return { flow: 0, rise: 0 };
  const rootStyle = window.getComputedStyle(document.documentElement);
  return {
    flow: parsePercentValue(rootStyle.getPropertyValue("--ytmd-flow")),
    rise: parsePercentValue(rootStyle.getPropertyValue("--ytmd-rise")),
  };
}

function flowCycleFor(playhead: Playhead, params: FlowParams): number | null {
  if (params.flow === 0) return null;
  const drop = (playhead.ratio - 0.5) * params.rise + playhead.seconds * params.flow;
  return Math.floor((50 + drop) / 100);
}

function position(seconds: number, duration: number, canPlayLive = false): Playhead | null {
  if (canPlayLive && duration === Infinity && Number.isFinite(seconds)) return { ratio: 0, seconds: Math.max(0, seconds), duration: 0 };
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return null;
  const elapsed = Math.max(0, Math.min(seconds, duration));
  const ratio = elapsed / duration;
  return { ratio, seconds: elapsed, duration };
}

function setRuleProperty(style: CSSStyleDeclaration, name: string, value: string) {
  if (value === "") {
    if (style.getPropertyValue(name) !== "") style.removeProperty(name);
    return;
  }
  if (style.getPropertyValue(name) !== value) style.setProperty(name, value);
}

function setRuleSmooth(style: CSSStyleDeclaration | null, isSmooth: boolean) {
  if (!style) return;
  setRuleProperty(style, "transition-property", isSmooth ? "transform" : "");
}

function setRuleProgress(style: CSSStyleDeclaration | null, playhead: Playhead | null, isSmooth = false) {
  if (!style) return;
  setRuleProperty(style, "--ytmd-position", playhead ? String(playhead.ratio) : "");
  setRuleProperty(style, "--ytmd-elapsed", playhead ? String(playhead.seconds) : "");
  setRuleSmooth(style, isSmooth);
}

function hasMotionCycle(css?: string): boolean {
  return typeof KeyframeEffect === "function" && "pseudoElement" in KeyframeEffect.prototype && !!css && /--ytmd-cycle\s*:/.test(css);
}

export function followThemePlayhead(signal: AbortSignal, initialCss?: string): ThemePlayheadHandle {
  if (signal.aborted) return { updateThemeCss: () => undefined };
  let hasCycle = hasMotionCycle(initialCss);
  let motion: ReturnType<typeof createThemeMotion> | undefined;
  let playheadSheet = hasCycle ? null : createPlayheadSheet();

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let browse: HTMLElement | null = null;
  let player: HTMLElement | null = null;
  let visibleLayer: LayerKind | null = null;
  let cachedVideo: HTMLVideoElement | null = null;
  let cachedSlider: Element | null = null;
  let flowParams = hasCycle ? null : readFlowParams(initialCss);
  let lastFlowCycle: number | null = null;
  let lastTickAt: number | null = null;
  const layoutObserver = new MutationObserver(() => refresh());

  function stopMotion() {
    motion?.cancel();
    motion = undefined;
  }

  function ruleFor(layer: LayerKind | null): CSSStyleDeclaration | null {
    if (!playheadSheet) return null;
    if (layer === "player") return playheadSheet.player;
    if (layer === "browse") return playheadSheet.browse;
    return null;
  }

  function currentVideo(): HTMLVideoElement | null {
    if (cachedVideo?.isConnected) return cachedVideo;
    cachedVideo = document.querySelector("ytmusic-player video");
    return cachedVideo;
  }

  function currentSliderPosition(): Playhead | null {
    if (!cachedSlider?.isConnected) cachedSlider = document.querySelector("ytmusic-player-bar #progress-bar");
    const value = cachedSlider?.getAttribute("aria-valuenow")?.trim();
    return value ? position(Number(value), Number(cachedSlider?.getAttribute("aria-valuemax"))) : null;
  }

  function update(video: HTMLVideoElement | null, isTick = false) {
    if (document.hidden || reducedMotion.matches) {
      stopMotion();
      setRuleSmooth(ruleFor(visibleLayer), false);
      lastFlowCycle = null;
      lastTickAt = null;
      return;
    }
    const nextBrowse = browse?.isConnected ? browse : document.querySelector<HTMLElement>("ytmusic-app-layout > #content");
    const nextPlayer = player?.isConnected ? player : document.querySelector<HTMLElement>("ytmusic-player-page");
    if (browse !== nextBrowse || player !== nextPlayer) {
      if (browse !== nextBrowse) setRuleProgress(ruleFor("browse"), null);
      if (player !== nextPlayer) setRuleProgress(ruleFor("player"), null);
      browse = nextBrowse;
      player = nextPlayer;
      layoutObserver.disconnect();
      if (browse?.parentElement) layoutObserver.observe(browse.parentElement, { attributes: true, attributeFilter: ["player-page-open"] });
      if (player) layoutObserver.observe(player, { attributes: true, attributeFilter: ["is-fullscreen"] });
    }

    const playhead = video && !Number.isNaN(video.duration) ? position(video.currentTime, video.duration, hasCycle) : currentSliderPosition();
    const isPlayerOpen = player !== null && browse?.parentElement?.hasAttribute("player-page-open") === true;
    const target = isPlayerOpen ? player : browse;
    if (hasCycle) {
      if (!target || !playhead || (isPlayerOpen && target.hasAttribute("is-fullscreen"))) {
        stopMotion();
        return;
      }
      const speed = video?.playbackRate ?? 1;
      if (motion?.target !== target || motion.speed !== speed || Math.abs(motion.duration - playhead.duration) > 0.1) {
        stopMotion();
        motion = createThemeMotion(target, playhead.duration, speed);
      }
      const isPlaying = !!video && speed > 0 && !video.paused && !video.seeking && !video.ended && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
      motion.sync(playhead.seconds, isPlaying, isTick);
      return;
    }
    const layer: LayerKind | null = isPlayerOpen ? "player" : browse !== null ? "browse" : null;
    const isSameLayer = layer === visibleLayer;
    const isPlayingTick = isTick && isSameLayer && !!playhead && !!video && !video.paused && !video.seeking && !video.ended;

    if (isPlayingTick && lastTickAt !== null && performance.now() - lastTickAt < TICK_INTERVAL_MS) {
      return;
    }

    if (!isSameLayer && visibleLayer !== null) {
      setRuleSmooth(ruleFor(visibleLayer), false);
    }

    const nextCycle = playhead && flowParams ? flowCycleFor(playhead, flowParams) : null;
    const isWrapped = nextCycle !== null && lastFlowCycle !== null && nextCycle !== lastFlowCycle;
    const isSmooth = isPlayingTick && !isWrapped;

    setRuleProgress(ruleFor(layer), playhead, isSmooth);
    visibleLayer = layer;
    lastFlowCycle = nextCycle;
    lastTickAt = isPlayingTick ? performance.now() : null;
  }

  function refresh() {
    update(currentVideo());
  }

  function onProgress(event: Event) {
    if (event.target === cachedVideo && cachedVideo !== null) {
      update(cachedVideo, event.type === "timeupdate");
      return;
    }
    if (event.target instanceof HTMLVideoElement && event.target.closest("ytmusic-player")) {
      cachedVideo = event.target;
      update(event.target, event.type === "timeupdate");
    }
  }

  for (const event of ["timeupdate", "playing", "waiting", "ratechange", "seeking", "seeked", "durationchange", "pause", "ended", "emptied"]) {
    document.addEventListener(event, onProgress, { capture: true, signal });
  }
  document.addEventListener("visibilitychange", refresh, { signal });
  reducedMotion.addEventListener("change", refresh, { signal });
  signal.addEventListener(
    "abort",
    () => {
      layoutObserver.disconnect();
      stopMotion();
      playheadSheet?.dispose();
    },
    { once: true }
  );
  refresh();

  return {
    updateThemeCss(cssText: string) {
      if (signal.aborted) return;
      stopMotion();
      hasCycle = hasMotionCycle(cssText);
      if (hasCycle) {
        playheadSheet?.dispose();
        playheadSheet = null;
      } else {
        playheadSheet ??= createPlayheadSheet();
      }
      flowParams = hasCycle ? null : readFlowParams(cssText);
      lastFlowCycle = null;
      lastTickAt = null;
      refresh();
    },
  };
}
