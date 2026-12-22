import { ThemeStageController } from "~shared/themes/scenes/stage-controller";
import type { StageClockSample } from "~shared/themes/scenes/stage-clock";
import { isSceneId, type SceneId } from "~shared/themes/scenes/types";

type Playhead = { progress: string; elapsed: string; seconds: number; ratio: number };

export type ThemePlayheadHandle = {
  setStage(stageId: SceneId | null): void;
};

function position(seconds: number, duration: number): Playhead | null {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return null;
  const elapsed = Math.max(0, Math.min(seconds, duration));
  const ratio = elapsed / duration;
  return { progress: String(ratio), elapsed: String(elapsed), seconds: elapsed, ratio };
}

function sliderPosition(): Playhead | null {
  const slider = document.querySelector("ytmusic-player-bar #progress-bar");
  const value = slider?.getAttribute("aria-valuenow")?.trim();
  return value ? position(Number(value), Number(slider?.getAttribute("aria-valuemax"))) : null;
}

function currentPosition(video: HTMLVideoElement | null) {
  return video && !Number.isNaN(video.duration) ? position(video.currentTime, video.duration) : sliderPosition();
}

function setProgress(element: HTMLElement | null, playhead: Playhead | null, isSmooth = false) {
  if (!element) return;
  const style = element.style;
  function set(name: string, value: string) {
    if (style.getPropertyValue(name) !== value) style.setProperty(name, value);
  }
  set("--ytmd-position", playhead?.progress ?? "");
  set("--ytmd-elapsed", playhead?.elapsed ?? "");
  set("--ytmd-smooth", isSmooth ? "1" : "");
}

export function readStageToken(tokens = getComputedStyle(document.documentElement)): SceneId | null {
  const raw = tokens.getPropertyValue("--ytmd-stage").trim();
  return isSceneId(raw) ? raw : null;
}

