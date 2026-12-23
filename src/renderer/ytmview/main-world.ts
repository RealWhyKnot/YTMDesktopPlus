import { contextBridge, ipcRenderer } from "electron";
import { AD_PRUNE_CONTRACT } from "~shared/ad-contract";
import { PINNED_EXPERIMENT_FLAGS } from "~shared/ytm-contract";
import { installAdPrune } from "./ad-prune";
import { installExperimentFlagPins } from "./experiment-flags";
import { installIntentionalPause } from "./intentional-pause";
import { installQueueProjection } from "~shared/queue-projection";

export function installMainWorldHooks() {
  const isAdBlockEnabled: boolean = ipcRenderer.sendSync("ytmView:adBlockEnabled") === true;
  contextBridge.executeInMainWorld({ func: installAdPrune, args: [isAdBlockEnabled, AD_PRUNE_CONTRACT] });
  contextBridge.executeInMainWorld({ func: installQueueProjection });
  contextBridge.executeInMainWorld({ func: installExperimentFlagPins, args: [PINNED_EXPERIMENT_FLAGS] });
  contextBridge.executeInMainWorld({ func: installIntentionalPause });

  contextBridge.executeInMainWorld({
    func: () => {
      type YTMStore = Record<string, unknown>;
      const hookWindow = window as typeof window & { __YTMD_HOOK__?: Readonly<{ ytmStore: YTMStore }> };
      const fakeBaseClass = function (this: { store?: YTMStore }) {
        try {
          if (!hookWindow.__YTMD_HOOK__) {
            if (this.store && !!this.store.getState && !!this.store.dispatch && !!this.store.subscribe) {
              const ytmdHook = {
                ytmStore: this.store,
              };
              Object.freeze(ytmdHook);
              hookWindow.__YTMD_HOOK__ = ytmdHook;
            }
          }
        } catch (error) {
          console.debug("main-world: store probe skipped", error);
        }
      };
      Object.defineProperty(window, "PolymerFakeBaseClassWithoutHtml", {
        set: () => undefined,
        get: () => fakeBaseClass,
      });
    },
  });

  contextBridge.executeInMainWorld({
    func: () => {
      type AudioGraph = { context: AudioContext; source: MediaElementAudioSourceNode; out: GainNode };
      type GraphWindow = typeof window & {
        __ytmdAudioGraph?: AudioGraph;
        __ytmdEnsureAudioGraph?: () => AudioGraph | null;
        __ytmdBlend?: { phase?: string };
        __ytmdAudioStream?: { stopped?: boolean; isListening?: () => boolean; isPaused?: () => boolean };
      };
      const graphWindow: GraphWindow = window;
      const suspendDelayMs = 6000;
      let suspendTimer: ReturnType<typeof setTimeout> | null = null;

      const clearSuspend = () => {
        if (suspendTimer !== null) {
          clearTimeout(suspendTimer);
          suspendTimer = null;
        }
      };

      const canSuspend = (video: HTMLVideoElement) => {
        if (!video.paused && !video.ended) return false;
        if (graphWindow.__ytmdBlend?.phase === "blending") return false;
        const stream = graphWindow.__ytmdAudioStream;
        if (stream && !stream.stopped && stream.isListening?.() && !stream.isPaused?.()) return false;
        return true;
      };

      const scheduleSuspend = (video: HTMLVideoElement, context: AudioContext) => {
        clearSuspend();
        suspendTimer = setTimeout(() => {
          suspendTimer = null;
          if (context.state === "running" && canSuspend(video)) {
            void context.suspend().catch((error: unknown) => console.warn("installMainWorldHooks suspend failed", error));
          }
        }, suspendDelayMs);
      };

      const resumeContext = (context: AudioContext) => {
        clearSuspend();
        if (context.state === "suspended") {
          void context.resume().catch((error: unknown) => console.warn("installMainWorldHooks failed", error));
        }
      };

      graphWindow.__ytmdEnsureAudioGraph = () => {
        let graph = graphWindow.__ytmdAudioGraph;
        const video = document.querySelector("video");
        if (!graph) {
          if (!video) return null;

          const context = new AudioContext();
          const source = context.createMediaElementSource(video);
          const out = context.createGain();
          source.connect(out);
          out.connect(context.destination);

          video.addEventListener("play", () => resumeContext(context));
          video.addEventListener("playing", () => resumeContext(context));
          video.addEventListener("pause", () => scheduleSuspend(video, context));
          video.addEventListener("ended", () => scheduleSuspend(video, context));

          graph = { context, source, out };
          graphWindow.__ytmdAudioGraph = graph;
        }

        if (video && canSuspend(video)) {
          scheduleSuspend(video, graph.context);
        } else {
          resumeContext(graph.context);
        }
        return graph;
      };
    },
  });
}
