const POSITION = "--ytmd-position";

function position(seconds: number, duration: number): string {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return "";
  return String(Math.max(0, Math.min(1, seconds / duration)));
}

function sliderPosition(): string {
  const slider = document.querySelector("ytmusic-player-bar #progress-bar");
  const value = slider?.getAttribute("aria-valuenow")?.trim();
  return value ? position(Number(value), Number(slider?.getAttribute("aria-valuemax"))) : "";
}

export function followThemePlayhead(signal: AbortSignal) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let guide: HTMLElement | null = null;

  function update(video: HTMLVideoElement | null) {
    if (document.hidden || reducedMotion.matches) return;
    if (!guide?.isConnected) guide = document.getElementById("guide-renderer");
    if (!guide) return;
    const progress = video && !Number.isNaN(video.duration) ? position(Math.floor(video.currentTime), video.duration) : sliderPosition();
    if (guide.style.getPropertyValue(POSITION) !== progress) guide.style.setProperty(POSITION, progress);
  }

  function refresh() {
    update(document.querySelector("ytmusic-player video"));
  }

  function onProgress(event: Event) {
    if (event.target instanceof HTMLVideoElement && event.target.closest("ytmusic-player")) update(event.target);
  }

  for (const event of ["timeupdate", "seeking", "seeked", "durationchange"]) {
    document.addEventListener(event, onProgress, { capture: true, signal });
  }
  document.addEventListener("visibilitychange", refresh, { signal });
  reducedMotion.addEventListener("change", refresh, { signal });
  signal.addEventListener("abort", () => guide?.style.removeProperty(POSITION), { once: true });
  refresh();
}
