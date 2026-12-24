import { Art, HEIGHT, type View } from "./art";
import { scenes } from "./registry";
import type { BackgroundMode, SceneId } from "./types";

export type Playback = { seconds: number; duration: number; rate: number };
export type Framing = { focus: number; clearance: number };

const SLOW_SCENES = new Set<SceneId>(["aurora", "christmas", "daylight", "drift", "ember", "millennium", "pitch", "velvet", "winter"]);
const STILL = { seconds: 24, duration: 180, rate: 0 };

function align(art: Art, sample: Playback) {
  const first = art.motions[0];
  if (!first) return;
  const { seconds, duration, rate } = sample;
  const elapsed = seconds * 1000;
  const time = first.currentTime;
  const isPlaying = rate > 0;
  const hasDurationChanged = art.setDuration(duration);
  if (
    !hasDurationChanged &&
    first.playState === (isPlaying ? "running" : "paused") &&
    (!isPlaying || first.playbackRate === rate) &&
    typeof time === "number" &&
    Math.abs(time - elapsed) <= (isPlaying ? 85 : 0.01)
  )
    return;
  for (const animation of art.motions) {
    if (isPlaying) {
      if (animation.playbackRate !== rate) animation.playbackRate = rate;
      if (animation.playState !== "running") animation.play();
      animation.currentTime = elapsed;
    } else {
      animation.pause();
      animation.currentTime = elapsed;
    }
  }
}

export class ScenePlayer {
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly clock: () => Playback;
  private readonly frame: () => Framing;
  private readonly ready: (isVisible: boolean) => void;
  private readonly listeners = new AbortController();
  private readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly resize = new ResizeObserver(() => this.layout());
  private pending = 0;
  private resized = 0;
  private readonly intersection = new IntersectionObserver((entries) => {
    this.isVisible = entries.at(-1)?.isIntersecting === true;
    this.sync();
    if (this.isVisible) this.layout();
  });
  private isVisible = false;
  private art: Art | null = null;
  private view: View | undefined;
  private id: SceneId | null = null;
  private mode: BackgroundMode = "2d";
  private isUnavailable = false;

  constructor(host: HTMLElement, clock: () => Playback, frame: () => Framing, ready: (isVisible: boolean) => void) {
    this.host = host;
    this.root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    this.clock = clock;
    this.frame = frame;
    this.ready = ready;
    this.resize.observe(host);
    this.intersection.observe(host);
    const { signal } = this.listeners;
    this.root.addEventListener(
      "contextlost",
      () => {
        this.isUnavailable = true;
        this.sync();
        this.ready(false);
      },
      { capture: true, signal }
    );
    this.root.addEventListener(
      "contextrestored",
      () => {
        this.isUnavailable = false;
        this.view = undefined;
        this.layout();
      },
      { capture: true, signal }
    );
    this.reduced.addEventListener("change", () => this.sync(), { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        this.sync();
        if (!document.hidden) this.layout();
      },
      { signal }
    );
  }

  setScene(id: SceneId, mode: BackgroundMode) {
    if (this.id === id && this.mode === mode) return;
    this.id = id;
    this.mode = mode;
    this.isUnavailable = false;
    this.view = undefined;
    this.layout();
  }

  layout() {
    if (this.pending || this.listeners.signal.aborted || this.isUnavailable || !this.isVisible || this.host.hidden || document.hidden) return;
    this.pending = requestAnimationFrame(() => {
      this.pending = 0;
      this.draw();
    });
  }

  private fit(width: number, height: number, view: View) {
    if (!this.art) return;
    const horizontal = Math.max(width, height) / view.width;
    const left = ((width - horizontal * view.width) * view.focus) / view.width;
    this.art.root.style.transform = `translateX(${left}px) scale(${horizontal},${height / HEIGHT})`;
  }

  private draw(isSettled = false) {
    if (!this.id || this.isUnavailable || !this.isVisible || this.host.hidden || document.hidden) return;
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    const { focus, clearance } = this.frame();
    const logical = Math.max(HEIGHT, Math.min(2560, Math.round(((width / height) * HEIGHT) / 32) * 32));
    const scale = Math.min(1.25, Math.max(0.75, Math.ceil(((height * window.devicePixelRatio) / HEIGHT) * 4) / 4));
    const next = {
      width: logical,
      focus: Math.round(focus * logical),
      clearance: Math.round(HEIGHT * clearance),
      scale,
      hasDepth: this.mode === "3d",
    };
    const last = this.view;
    clearTimeout(this.resized);
    const needsPaint =
      last?.width !== logical || last.scale !== scale || Math.abs(last.focus - next.focus) > 4 || Math.abs(last.clearance - next.clearance) > 3;
    if (last && needsPaint && !isSettled) {
      this.fit(width, height, last);
      this.resized = window.setTimeout(() => this.draw(true), 112);
      return;
    }
    if (needsPaint) {
      try {
        const art = new Art(next, SLOW_SCENES.has(this.id) ? 20 : 30);
        scenes[this.id](art);
        this.art?.dispose();
        this.art = art;
        this.view = next;
        this.root.append(art.root);
        this.sync();
        this.ready(true);
      } catch (error) {
        this.isUnavailable = true;
        this.art?.dispose();
        this.art = null;
        this.ready(false);
        console.warn("Theme artwork unavailable", this.id, error);
        return;
      }
    }
    this.fit(width, height, next);
  }

  sync(sample?: Playback) {
    if (!this.art) return;
    if (this.isUnavailable || document.hidden || !this.isVisible || this.host.hidden || this.reduced.matches) {
      const first = this.art.motions[0];
      if (!first) return;
      const time = first.currentTime;
      if (time == null) align(this.art, STILL);
      else if (first.playState !== "paused" || first.pending) {
        for (const motion of this.art.motions) {
          motion.pause();
          motion.currentTime = time;
        }
      }
      return;
    }
    align(this.art, sample ?? this.clock());
  }

  dispose() {
    this.listeners.abort();
    clearTimeout(this.resized);
    cancelAnimationFrame(this.pending);
    this.resize.disconnect();
    this.intersection.disconnect();
    this.art?.dispose();
    this.art = null;
    this.ready(false);
  }
}
