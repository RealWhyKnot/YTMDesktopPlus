import type { HarnessContext } from "../run.ts";
import { parseJson } from "../validation.ts";
import { record } from "../values.ts";
import { hooksReadyStep, obtainCompanionToken, playbackFixture } from "./lib.ts";

const CLEAN_ID = "dQw4w9WgXcQ";
const MARKED_ID = "9bZkp7q19f0";
const NUDGE_AFTER_MS = 15000;

export const needsCompanion = true;
export const fixture = {
  playback: playbackFixture({ adBlockerEnabled: false, preventIdlePause: true }),
  addons: {
    states: { "ai-label": { enabled: true, riskAcknowledged: true } },
    settings: {
      "ai-label": {
        mode: "skip",
        markedSongs: [{ videoId: MARKED_ID, title: "Gangnam Style", artist: "PSY", at: 0 }],
      },
    },
  },
  integrations: {
    companionServerEnabled: true,
    companionServerAuthTokens: null,
    companionServerCORSWildcardEnabled: false,
    discordPresenceEnabled: false,
    lastFMEnabled: false,
  },
};

const PAGE_STATE = `JSON.stringify((() => {
  const bar = document.querySelector("ytmusic-app-layout>ytmusic-player-bar");
  const api = bar && bar.playerApi;
  const response = api && api.getPlayerResponse ? api.getPlayerResponse() : null;
  const status = response && response.playabilityStatus;
  const video = document.querySelector("video");
  return {
    playerState: api && api.getPlayerState ? api.getPlayerState() : null,
    videoId: api && api.getVideoData ? api.getVideoData().video_id : null,
    playability: status ? { status: status.status, reason: status.reason || null } : null,
    video: video ? { paused: video.paused, readyState: video.readyState, hasSource: !!video.src } : null,
    hasBadgeSlot: !!(bar && bar.querySelector(".content-info-wrapper .byline-wrapper")),
    chips: [...document.querySelectorAll(".ytmd-ai-chip")].map((chip) => chip.dataset.videoId),
  };
})())`;

type PageState = Record<string, unknown>;

async function readPage(ctx: HarnessContext): Promise<PageState> {
  return record(parseJson(await ctx.evalYtm(PAGE_STATE)));
}

async function command(ctx: HarnessContext, token: string | undefined, body: Record<string, unknown>) {
  const res = await ctx.companion.request("/api/v1/command", { method: "POST", token, body });
  if (res.status !== 204) throw new Error(`${String(body.command)} returned ${res.status}`);
}

async function waitFor(read: () => Promise<PageState>, isDone: (value: PageState) => boolean, timeoutMs: number, what: string): Promise<PageState> {
  const deadline = Date.now() + timeoutMs;
  let last = await read();
  while (!isDone(last)) {
    if (Date.now() > deadline) throw new Error(`${what}: last seen ${JSON.stringify(last)}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    last = await read();
  }
  return last;
}

async function waitPlaying(ctx: HarnessContext, token: string | undefined, videoId: string) {
  const nudgeAt = Date.now() + NUDGE_AFTER_MS;
  let isNudged = false;
  try {
    return await waitFor(
      async () => {
        const page = await readPage(ctx);
        if (!isNudged && Date.now() > nudgeAt && page.playerState !== 1) {
          isNudged = true;
          ctx.emit("probe-playback-nudge", page);
          await command(ctx, token, { command: "play" });
        }
        return page;
      },
      (page) => page.videoId === videoId && page.playerState === 1,
      90000,
      `${videoId} never played`
    );
  } catch (error) {
    ctx.emit("probe-playback-stall", await readPage(ctx).catch((probeError: unknown) => ({ probeError: String(probeError) })));
    throw error;
  }
}

async function aiLabel(ctx: HarnessContext) {
  let token: string | undefined;
  await ctx.step(
    "obtain token",
    async () => {
      token = await obtainCompanionToken(ctx);
    },
    90000
  );

  await hooksReadyStep(ctx);
  await ctx.step("addon active", () => ctx.waitMainLog(/Addon active: ai-label/, 60000), 65000);

  await ctx.step(
    "clean song plays and checks as not AI",
    async () => {
      await command(ctx, token, { command: "changeVideo", data: { videoId: CLEAN_ID } });
      await waitPlaying(ctx, token, CLEAN_ID);
      const line = await ctx.waitMainLog(new RegExp(`AI label ${CLEAN_ID} \\S+`), 60000);
      ctx.emit("probe-ai-label", { videoId: CLEAN_ID, line: line.trim().slice(-80) });
      if (!line.includes(`AI label ${CLEAN_ID} not-ai`)) throw new Error(`expected not-ai, got: ${line.trim()}`);
    },
    160000
  );

  await ctx.step(
    "clean song shows no AI chip",
    async () => {
      const page = await waitFor(
        () => readPage(ctx),
        (seen) => seen.videoId === CLEAN_ID && seen.hasBadgeSlot === true,
        30000,
        "player bar never showed the clean song"
      );
      ctx.emit("probe-ai-chips", { videoId: page.videoId, chips: page.chips });
      if (!Array.isArray(page.chips) || page.chips.includes(CLEAN_ID)) throw new Error(`unexpected chip for ${CLEAN_ID}: ${JSON.stringify(page.chips)}`);
    },
    35000
  );

  await ctx.step(
    "marked song is skipped",
    async () => {
      await command(ctx, token, { command: "changeVideo", data: { videoId: MARKED_ID } });
      const line = await ctx.waitMainLog(new RegExp(`AI skip ${MARKED_ID} source=you`), 60000);
      ctx.emit("probe-ai-skip", { line: line.trim().slice(-80) });
      const page = await waitFor(
        () => readPage(ctx),
        (seen) => typeof seen.videoId === "string" && seen.videoId !== "" && seen.videoId !== MARKED_ID,
        45000,
        "player stayed on the marked song"
      );
      ctx.emit("probe-ai-moved-on", { videoId: page.videoId, playerState: page.playerState });
    },
    110000
  );
}

export { aiLabel as runScenario };
