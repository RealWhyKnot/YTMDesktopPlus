const FRAMES_PER_SECOND = 20;
const MAX_DRIFT_MS = 180;

function numberWithUnit(style: CSSStyleDeclaration, name: string, unit: string): number {
  const value = style.getPropertyValue(name).trim();
  if (!value.endsWith(unit)) return 0;
  const number = Number(value.slice(0, -unit.length));
  return Number.isFinite(number) ? number : 0;
}

function trackAnimation(target: HTMLElement, frames: Keyframe[], seconds: number, speed: number, shouldRepeat: boolean, pseudoElement = "::before"): Animation {
  const fps = Math.max(1, Math.floor(FRAMES_PER_SECOND / Math.max(1, speed)));
  const steps = Math.max(1, Math.ceil(seconds * fps));
  const effect = new KeyframeEffect(target, frames, {
    pseudoElement,
    duration: (steps * 1000) / fps,
    iterations: shouldRepeat ? Infinity : 1,
    easing: `steps(${steps}, end)`,
    fill: "both",
  });
  const animation = new Animation(effect, document.timeline);
  animation.playbackRate = speed;
  return animation;
}

function cycleFrames(path: string, sway: number, tile: number): Keyframe[] {
  return Array.from({ length: 33 }, (_value, index) => {
    const phase = index / 32;
    const angle = phase * Math.PI * 2;
    const wave = Math.sin(angle);
    const drift = sway * (wave + 0.18 * Math.sin(2 * angle));
    const fade = Math.sin(phase * Math.PI);
    switch (path) {
      case "scan":
        return { transform: `translateX(${sway * (2 * phase - 1)}%)`, opacity: Math.min(1, 3 * fade) };
      case "traffic":
        return { transform: `translateY(${sway * (phase * (0.55 + 0.45 * phase) - 0.82)}%)`, opacity: Math.min(1, 4 * fade) };
      case "rays":
        return { transform: `rotate(${sway * wave}deg)`, opacity: 0.72 + 0.22 * Math.sin(3 * angle) };
      case "mist":
        return { transform: `translate(${drift}%, ${5 * Math.sin(2 * angle)}%)`, opacity: 0.65 + 0.3 * Math.cos(angle) };
      case "flash":
        return { transform: `translateX(${drift}%)`, opacity: 0.15 + 0.82 * Math.pow(0.5 + 0.5 * Math.cos(2 * angle), 3) };
      default:
        return { transform: `translate3d(${drift.toFixed(4)}%, ${tile * phase - Math.min(0, tile)}px, 0)` };
    }
  });
}

function reelFrames(duration: number, cycle: number, direction: number): Keyframe[] {
  const turns = (duration || cycle) / cycle;
  return Array.from({ length: 33 }, (_value, index) => {
    const progress = index / 32;
    const phase = duration ? progress + direction * 0.28 * progress * (1 - progress) : progress;
    return { transform: `rotate(${phase * turns}turn)` };
  });
}

export function createThemeMotion(target: HTMLElement, duration: number, speed = 1) {
  const style = getComputedStyle(target);
  const cycle = numberWithUnit(style, "--ytmd-cycle", "s");
  const path = style.getPropertyValue("--ytmd-path").trim();
  const tile = numberWithUnit(style, "--ytmd-tile", "px");
  const sway = numberWithUnit(style, "--ytmd-sway", path === "rays" ? "deg" : "%");
  const pan = numberWithUnit(style, "--ytmd-pan", "%");
  const rise = numberWithUnit(style, "--ytmd-rise", "%");
  const animations: Animation[] = [];
  const hasCycle = cycle >= 1 && cycle <= 600;
  if (hasCycle && path === "reels") {
    animations.push(trackAnimation(target, reelFrames(duration, cycle, -1), duration || cycle, speed, !duration));
    animations.push(trackAnimation(target, reelFrames(duration, cycle, 1), duration || cycle, speed, !duration, "::after"));
  } else {
    if (hasCycle && (sway || tile)) animations.push(trackAnimation(target, cycleFrames(path, sway, tile), cycle, speed, true));
    if (duration > 0 && Number.isFinite(duration) && (pan || rise)) {
      const frames = [-0.5, 0.5].map((offset) => ({ translate: `${offset * pan}% ${offset * rise}%` }));
      animations.push(trackAnimation(target, frames, duration, speed, false));
    }
  }

  return {
    target,
    duration,
    speed,
    sync(seconds: number, isPlaying: boolean, isTick = false) {
      const time = seconds * 1000;
      const shouldAdvance = isPlaying && (duration === 0 || seconds < duration);
      for (const animation of animations) {
        const current = animation.currentTime;
        const isRunning = animation.playState === "running";
        if (isTick && shouldAdvance && isRunning && typeof current === "number" && Math.abs(current - time) < MAX_DRIFT_MS) continue;
        if (!shouldAdvance && animation.playState !== "paused") animation.pause();
        if (current !== time) animation.currentTime = time;
        if (shouldAdvance && !isRunning) animation.play();
      }
    },
    cancel() {
      for (const animation of animations) animation.cancel();
    },
  };
}
