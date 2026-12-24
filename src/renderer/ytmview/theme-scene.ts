import { ScenePlayer, type Framing, type Playback } from "~shared/themes/scenes/stage";
import type { BackgroundMode, SceneId } from "~shared/themes/scenes/types";

export class ThemeScene {
  private readonly host = document.createElement("div");
  private readonly stage: ScenePlayer;
  private readonly framing = new ResizeObserver(() => this.stage.layout());
  private media: HTMLElement | null = null;
  private queue: HTMLElement | null = null;
  private isActive = false;

  constructor(clock: () => Playback) {
    this.host.className = "ytmd-stage";
    this.host.setAttribute("aria-hidden", "true");
    this.stage = new ScenePlayer(
      this.host,
      clock,
      () => this.frame(),
      (isVisible) => {
        if (isVisible === this.isActive) return;
        this.isActive = isVisible;
        document.documentElement.toggleAttribute("data-ytmd-stage", isVisible);
      }
    );
  }

  private frame(): Framing {
    if (!this.media) return { focus: 0.42, clearance: 1 };
    const view = this.host.getBoundingClientRect();
    const media = this.media.getBoundingClientRect();
    if (!media.width || !media.height) return { focus: 0.3, clearance: 1 };
    const queue = this.queue?.getBoundingClientRect();
    const edge = queue?.width && queue.left >= media.right ? queue.left : media.right;
    const space = (view.bottom - media.bottom) / view.height;
    const clearance = Math.min(1, Math.max(0.08, space - 0.01));
    const margin = Math.min(0.3, clearance * 0.75) * view.height;
    const center = Math.min(edge - margin - 12, media.left + media.width * 0.65);
    return { focus: Math.max(0.15, Math.min(0.8, (center - view.left) / view.width)), clearance };
  }

  hide() {
    this.host.hidden = true;
    this.stage.sync();
  }

  show(layer: HTMLElement, scene: SceneId, mode: BackgroundMode, isHidden: boolean) {
    const hasMoved = this.host.parentElement !== layer;
    if (hasMoved) layer.prepend(this.host);
    const hasVisibilityChanged = this.host.hidden !== isHidden;
    if (hasVisibilityChanged) this.host.hidden = isHidden;
    const needsFrame = layer.matches("ytmusic-player-page") && (!this.media?.isConnected || !this.queue?.isConnected);
    if (hasMoved || needsFrame) {
      const media = needsFrame ? layer.querySelector<HTMLElement>("ytmusic-player#player") : null;
      const queue = media ? layer.querySelector<HTMLElement>("#side-panel") : null;
      if (media !== this.media || queue !== this.queue) {
        this.framing.disconnect();
        this.media = media;
        this.queue = queue;
        if (media) this.framing.observe(media);
        if (queue) this.framing.observe(queue);
        this.stage.layout();
      }
    }
    this.stage.setScene(scene, mode);
    if (!isHidden && (hasMoved || hasVisibilityChanged)) this.stage.layout();
    this.stage.sync();
    return this.isActive;
  }

  dispose() {
    this.framing.disconnect();
    this.stage.dispose();
    this.host.remove();
  }
}
