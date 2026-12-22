export type StageClockSample = {
  elapsed: number;
  progress: number;
  isPlaying: boolean;
  duration?: number;
  playbackRate?: number;
};

export type StageClockFrame = { kind: "skip" } | { kind: "draw"; elapsed: number; progress: number };

const CLOCK_JUMP_SECONDS = 0.15;
const CLOCK_STALL_MS = 120;
const MAX_FRAME_STEP_SECONDS = 0.05;
const TARGET_PACED_HZ = 58;
const MAX_FRAME_STRIDE = 6;
const MIN_RAF_DELTA_MS = 1.5;
const MAX_RAF_DELTA_MS = 40;

function sanitizeElapsed(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function sanitizeProgress(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function sanitizeRate(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 1;
}

function resolveDuration(elapsed: number, progress: number, duration: number | undefined): number {
  if (duration !== undefined && Number.isFinite(duration) && duration > 0) return duration;
  return progress > 0 ? elapsed / progress : 0;
}

export class StageClock {
  private rawElapsed: number | null = null;
  private rawProgress: number | null = null;
  private rawChangedAt: number | null = null;
  private renderedElapsed = 0;
  private renderedAt: number | null = null;
  private lastRafAt: number | null = null;
  private frameIntervalMs = 0;
  private frameStride = 1;
  private pacedSkips = 0;

  public reset(): void {
    this.rawElapsed = null;
    this.rawProgress = null;
    this.rawChangedAt = null;
    this.renderedAt = null;
    this.lastRafAt = null;
    this.pacedSkips = 0;
  }

  public get stride(): number {
    return this.frameStride;
  }

  private updateFrameStride(now: number): void {
    if (this.lastRafAt !== null) {
      const delta = now - this.lastRafAt;
      if (delta >= MIN_RAF_DELTA_MS && delta <= MAX_RAF_DELTA_MS) {
        this.frameIntervalMs = this.frameIntervalMs > 0 ? this.frameIntervalMs * 0.8 + delta * 0.2 : delta;
        this.frameStride = Math.min(MAX_FRAME_STRIDE, Math.max(1, Math.floor(1000 / (this.frameIntervalMs * TARGET_PACED_HZ))));
      }
    }
    this.lastRafAt = now;
  }

  public advance(sample: StageClockSample, now: number, hasLastFrame: boolean): StageClockFrame {
    const rawElapsed = sanitizeElapsed(sample.elapsed);
    const rawProgress = sanitizeProgress(sample.progress);
    if (!sample.isPlaying) {
      this.reset();
      return { kind: "draw", elapsed: rawElapsed, progress: rawProgress };
    }
    this.updateFrameStride(now);
    const rate = sanitizeRate(sample.playbackRate);
    const jumpThreshold = CLOCK_JUMP_SECONDS * Math.max(1, rate);
    const isJump =
      this.rawElapsed === null || this.renderedAt === null || rawElapsed < this.rawElapsed || Math.abs(rawElapsed - this.renderedElapsed) > jumpThreshold;
    if (hasLastFrame && !isJump && this.frameStride > 1 && this.pacedSkips + 1 < this.frameStride) {
      this.pacedSkips++;
      return { kind: "skip" };
    }
    this.pacedSkips = 0;
    const duration = resolveDuration(rawElapsed, rawProgress, sample.duration);
    const isRawChanged = this.rawElapsed === null || rawElapsed !== this.rawElapsed || rawProgress !== this.rawProgress;
    if (isRawChanged) this.rawChangedAt = now;
    if (isJump) {
      this.renderedElapsed = rawElapsed;
    } else if (this.rawChangedAt !== null && this.renderedAt !== null && now - this.rawChangedAt <= CLOCK_STALL_MS) {
      const dt = Math.min(MAX_FRAME_STEP_SECONDS, Math.max(0, (now - this.renderedAt) / 1000));
      const driftRate = Math.min(1.15, Math.max(0.85, 1 + (rawElapsed - this.renderedElapsed) * 4));
      const next = this.renderedElapsed + dt * rate * driftRate;
      this.renderedElapsed = duration > 0 ? Math.min(duration, next) : next;
    }
    this.renderedAt = now;
    this.rawElapsed = rawElapsed;
    this.rawProgress = rawProgress;
    const progress = duration > 0 ? Math.min(1, Math.max(0, this.renderedElapsed / duration)) : rawProgress;
    return { kind: "draw", elapsed: this.renderedElapsed, progress };
  }
}
