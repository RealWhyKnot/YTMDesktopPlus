import type { AiSource, Track } from "./rules";

export const SKIP_LIMIT = 5;
export const RESOLVE_WINDOW_MS = 6000;
export const PLAY_ANYWAY_LIMIT = 200;

type SkipperDeps = {
  currentId: () => string | null;
  isAdPlaying: () => boolean;
  hasNext: () => boolean;
  next: () => boolean;
  onSkipped: (track: Track, source: AiSource) => void;
  onHalted: (count: number) => void;
  log: { info(...params: unknown[]): void };
};

export type SkipOutcome = "skipped" | "allowed" | "stale" | "already" | "ad" | "halted" | "no-next" | "failed";

export type Skipper = ReturnType<typeof createSkipper>;

export function createSkipper(deps: SkipperDeps) {
  const playAnyway = new Set<string>();
  let skippedFor: string | null = null;
  let consecutive = 0;
  let isHalted = false;
  let waitingForAd: { track: Track; source: AiSource } | null = null;

  const consider = (track: Track, source: AiSource): SkipOutcome => {
    if (playAnyway.has(track.videoId)) return "allowed";
    if (deps.currentId() !== track.videoId) return "stale";
    if (skippedFor === track.videoId) return "already";
    if (deps.isAdPlaying()) {
      waitingForAd = { track, source };
      return "ad";
    }
    if (isHalted) return "halted";
    if (consecutive >= SKIP_LIMIT) {
      isHalted = true;
      deps.log.info(`AI skip paused after ${consecutive} skips in a row`);
      deps.onHalted(consecutive);
      return "halted";
    }
    if (!deps.hasNext()) {
      deps.log.info(`AI skip held for ${track.videoId}: nothing to skip to`);
      return "no-next";
    }
    skippedFor = track.videoId;
    if (!deps.next()) {
      skippedFor = null;
      return "failed";
    }
    consecutive++;
    deps.log.info(`AI skip ${track.videoId} source=${source} run=${consecutive}`);
    deps.onSkipped(track, source);
    return "skipped";
  };

  return {
    consider,
    cleared() {
      consecutive = 0;
      isHalted = false;
      skippedFor = null;
    },
    adEnded() {
      const waiting = waitingForAd;
      waitingForAd = null;
      return waiting ? consider(waiting.track, waiting.source) : null;
    },
    allowOnce(videoId: string) {
      playAnyway.delete(videoId);
      playAnyway.add(videoId);
      for (const oldest of playAnyway) {
        if (playAnyway.size <= PLAY_ANYWAY_LIMIT) break;
        playAnyway.delete(oldest);
      }
      if (skippedFor === videoId) skippedFor = null;
    },
    isAllowedOnce(videoId: string) {
      return playAnyway.has(videoId);
    },
    reset() {
      consecutive = 0;
      isHalted = false;
      skippedFor = null;
      waitingForAd = null;
    },
  };
}
