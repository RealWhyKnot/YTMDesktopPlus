import { ThemeStageController, type StageClockSample } from "~shared/themes/scenes/stage-controller";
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

function readStageToken(): SceneId | null {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--ytmd-stage").trim();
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

  const layoutObserver = new MutationObserver(() => refresh());
  const fullscreenObserver = new MutationObserver(() => syncStage());

  function currentVideo(): HTMLVideoElement | null {
    return document.querySelector("ytmusic-player video");
  }

  function isFullscreenPlayer(): boolean {
    return player?.hasAttribute("is-fullscreen") === true;
  }

  function sampleClock(): StageClockSample {
    const video = currentVideo();
    const playhead = video && !Number.isNaN(video.duration) ? position(video.currentTime, video.duration) : sliderPosition();
    const isPlaying = !isFullscreenPlayer() && !!video && !video.paused && !video.seeking && !video.ended && video.readyState >= 2;
    return {
      elapsed: playhead?.seconds ?? 0,
      progress: playhead?.ratio ?? 0,
      isPlaying,
    };
  }

  function teardownStage(): void {
    stageController?.dispose();
    stageController = null;
    stageHost?.remove();
    stageHost = null;
    stageParent = null;
    document.documentElement.removeAttribute("data-ytmd-stage");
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
      stageController = new ThemeStageController(canvas, sampleClock, reducedMotion.matches);
    }
    if (stageParent !== targetLayer || !stageHost.isConnected) {
      targetLayer.prepend(stageHost);
      stageParent = targetLayer;
      stageController?.syncSize();
    }
    document.documentElement.setAttribute("data-ytmd-stage", "active");
    stageController?.setScene(activeStage);
  }

  function resolveLayers(): { layer: HTMLElement | null; isPlayerOpen: boolean } {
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
    return { layer: isPlayerOpen ? player : browse, isPlayerOpen };
  }

  function syncStage(): void {
    const { layer } = resolveLayers();
    ensureStageMounted(layer);
    const isFullscreen = isFullscreenPlayer();
    if (stageHost) stageHost.hidden = isFullscreen;
    if (!stageController) return;
    if (isFullscreen || document.hidden) {
      stageController.stopLoop();
      return;
    }
    stageController.sync();
  }

  function update(video: HTMLVideoElement | null, isTick = false) {
    const { layer } = resolveLayers();
    ensureStageMounted(layer);
    if (document.hidden || reducedMotion.matches) {
      stageController?.stopLoop();
      return;
    }
    const playhead = video && !Number.isNaN(video.duration) ? position(video.currentTime, video.duration) : sliderPosition();
    const isSmooth = isTick && !!playhead && !!video && !video.paused && !video.seeking && !video.ended;
    setProgress(layer, playhead, isSmooth && layer === visibleLayer);
    visibleLayer = layer;
    if (stageController) {
      const isFullscreen = isFullscreenPlayer();
      if (stageHost) stageHost.hidden = isFullscreen;
      if (isFullscreen) {
        stageController.stopLoop();
      } else {
        stageController.sync();
      }
    }
  }

  function refresh() {
    update(currentVideo());
  }

  function onProgress(event: Event) {
    if (event.target instanceof HTMLVideoElement && event.target.closest("ytmusic-player")) {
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
  reducedMotion.addEventListener("change", onReducedMotionChange, { signal });
  signal.addEventListener(
    "abort",
    () => {
      layoutObserver.disconnect();
      fullscreenObserver.disconnect();
      teardownStage();
      setProgress(browse, null);
      setProgress(player, null);
    },
    { once: true }
  );
  refresh();

  return {
    setStage(stageId: SceneId | null) {
      activeStage = stageId;
      syncStage();
    },
  };
}
