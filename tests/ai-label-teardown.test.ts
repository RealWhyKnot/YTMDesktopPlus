import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiLabelAddon } from "../src/addons/bundled/ai-label";
import { CHECK_TIMING } from "../src/addons/bundled/ai-label/checker";
import { YtmViewUnavailableError } from "../src/shared/addons/errors";
import { RepeatMode } from "../src/shared/addons/sdk";
import { isRecord } from "../src/shared/unknown";
import { fakeAddonContext, makePlayerState, makeVideoDetails } from "./helpers/fake-addon-context";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("YTMD_TEST", "1");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("AI label addon lifecycle and teardown", () => {
  it("defers chips and check invocations until ytmview.onLoaded fires", async () => {
    const songId = "songAAAAAA1";
    const details = makeVideoDetails({ id: songId, title: `Title ${songId}`, author: "Band" });
    const bag = fakeAddonContext({
      manifest: aiLabelAddon.manifest,
      invokeScript: (name) => Promise.resolve(name === "check" ? { kind: "label", label: "ai" } : true),
    });
    bag.ctx.player.getState = vi.fn(() => makePlayerState({ videoDetails: details }));
    bag.ctx.player.getQueue = vi.fn(() => ({
      automixItems: [],
      autoplay: true,
      isGenerating: false,
      isInfinite: false,
      items: [{ thumbnails: [], title: details.title, author: details.author, duration: "3:00", selected: true, videoId: songId, counterparts: null }],
      repeatMode: RepeatMode.None,
      selectedItemIndex: 0,
    }));

    aiLabelAddon.activate(bag.ctx);
    await vi.advanceTimersByTimeAsync(20 * CHECK_TIMING.gapMs);
    expect(bag.captured.invocations.filter((call) => call.name === "chips")).toEqual([]);
    expect(bag.captured.invocations.filter((call) => call.name === "check")).toEqual([]);

    bag.fireLoaded();
    await vi.advanceTimersByTimeAsync(20 * CHECK_TIMING.gapMs);
    const chipCalls = bag.captured.invocations.filter((call) => call.name === "chips").map((call) => call.arg);
    expect(chipCalls.length).toBeGreaterThanOrEqual(1);
    const lastChips = chipCalls.at(-1);
    expect(isRecord(lastChips) ? lastChips : undefined).toMatchObject({ entries: [[songId, "youtube"]] });
  });

  it("logs debug instead of warn when destroy runs after YouTube Music unloads, but warns on unexpected errors", async () => {
    for (const message of ["ytmview.invokeScript can't run until the YouTube Music page loads; call it from ytmview.onLoaded", "YTM view unavailable"]) {
      const unloaded = fakeAddonContext({
        manifest: aiLabelAddon.manifest,
        invokeScript: () => Promise.reject(new YtmViewUnavailableError(message)),
      });
      const unloadedInstance = aiLabelAddon.activate(unloaded.ctx);
      await unloadedInstance.destroy();
      await vi.advanceTimersByTimeAsync(0);
      expect(unloaded.ctx.log.warn).not.toHaveBeenCalled();
      expect(unloaded.ctx.log.debug).toHaveBeenCalledWith("Skipped removing AI chips because YouTube Music is unloaded");
    }

    const broken = fakeAddonContext({
      manifest: aiLabelAddon.manifest,
      invokeScript: () => Promise.reject(new Error("ipc channel crashed")),
    });
    const brokenInstance = aiLabelAddon.activate(broken.ctx);
    await brokenInstance.destroy();
    await vi.advanceTimersByTimeAsync(0);
    expect(broken.ctx.log.warn).toHaveBeenCalledWith("Removing AI chips failed", expect.any(Error));
  });
});
