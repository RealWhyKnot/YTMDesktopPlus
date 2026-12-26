const FRAMES_PER_SECOND = 20;
const MAX_DRIFT_MS = 180;

function numberWithUnit(style: CSSStyleDeclaration, name: string, unit: string): number {
  const value = style.getPropertyValue(name).trim();
  if (!value.endsWith(unit)) return 0;
  const number = Number(value.slice(0, -unit.length));
  return Number.isFinite(number) ? number : 0;
}

function trackAnimation(target: HTMLElement, frames: Keyframe[], seconds: number, speed: number, shouldRepeat: boolean): Animation {
  const fps = Math.max(1, Math.floor(FRAMES_PER_SECOND / Math.max(1, speed)));
  const steps = Math.max(1, Math.ceil(seconds * fps));
  const effect = new KeyframeEffect(target, frames, {
    pseudoElement: "::before",
    duration: (steps * 1000) / fps,
    iterations: shouldRepeat ? Infinity : 1,
    easing: `steps(${steps}, end)`,
    fill: "both",
  });
  const animation = new Animation(effect, document.timeline);
  animation.playbackRate = speed;
  return animation;
}

export function createThemeMotion(target: HTMLElement, duration: number, speed = 1) {
  const style = getComputedStyle(target);
  const cycle = numberWithUnit(style, "--ytmd-cycle", "s");
  const tile = numberWithUnit(style, "--ytmd-tile", "px");
  const sway = numberWithUnit(style, "--ytmd-sway", "%");
  const pan = numberWithUnit(style, "--ytmd-pan", "%");
  const rise = numberWithUnit(style, "--ytmd-rise", "%");
  const animations: Animation[] = [];
  if (cycle >= 1 && cycle <= 600 && (sway || tile)) {
    const frames = Array.from({ length: 33 }, (_value, index) => {
      const fraction = index / 32;
      const angle = fraction * Math.PI * 2;
      const offsetX = sway * (Math.sin(angle) + 0.18 * Math.sin(2 * angle));
      const offsetY = tile * fraction - Math.min(0, tile);
      return { transform: `translate3d(${offsetX.toFixed(4)}%, ${offsetY}px, 0)` };
    });
    animations.push(trackAnimation(target, frames, cycle, speed, true));
  }
  if (duration > 0 && Number.isFinite(duration) && (pan || rise)) {
    const frames = [-0.5, 0.5].map((offset) => ({ translate: `${offset * pan}% ${offset * rise}%` }));
    animations.push(trackAnimation(target, frames, duration, speed, false));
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
