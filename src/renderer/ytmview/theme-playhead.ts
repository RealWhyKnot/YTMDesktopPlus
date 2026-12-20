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
  let browse: HTMLElement | null = null;
  let player: HTMLElement | null = null;

  function setProgress(element: HTMLElement | null, progress: string) {
    if (element && element.style.getPropertyValue(POSITION) !== progress) element.style.setProperty(POSITION, progress);
  }

  function update(video: HTMLVideoElement | null) {
    if (document.hidden || reducedMotion.matches) return;
    if (!browse?.isConnected) {
      setProgress(browse, "");
      browse = document.querySelector("ytmusic-app-layout > #content");
    }
    if (!player?.isConnected) {
      setProgress(player, "");
      player = document.querySelector("ytmusic-player-page");
    }
    const progress = video && !Number.isNaN(video.duration) ? position(Math.floor(video.currentTime), video.duration) : sliderPosition();
    setProgress(browse, progress);
    setProgress(player, progress);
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
  signal.addEventListener(
    "abort",
    () => {
      setProgress(browse, "");
      setProgress(player, "");
    },
    { once: true }
  );
  refresh();
}
