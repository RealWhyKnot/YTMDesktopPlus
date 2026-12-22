import { SCENE_RENDERERS } from "./registry";
import { StageClock, type StageClockSample } from "./stage-clock";
import type { SceneId } from "./types";
import { createRenderer, createStageContext } from "./webgl";

type Camera = { focus: number; horizon: number; zoom: number };

const STILL: StageClockSample = { elapsed: 24, progress: 0.25, isPlaying: false };

export class ThemeStageController {
  private readonly canvas: HTMLCanvasElement;
  private readonly sampleClock: () => StageClockSample;
  private readonly ready: (isReady: boolean) => void;
  private readonly listeners = new AbortController();
  private readonly resize: ResizeObserver;
  private readonly intersection: IntersectionObserver;
  private gl: WebGL2RenderingContext | null = null;
  private renderer: ReturnType<typeof createRenderer> | null = null;
  private sceneId: SceneId | null = null;
  private readonly clock = new StageClock();
  private frame: number | null = null;
  private last: StageClockSample | null = null;
  private size: { width: number; height: number } | null = null;
  private focus = 0.5;
  private camera: Camera | undefined;
  private isVisible = false;
  private isReduced: boolean;
  private isUnavailable = false;
  private isSuspended = false;

  constructor(canvas: HTMLCanvasElement, clock: () => StageClockSample, isReduced = false, ready: (isReady: boolean) => void = () => undefined) {
    this.canvas = canvas;
    this.sampleClock = clock;
    this.ready = ready;
    this.isReduced = isReduced;
    this.resize = new ResizeObserver((entries) => {
      const rect = entries.at(-1)?.contentRect;
      this.syncSize(rect);
    });
    this.resize.observe(canvas);
    this.intersection = new IntersectionObserver((entries) => {
      this.isVisible = entries.at(-1)?.isIntersecting === true;
      this.sync();
    });
    this.intersection.observe(canvas);
    const { signal } = this.listeners;
    document.addEventListener("visibilitychange", () => this.sync(), { signal });
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.isUnavailable = true;
        this.renderer = null;
        this.invalidate();
      },
      { signal }
    );
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        this.isUnavailable = false;
        this.sync();
      },
      { signal }
    );
  }

  private invalidate() {
    this.last = null;
    this.clock.reset();
    this.ready(false);
    this.stopLoop();
  }

  public syncSize(rect?: { width: number; height: number }) {
    const { width, height } = rect ?? this.canvas.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2, 1920 / width, 1080 / height);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const focus = Number(getComputedStyle(this.canvas).getPropertyValue("--ytmd-stage-focus").trim() || 0.5);
    if (this.size?.width === targetWidth && this.size.height === targetHeight && this.focus === focus) return;
    this.focus = Number.isFinite(focus) ? focus : 0.5;
    this.size = { width: targetWidth, height: targetHeight };
    this.last = null;
    this.sync();
  }

  public setCamera(camera?: Camera) {
    if (this.camera?.focus === camera?.focus && this.camera?.horizon === camera?.horizon && this.camera?.zoom === camera?.zoom) return;
    this.camera = camera;
    this.last = null;
    this.sync();
  }

  public setScene(sceneId: SceneId | null) {
    if (this.sceneId === sceneId || this.listeners.signal.aborted) return;
    this.invalidate();
    this.renderer?.dispose();
    this.renderer = null;
    this.sceneId = sceneId;
    if (sceneId) {
      this.isUnavailable = this.gl?.isContextLost() === true;
      this.syncSize();
      this.sync();
    }
  }

  public setReducedMotion(isReduced: boolean) {
    if (this.isReduced === isReduced) return;
    this.isReduced = isReduced;
    this.last = null;
    this.sync();
  }

  public sync(isSuspended = this.isSuspended) {
    this.isSuspended = isSuspended;
    if (!this.sceneId || this.listeners.signal.aborted || !this.isVisible || this.isUnavailable || isSuspended || document.hidden) {
      this.stopLoop();
      return;
    }
    if (this.frame === null && !(this.isReduced && this.last)) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = null;
    if (!this.sceneId || !this.size || document.hidden) return;
    try {
      this.gl ??= createStageContext(this.canvas);
      if (!this.gl) {
        this.isUnavailable = true;
        return;
      }
      this.renderer ??= createRenderer(this.gl, SCENE_RENDERERS[this.sceneId]);
      if (!this.renderer.isReady()) {
        this.sync();
        return;
      }
      const sample = this.isReduced ? STILL : this.sampleClock();
      const step = this.clock.advance(sample, now, this.last !== null);
      if (step.kind === "skip") {
        this.sync();
        return;
      }
      if (step.elapsed !== this.last?.elapsed || step.progress !== this.last.progress) {
        if (this.canvas.width !== this.size.width) this.canvas.width = this.size.width;
        if (this.canvas.height !== this.size.height) this.canvas.height = this.size.height;
        this.renderer.draw(step.elapsed, step.progress, this.camera?.focus ?? this.focus, this.camera?.horizon, this.camera?.zoom);
        if (!this.last) this.ready(true);
        this.last = { elapsed: step.elapsed, progress: step.progress, isPlaying: sample.isPlaying };
      }
      if (sample.isPlaying) this.sync();
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      this.isUnavailable = true;
      this.renderer?.dispose();
      this.renderer = null;
      this.invalidate();
      console.warn("3D background unavailable", this.sceneId, error.message);
    }
  };

  private stopLoop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.clock.reset();
  }

  public dispose() {
    if (this.listeners.signal.aborted) return;
    this.setScene(null);
    this.listeners.abort();
    this.resize.disconnect();
    this.intersection.disconnect();
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.gl = null;
  }
}
