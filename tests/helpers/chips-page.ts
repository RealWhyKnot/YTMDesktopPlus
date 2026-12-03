import { Window } from "happy-dom";
import { vi } from "vitest";
import type { ChipDirectory } from "../../src/addons/bundled/ai-label";
import { runPageScript } from "./page-script";

export const PLAYING = "songAAAAAA1";
export const QUEUED = "songBBBBBB1";
export const AI_CHANNEL = "UC1234567890123456789012";
export const OTHER_CHANNEL = "UC9999999999999999999999";

export function emptyDir(overrides: Partial<ChipDirectory> = {}): ChipDirectory {
  return {
    allowedSongs: [],
    markedSongs: [],
    allowedArtists: [],
    markedArtists: [],
    cachedSongs: [],
    cachedArtists: [],
    communityNames: [],
    communityChannelIds: [],
    ...overrides,
  };
}

export function browseEndpoint(browseId: string, pageType: string) {
  return {
    browseId,
    browseEndpointContextSupportedConfigs: {
      browseEndpointContextMusicConfig: { pageType },
    },
  };
}

export function artistRun(name: string, browseId: string, pageType = "MUSIC_PAGE_TYPE_ARTIST") {
  return {
    text: name,
    navigationEndpoint: {
      browseEndpoint: browseEndpoint(browseId, pageType),
    },
  };
}

export function flexColumns(...runsList: unknown[][]) {
  return runsList.map((runs) => ({
    musicResponsiveListItemFlexColumnRenderer: { text: { runs } },
  }));
}

export function requireEl<T>(value: T | null | undefined, label = "element"): T {
  if (!value) throw new Error(`Missing ${label}`);
  return value;
}

export type ChipsHarness = {
  page: Window;
  watching: Set<object>;
  watchOptions: MutationObserverInit[];
  chips: () => (string | null)[];
  contentEl: () => ReturnType<Window["document"]["querySelector"]> & object;
  cleanup: (source: string) => void;
};

export function createChipsHarness(): ChipsHarness {
  vi.useFakeTimers();
  const page = new Window({ url: "https://music.youtube.com/watch?v=songAAAAAA1" });
  page.document.body.innerHTML = `<ytmusic-app-layout id="layout"><ytmusic-player-bar><div class="content-info-wrapper"><div class="byline-wrapper"></div></div></ytmusic-player-bar><div id="content"></div></ytmusic-app-layout>
    <ytmusic-player-queue><ytmusic-player-queue-item><div class="byline-wrapper"></div></ytmusic-player-queue-item></ytmusic-player-queue>`;
  Object.assign(page.document.querySelector("ytmusic-player-bar") ?? {}, { playerApi: { getVideoData: () => ({ video_id: PLAYING }) } });
  Object.assign(page.document.querySelector("ytmusic-player-queue-item") ?? {}, { data: { videoId: QUEUED } });
  const watching = new Set<object>();
  const watchOptions: MutationObserverInit[] = [];
  const PageObserver = page.MutationObserver;
  class CountingObserver extends PageObserver {
    override observe(...[target, options]: Parameters<InstanceType<typeof PageObserver>["observe"]>) {
      watching.add(this);
      watchOptions.push(options);
      super.observe(target, options);
    }
    override disconnect() {
      watching.delete(this);
      super.disconnect();
    }
  }
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", page.document);
  vi.stubGlobal("HTMLElement", page.HTMLElement);
  vi.stubGlobal("MutationObserver", CountingObserver);
  Object.assign(page, {
    requestAnimationFrame: (callback: FrameRequestCallback) => globalThis.setImmediate(() => callback(0)),
    cancelAnimationFrame: (id: ReturnType<typeof globalThis.setImmediate>) => globalThis.clearImmediate(id),
  });

  return {
    page,
    watching,
    watchOptions,
    chips: () => [...page.document.querySelectorAll(".ytmd-ai-chip")].map((chip) => chip.getAttribute("data-video-id")),
    contentEl: () => {
      const el = page.document.querySelector("#content");
      if (!el) throw new Error("Missing #content");
      return el;
    },
    cleanup: (source: string) => {
      runPageScript(source, { disable: true });
      vi.unstubAllGlobals();
      vi.useRealTimers();
      page.close();
    },
  };
}
