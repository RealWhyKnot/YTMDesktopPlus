import type { Brush } from "./paint";

export const HEIGHT = 640;
const BASE_PIXELS = 1_470_000;
const LAYER_PIXELS = 720_000;

type Paint = (ctx: Brush) => void;
export type View = {
  width: number;
  focus: number;
  hasDepth: boolean;
  scale: number;
  clearance: number;
};

export function move(posX: number, posY: number, angle = 0) {
  return `translate(${posX}px, ${posY}px) rotate(${angle}deg)`;
}

export class Art {
  readonly root = document.createElement("div");
  readonly width: number;
  readonly focus: number;
  readonly hasDepth: boolean;
  readonly clearance: number;
  readonly motions: Animation[] = [];
  private readonly track: KeyframeEffect[] = [];
  private duration = 180;
  private readonly resolution: number;
  private readonly fps: number;
  private readonly scales = new WeakMap<HTMLElement, number>();

  constructor(view: View, fps = 30) {
    this.fps = fps;
    this.width = view.width;
    this.focus = view.focus;
    this.hasDepth = view.hasDepth;
    this.clearance = view.clearance;
    this.resolution = view.scale;
    this.root.style.cssText = `position:absolute;inset:0 auto auto 0;width:${view.width}px;height:${HEIGHT}px;transform-origin:0 0`;
  }

  background(density = 1) {
    return this.canvas(0, 0, this.width, HEIGHT, this.root, false, density);
  }

  private canvas(posX: number, posY: number, width: number, height: number, parent: HTMLElement, hasAlpha: boolean, density = 1) {
    const canvas = document.createElement("canvas");
    const resolution = Math.min(
      this.resolution * density * (this.scales.get(parent) ?? 1),
      Math.sqrt((hasAlpha ? LAYER_PIXELS : BASE_PIXELS) / (width * height))
    );
    canvas.width = Math.ceil(width * resolution);
    canvas.height = Math.ceil(height * resolution);
    canvas.style.cssText = `position:absolute;left:${posX}px;top:${posY}px;width:${width}px;height:${height}px`;
    const ctx = canvas.getContext("2d", { alpha: hasAlpha, willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.scale(canvas.width / width, canvas.height / height);
    parent.append(canvas);
    return ctx;
  }

  layer(posX: number, posY: number, width: number, height: number, paint: Paint, parent: HTMLElement = this.root, density = 1) {
    const ctx = this.canvas(posX, posY, width, height, parent, true, density);
    paint(ctx);
    return ctx.canvas;
  }

  group(posX: number, posY: number, width: number, height: number, parent: HTMLElement = this.root) {
    const group = document.createElement("div");
    group.style.cssText = `position:absolute;left:${posX}px;top:${posY}px;width:${width}px;height:${height}px`;
    if (this.hasDepth) group.style.transformStyle = "preserve-3d";
    const scale = this.scales.get(parent);
    if (scale) this.scales.set(group, scale);
    parent.append(group);
    return group;
  }

  subject(top: number, bottom: number) {
    if (this.clearance >= HEIGHT) return this.root;
    const scale = Math.min(1, (this.clearance * 0.92) / (bottom - top));
    const base = HEIGHT - this.clearance * 0.5 - (top + bottom) * scale * 0.5;
    const subject = this.group(0, 0, this.width, HEIGHT);
    subject.style.transformOrigin = "0 0";
    subject.style.transform = `translate(${this.focus * (1 - scale)}px, ${base}px) scale(${scale})`;
    this.scales.set(subject, Math.min(1, Math.max(0.42, scale * 1.15)));
    return subject;
  }

  pose(posX: number, posY: number, depth: number, pitch = 0, yaw = 0, roll = 0) {
    return this.hasDepth
      ? `perspective(900px) translate3d(${posX}px, ${posY}px, ${depth}px) rotateX(${pitch}deg) rotateY(${yaw}deg) rotateZ(${roll}deg)`
      : move(posX, posY, roll);
  }

  private timing(seconds: number) {
    const steps = Math.max(1, Math.round(seconds * this.fps));
    return { duration: (steps * 1000) / this.fps, easing: `steps(${steps})` };
  }

  setDuration(seconds: number) {
    if (this.duration === seconds || !this.track.length) return false;
    this.duration = seconds;
    const timing = this.timing(seconds);
    for (const effect of this.track) effect.updateTiming(timing);
    return true;
  }

  animate(target: HTMLElement, seconds: number | "track", frames: Keyframe[], phase = 0) {
    const isTrack = seconds === "track";
    const effect = new KeyframeEffect(target, frames, {
      ...this.timing(isTrack ? this.duration : seconds),
      iterations: isTrack ? 1 : Infinity,
      fill: "both",
      delay: (-Math.round(phase * this.fps) * 1000) / this.fps,
    });
    if (isTrack) this.track.push(effect);
    this.motions.push(new Animation(effect, document.timeline));
  }

  drift(target: HTMLElement, seconds: number | "track", ...poses: string[]) {
    this.animate(
      target,
      seconds,
      poses.map((transform) => ({ transform, easing: "ease-in-out" }))
    );
  }

  spin(target: HTMLElement, seconds: number, start = 0) {
    this.animate(target, Math.abs(seconds), [{ transform: `rotate(${start}deg)` }, { transform: `rotate(${start + 360 * Math.sign(seconds)}deg)` }]);
  }

  dispose() {
    for (const animation of this.motions) animation.cancel();
    this.root.remove();
    for (const canvas of this.root.querySelectorAll("canvas")) canvas.width = 0;
  }
}
