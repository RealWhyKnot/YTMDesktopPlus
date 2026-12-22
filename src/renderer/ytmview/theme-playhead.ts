type Playhead = { progress: string; elapsed: string };

function position(seconds: number, duration: number): Playhead | null {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return null;
  const elapsed = Math.max(0, Math.min(seconds, duration));
  return { progress: String(elapsed / duration), elapsed: String(elapsed) };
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

export function followThemePlayhead(signal: AbortSignal) {
  if (signal.aborted) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let browse: HTMLElement | null = null;
  let player: HTMLElement | null = null;
  let visibleLayer: HTMLElement | null = null;
  const layoutObserver = new MutationObserver(() => refresh());

  function update(video: HTMLVideoElement | null, isTick = false) {
    if (document.hidden || reducedMotion.matches) return;
    if (!browse?.isConnected) {
      setProgress(browse, null);
      browse = document.querySelector("ytmusic-app-layout > #content");
      layoutObserver.disconnect();
      if (browse?.parentElement) layoutObserver.observe(browse.parentElement, { attributes: true, attributeFilter: ["player-page-open"] });
    }
    if (!player?.isConnected) {
      setProgress(player, null);
      player = document.querySelector("ytmusic-player-page");
    }
    const playhead = video && !Number.isNaN(video.duration) ? position(video.currentTime, video.duration) : sliderPosition();
    const isSmooth = isTick && !!playhead && !!video && !video.paused && !video.seeking && !video.ended;
    const isPlayerOpen = player !== null && browse?.parentElement?.hasAttribute("player-page-open") === true;
    const layer = isPlayerOpen ? player : browse;
    setProgress(layer, playhead, isSmooth && layer === visibleLayer);
    visibleLayer = layer;
  }

  function refresh() {
    update(document.querySelector("ytmusic-player video"));
  }

  function onProgress(event: Event) {
    if (event.target instanceof HTMLVideoElement && event.target.closest("ytmusic-player")) update(event.target, event.type === "timeupdate");
  }

  for (const event of ["timeupdate", "seeking", "seeked", "durationchange", "pause", "ended", "emptied"]) {
    document.addEventListener(event, onProgress, { capture: true, signal });
  }
  document.addEventListener("visibilitychange", refresh, { signal });
  reducedMotion.addEventListener("change", refresh, { signal });
  signal.addEventListener(
    "abort",
    () => {
      layoutObserver.disconnect();
      setProgress(browse, null);
      setProgress(player, null);
    },
    { once: true }
  );
  refresh();
}
