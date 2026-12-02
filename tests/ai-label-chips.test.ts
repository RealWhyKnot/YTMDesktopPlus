import { Window } from "happy-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPageScript, runPageScript } from "./helpers/page-script";

const source = await readPageScript("src/addons/bundled/ai-label/scripts/chips.script.ts");
const PLAYING = "songAAAAAA1";
const QUEUED = "songBBBBBB1";

let page: Window;
let watching: Set<object>;
let watchOptions: MutationObserverInit[];

beforeEach(() => {
  vi.useFakeTimers();
  page = new Window({ url: "https://music.youtube.com/watch?v=songAAAAAA1" });
  page.document.body.innerHTML = `<ytmusic-app-layout><ytmusic-player-bar><div class="content-info-wrapper"><div class="byline-wrapper"></div></div></ytmusic-player-bar></ytmusic-app-layout>
    <ytmusic-player-queue><ytmusic-player-queue-item><div class="byline-wrapper"></div></ytmusic-player-queue-item></ytmusic-player-queue>`;
  Object.assign(page.document.querySelector("ytmusic-player-bar") ?? {}, { playerApi: { getVideoData: () => ({ video_id: PLAYING }) } });
  Object.assign(page.document.querySelector("ytmusic-player-queue-item") ?? {}, { data: { videoId: QUEUED } });
  watching = new Set();
  watchOptions = [];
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
});

afterEach(() => {
  runPageScript(source, { disable: true });
  vi.unstubAllGlobals();
  vi.useRealTimers();
  page.close();
});

const chips = () => [...page.document.querySelectorAll(".ytmd-ai-chip")].map((chip) => chip.getAttribute("data-video-id"));

describe("AI chips page script", () => {
  it("draws a chip on the player bar and the queue row and watches only for added or removed nodes", () => {
    runPageScript(source, {
      entries: [
        [PLAYING, "youtube"],
        [QUEUED, "you"],
      ],
    });
    expect(chips().sort()).toEqual([PLAYING, QUEUED]);
    expect(watching.size).toBe(2);
    expect(watchOptions.every((options) => options.characterData !== true)).toBe(true);
  });

  it("draws a chip for community AI artist matches with its tooltip", () => {
    runPageScript(source, { entries: [[PLAYING, "community"]] });
    const chip = page.document.querySelector(".ytmd-ai-chip");
    expect(chip?.getAttribute("data-source")).toBe("community");
    expect(chip?.getAttribute("title")).toBe("On a community AI artist list");
    expect(chip?.getAttribute("aria-label")).toBe("On a community AI artist list");
  });

  it("stops watching and removes its chips once no song is flagged", () => {
    runPageScript(source, { entries: [[PLAYING, "youtube"]] });
    expect(watching.size).toBe(2);
    runPageScript(source, { entries: [] });
    expect(watching.size).toBe(0);
    expect(chips()).toEqual([]);
    expect(Reflect.get(page, "__ytmdAiChips")).toBeUndefined();
  });
});