export function followThemePlayhead(signal: AbortSignal, initialStage?: SceneId | null): ThemePlayheadHandle {
  let activeStage: SceneId | null = initialStage === undefined ? readStageToken() : initialStage;

  if (signal.aborted) {
    return { setStage: () => undefined };
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let browse: HTMLElement | null = null;
  let player: HTMLElement | null = null;
  let visibleLayer: HTMLElement | null = null;
  let stageHost: HTMLDivElement | null = null;
  let stageController: ThemeStageController | null = null;
  let stageParent: HTMLElement | null = null;
  let album: HTMLElement | null = null;
  let cachedVideo: HTMLVideoElement | null = null;
  let isStageActive = false;
  const framing = new ResizeObserver(frameDrive);

  const layoutObserver = new MutationObserver(() => refresh());
  const fullscreenObserver = new MutationObserver(() => refresh());

  function currentVideo(): HTMLVideoElement | null {
    if (cachedVideo?.isConnected) return cachedVideo;
    cachedVideo = document.querySelector("ytmusic-player video");
    return cachedVideo;
  }

  function isFullscreenPlayer(): boolean {
    return player?.hasAttribute("is-fullscreen") === true || document.fullscreenElement != null;
  }

  function sampleClock(): StageClockSample {
    const video = currentVideo();
    const isPlaying = !isFullscreenPlayer() && !!video && !video.paused && !video.seeking && !video.ended && video.readyState >= 2;
    if (video && Number.isFinite(video.duration) && video.duration > 0) {
      const duration = video.duration;
      const elapsed = Math.max(0, Math.min(video.currentTime, duration));
      return {
        elapsed,
        progress: elapsed / duration,
        isPlaying,
        duration,
        playbackRate: video.playbackRate,
      };
    }
    const fallback = sliderPosition();
    return {
      elapsed: fallback?.seconds ?? 0,
      progress: fallback?.ratio ?? 0,
      isPlaying,
    };
  }

  function frameDrive() {
    if (!album || !stageHost || !stageController) return;
    const view = stageHost.getBoundingClientRect();
    const media = album.getBoundingClientRect();
    if (view.width < 1 || view.height < 1 || media.width < 1 || media.height < 1) {
      stageController.setCamera();
      return;
    }
    const space = (view.bottom - media.bottom) / view.height;
    const zoom = Math.min(1, Math.max(0.22, (space - 0.012) / 0.39));
    const queue = player?.querySelector("#side-panel")?.getBoundingClientRect();
    const edge = queue && queue.width > 0 && queue.left >= media.right ? queue.left : media.right;
    const center = Math.min((media.right + edge) / 2, edge - 14 - 0.41 * view.height * zoom) - view.left;
    stageController.setCamera({ focus: center / view.width, horizon: Math.min(0.51, 0.412 * zoom + 0.009), zoom });
  }

  function teardownStage(): void {
    framing.disconnect();
    album = null;
    isStageActive = false;
    stageController?.dispose();
    stageController = null;
    stageHost?.remove();
    stageHost = null;
    stageParent = null;
    document.documentElement.removeAttribute("data-ytmd-stage");
  }

  function syncFallbackProgress(): void {
    if (signal.aborted || document.hidden || reducedMotion.matches) return;
    const layer = resolveLayer();
    const video = currentVideo();
    const playhead = currentPosition(video);
    setProgress(layer, playhead, false);
    if (video && Number.isFinite(video.duration) && (video.paused || video.ended)) setProgress(layer === browse ? player : browse, playhead);
    visibleLayer = layer;
  }

  function ensureStageMounted(targetLayer: HTMLElement | null): void {
    if (!activeStage || !targetLayer) {
      teardownStage();
      return;
    }
    if (!stageHost) {
      const host = document.createElement("div");
      host.className = "ytmd-stage-host";
      host.setAttribute("aria-hidden", "true");
      const canvas = document.createElement("canvas");
      canvas.className = "ytmd-stage-canvas";
      host.appendChild(canvas);
      stageHost = host;
      stageController = new ThemeStageController(canvas, sampleClock, reducedMotion.matches, (isReady) => {
        if (isStageActive === isReady) return;
        isStageActive = isReady;
        if (isReady) {
          document.documentElement.setAttribute("data-ytmd-stage", "active");
          setProgress(browse, null);
          setProgress(player, null);
        } else {
          document.documentElement.removeAttribute("data-ytmd-stage");
          syncFallbackProgress();
        }
      });
    }
    if (stageParent !== targetLayer || !stageHost.isConnected) {
      targetLayer.prepend(stageHost);
      stageParent = targetLayer;
      stageController?.syncSize();
    }
    const media = activeStage === "neon-drive" && targetLayer === player ? player.querySelector<HTMLElement>("ytmusic-player#player") : null;
    if (media !== album) {
      framing.disconnect();
      album = media;
      if (media) {
        framing.observe(media);
        framing.observe(stageHost);
        frameDrive();
      } else {
        stageController?.setCamera();
      }
    }
    stageController?.setScene(activeStage);
  }

  function resolveLayer(): HTMLElement | null {
    if (!browse?.isConnected) {
      setProgress(browse, null);
      browse = document.querySelector("ytmusic-app-layout > #content");
      layoutObserver.disconnect();
      if (browse?.parentElement) {
        layoutObserver.observe(browse.parentElement, { attributes: true, attributeFilter: ["player-page-open"] });
      }
    }
    if (!player?.isConnected) {
      setProgress(player, null);
      player = document.querySelector("ytmusic-player-page");
      fullscreenObserver.disconnect();
      if (player) {
        fullscreenObserver.observe(player, { attributes: true, attributeFilter: ["is-fullscreen"] });
      }
    }
    const isPlayerOpen = player !== null && browse?.parentElement?.hasAttribute("player-page-open") === true;
    return isPlayerOpen ? player : browse;
  }

  function update(video: HTMLVideoElement | null, isTick = false) {
    const layer = resolveLayer();
    ensureStageMounted(layer);
    if (stageHost && stageController) {
      stageHost.hidden = isFullscreenPlayer();
      stageController.sync(stageHost.hidden);
    }
    if (isStageActive || document.hidden || reducedMotion.matches) return;
    const playhead = currentPosition(video);
    const isSmooth = isTick && !!playhead && !!video && !video.paused && !video.seeking && !video.ended;
    setProgress(layer, playhead, isSmooth && layer === visibleLayer);
    if (video && Number.isFinite(video.duration) && (video.paused || video.ended)) setProgress(layer === browse ? player : browse, playhead);
    visibleLayer = layer;
  }

  function refresh() {
    update(currentVideo());
  }

  function onProgress(event: Event) {
    if (event.target instanceof HTMLVideoElement && event.target.closest("ytmusic-player")) {
      cachedVideo = event.target;
      update(event.target, event.type === "timeupdate");
    }
  }

  function onReducedMotionChange() {
    stageController?.setReducedMotion(reducedMotion.matches);
    refresh();
  }

  for (const event of ["play", "playing", "timeupdate", "seeking", "seeked", "durationchange", "pause", "ended", "waiting", "stalled", "emptied"]) {
    document.addEventListener(event, onProgress, { capture: true, signal });
  }
  document.addEventListener("visibilitychange", refresh, { signal });
  document.addEventListener("fullscreenchange", refresh, { signal });
  reducedMotion.addEventListener("change", onReducedMotionChange, { signal });
  signal.addEventListener(
    "abort",
    () => {
      layoutObserver.disconnect();
      fullscreenObserver.disconnect();
      cachedVideo = null;
      teardownStage();
      setProgress(browse, null);
      setProgress(player, null);
    },
    { once: true }
  );
  refresh();

  return {
    setStage(stageId) {
      if (signal.aborted) return;
      activeStage = stageId;
      refresh();
    },
  };
}
