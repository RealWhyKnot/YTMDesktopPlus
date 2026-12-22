import { renderThemeScene } from "./registry";
import type { SceneId } from "./types";

export type StageClockSample = {
  elapsed: number;
  progress: number;
  isPlaying: boolean;
};

export type StageStats = {
  framesRendered: number;
  lastFrameMs: number;
  avgFrameMs: number;
  isLoopRunning: boolean;
  sceneId: SceneId | null;
};

const MAX_BACKING_WIDTH = 1440;
const MAX_BACKING_HEIGHT = 900;
const MAX_DPR = 1.5;
const REDUCED_MOTION_HERO_ELAPSED = 24;
const REDUCED_MOTION_HERO_PROGRESS = 0.25;

export class ThemeStageController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private sceneId: SceneId | null = null;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private isVisible = true;
  private isReducedMotion = false;
  private cssWidth = 0;
  private cssHeight = 0;
  private lastElapsed = Number.NaN;
  private lastProgress = Number.NaN;
  private framesRendered = 0;
  private lastFrameMs = 0;
  private totalFrameMs = 0;
  private isDisposed = false;
  private sampleClock: () => StageClockSample;

  constructor(canvas: HTMLCanvasElement, sampleClock: () => StageClockSample, isReducedMotion = false) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.sampleClock = sampleClock;
    this.isReducedMotion = isReducedMotion;
    this.setupObservers();
    this.syncSize();
  }

  private setupObservers(): void {
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.syncSize()) this.renderNow(true);
      });
      this.resizeObserver.observe(this.canvas);
    }
    if (typeof IntersectionObserver !== "undefined") {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          const isNextVisible = entry ? entry.isIntersecting : true;
          if (isNextVisible === this.isVisible) return;
          this.isVisible = isNextVisible;
          if (!this.isVisible) {
            this.stopLoop();
          } else {
            this.sync();
          }
        },
        { threshold: 0 }
      );
      this.intersectionObserver.observe(this.canvas);
    }
  }

  public syncSize(): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || window.innerWidth || 960));
    const cssH = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || window.innerHeight || 540));
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const scale = Math.min(1, MAX_BACKING_WIDTH / (cssW * dpr), MAX_BACKING_HEIGHT / (cssH * dpr));
    const targetW = Math.max(1, Math.round(cssW * dpr * scale));
    const targetH = Math.max(1, Math.round(cssH * dpr * scale));
    const hasChanged = this.canvas.width !== targetW || this.canvas.height !== targetH || this.cssWidth !== cssW || this.cssHeight !== cssH;
    this.cssWidth = cssW;
    this.cssHeight = cssH;
    if (this.canvas.width !== targetW) this.canvas.width = targetW;
    if (this.canvas.height !== targetH) this.canvas.height = targetH;
    return hasChanged;
  }

  public setScene(sceneId: SceneId | null): void {
    if (this.sceneId === sceneId) return;
    this.sceneId = sceneId;
    this.lastElapsed = Number.NaN;
    this.lastProgress = Number.NaN;
    if (!sceneId) {
      this.stopLoop();
      return;
    }
    this.syncSize();
    this.renderNow(true);
    this.sync();
  }

  public setReducedMotion(isReduced: boolean): void {
    if (this.isReducedMotion === isReduced) return;
    this.isReducedMotion = isReduced;
    if (isReduced) {
      this.stopLoop();
      if (this.sceneId && Number.isNaN(this.lastElapsed)) {
        this.renderAt(REDUCED_MOTION_HERO_ELAPSED, REDUCED_MOTION_HERO_PROGRESS, false);
      }
    } else {
      this.renderNow(true);
      this.sync();
    }
  }

  public sync(): void {
    if (this.isDisposed || !this.sceneId) {
      this.stopLoop();
      return;
    }
    if (document.hidden || !this.isVisible || this.isReducedMotion) {
      this.stopLoop();
      return;
    }
    const sample = this.sampleClock();
    this.renderAt(sample.elapsed, sample.progress, sample.isPlaying);
    if (sample.isPlaying) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  public renderNow(isForce = false): void {
    if (this.isDisposed || !this.sceneId) return;
    if (this.isReducedMotion) {
      if (isForce && Number.isNaN(this.lastElapsed)) {
        this.renderAt(REDUCED_MOTION_HERO_ELAPSED, REDUCED_MOTION_HERO_PROGRESS, false);
      }
      return;
    }
    const sample = this.sampleClock();
    if (!isForce && Math.abs(sample.elapsed - this.lastElapsed) < 1e-4 && Math.abs(sample.progress - this.lastProgress) < 1e-5) {
      return;
    }
    this.renderAt(sample.elapsed, sample.progress, sample.isPlaying);
  }

  private renderAt(elapsed: number, progress: number, isPlaying: boolean): void {
    if (!this.ctx || !this.sceneId) return;
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width <= 1 || height <= 1) return;

    const safeElapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
    const safeProgress = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;

    const start = performance.now();
    renderThemeScene(this.ctx, this.sceneId, {
      width,
      height,
      elapsed: safeElapsed,
      progress: safeProgress,
      isPlaying,
      isReducedMotion: this.isReducedMotion,
    });
    const frameMs = performance.now() - start;
    this.framesRendered += 1;
    this.lastFrameMs = frameMs;
    this.totalFrameMs += frameMs;
    this.lastElapsed = safeElapsed;
    this.lastProgress = safeProgress;
  }

  private startLoop(): void {
    if (this.rafId !== null || this.isDisposed) return;
    const tick = () => {
      this.rafId = null;
      if (this.isDisposed || !this.sceneId || document.hidden || !this.isVisible || this.isReducedMotion) return;
      const sample = this.sampleClock();
      if (Math.abs(sample.elapsed - this.lastElapsed) >= 1e-4 || Math.abs(sample.progress - this.lastProgress) >= 1e-5) {
        this.renderAt(sample.elapsed, sample.progress, sample.isPlaying);
      }
      if (sample.isPlaying) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public stats(): StageStats {
    return {
      framesRendered: this.framesRendered,
      lastFrameMs: this.lastFrameMs,
      avgFrameMs: this.framesRendered > 0 ? this.totalFrameMs / this.framesRendered : 0,
      isLoopRunning: this.rafId !== null,
      sceneId: this.sceneId,
    };
  }

  public dispose(): void {
    this.isDisposed = true;
    this.stopLoop();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
    this.sceneId = null;
  }
}
