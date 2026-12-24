import type { BackgroundMode, SceneId } from "~shared/themes/scenes/types";
import type { Playback } from "~shared/themes/scenes/stage";
import { ThemeScene } from "./theme-scene";

type Playhead = { progress: string; elapsed: string; ratio: number; seconds: number; duration: number };
type FlowParams = { flow: number; rise: number };
type LayerKind = "browse" | "player";

export type ThemePlayheadHandle = {
  setVisible(isVisible: boolean): void;
  updateThemeCss(cssText: string, scene?: SceneId, mode?: BackgroundMode): void;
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

function position(seconds: number, duration: number): Playhead | null {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return null;
  const elapsed = Math.max(0, Math.min(seconds, duration));
  const ratio = elapsed / duration;
  return { progress: String(ratio), elapsed: String(elapsed), ratio, seconds: elapsed, duration };
}

function sliderPosition(): Playhead | null {
  const slider = document.querySelector("ytmusic-player-bar #progress-bar");
  const value = slider?.getAttribute("aria-valuenow")?.trim();
  return value ? position(Number(value), Number(slider?.getAttribute("aria-valuemax"))) : null;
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
  setRuleProperty(style, "--ytmd-position", playhead?.progress ?? "");
  setRuleProperty(style, "--ytmd-elapsed", playhead?.elapsed ?? "");
  setRuleSmooth(style, isSmooth);
}

export function followThemePlayhead(signal: AbortSignal, initialCss?: string, scene?: SceneId, mode: BackgroundMode = "2d"): ThemePlayheadHandle {
  const createdSheet = signal.aborted ? null : createPlayheadSheet();
  if (!createdSheet) return { updateThemeCss: () => undefined, setVisible: () => undefined };
  const playheadSheet: PlayheadSheet = createdSheet;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let artwork: ThemeScene | undefined;
  let isWaiting = false;
  let isVisible = true;
  const fullscreenObserver = new MutationObserver(() => refresh());
  let browse: HTMLElement | null = null;
  let player: HTMLElement | null = null;
  let visibleLayer: LayerKind | null = null;
  let cachedVideo: HTMLVideoElement | null = null;
  let flowParams = readFlowParams(initialCss);
  let lastFlowCycle: number | null = null;
  let lastTickAt: number | null = null;
  const layoutObserver = new MutationObserver(() => refresh());

  function ruleFor(layer: LayerKind | null): CSSStyleDeclaration | null {
    if (layer === "player") return playheadSheet.player;
    if (layer === "browse") return playheadSheet.browse;
    return null;
  }

  function currentVideo(): HTMLVideoElement | null {
    if (cachedVideo?.isConnected) return cachedVideo;
    cachedVideo = document.querySelector("ytmusic-player video");
    return cachedVideo;
  }

  function sampleClock(): Playback {
    const video = currentVideo();
    if (video && Number.isFinite(video.duration) && video.duration > 0 && Number.isFinite(video.currentTime)) {
      return {
        seconds: Math.max(0, Math.min(video.currentTime, video.duration)),
        duration: video.duration,
        rate: isWaiting || video.paused || video.seeking || video.ended || video.readyState < 3 ? 0 : video.playbackRate,
      };
    }
    const slider = sliderPosition();
    return { seconds: slider?.seconds ?? 0, duration: slider?.duration ?? 180, rate: 0 };
  }

  function update(video: HTMLVideoElement | null, isTick = false) {
    if (!isVisible || (!scene && (document.hidden || reducedMotion.matches))) {
      setRuleSmooth(ruleFor(visibleLayer), false);
      lastFlowCycle = null;
      lastTickAt = null;
      return;
    }
    if (!browse?.isConnected) {
      setRuleProgress(playheadSheet.browse, null);
      browse = document.querySelector("ytmusic-app-layout > #content");
      layoutObserver.disconnect();
      if (browse?.parentElement) layoutObserver.observe(browse.parentElement, { attributes: true, attributeFilter: ["player-page-open"] });
    }
    if (!player?.isConnected) {
      setRuleProgress(playheadSheet.player, null);
      player = document.querySelector("ytmusic-player-page");
      fullscreenObserver.disconnect();
      if (player) fullscreenObserver.observe(player, { attributes: true, attributeFilter: ["is-fullscreen"] });
    }

    const isPlayerOpen = player !== null && browse?.parentElement?.hasAttribute("player-page-open") === true;
    const layer: LayerKind | null = isPlayerOpen ? "player" : browse !== null ? "browse" : null;
    const target = isPlayerOpen ? player : browse;
    if (scene && target) {
      artwork ??= new ThemeScene(sampleClock);
      const isHidden = document.fullscreenElement != null || player?.hasAttribute("is-fullscreen") === true;
      if (artwork.show(target, scene, mode, isHidden) || isHidden || reducedMotion.matches || document.hidden) return;
    }
    const playhead = video && !Number.isNaN(video.duration) ? position(video.currentTime, video.duration) : sliderPosition();
    const isSameLayer = layer === visibleLayer;
    const isPlayingTick = isTick && isSameLayer && !!playhead && !!video && !video.paused && !video.seeking && !video.ended;

    if (isPlayingTick && lastTickAt !== null && performance.now() - lastTickAt < TICK_INTERVAL_MS) {
      return;
    }

    if (!isSameLayer && visibleLayer !== null) {
      setRuleSmooth(ruleFor(visibleLayer), false);
    }

    const nextCycle = playhead ? flowCycleFor(playhead, flowParams) : null;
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
    if (event.target instanceof HTMLVideoElement && event.target.closest("ytmusic-player")) {
      if (event.type === "waiting") isWaiting = true;
      else if (event.type === "playing" || event.type === "seeked" || event.type === "emptied" || event.target !== cachedVideo) isWaiting = false;
      cachedVideo = event.target;
      update(event.target, event.type === "timeupdate");
    }
  }

  for (const event of ["timeupdate", "seeking", "seeked", "durationchange", "pause", "ended", "emptied", "playing", "waiting", "ratechange"]) {
    document.addEventListener(event, onProgress, { capture: true, signal });
  }
  document.addEventListener("visibilitychange", refresh, { signal });
  document.addEventListener("fullscreenchange", refresh, { signal });
  reducedMotion.addEventListener("change", refresh, { signal });
  signal.addEventListener(
    "abort",
    () => {
      layoutObserver.disconnect();
      fullscreenObserver.disconnect();
      artwork?.dispose();
      playheadSheet.dispose();
    },
    { once: true }
  );
  refresh();

  return {
    setVisible(isShown: boolean) {
      if (signal.aborted || isShown === isVisible) return;
      isVisible = isShown;
      if (!isVisible) artwork?.hide();
      refresh();
    },
    updateThemeCss(cssText: string, next?: SceneId, nextMode: BackgroundMode = mode) {
      if (signal.aborted) return;
      scene = next;
      mode = nextMode;
      if (!scene) {
        artwork?.dispose();
        artwork = undefined;
      }
      flowParams = readFlowParams(cssText);
      lastFlowCycle = null;
      lastTickAt = null;
      refresh();
    },
  };
}
