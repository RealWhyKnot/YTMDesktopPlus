import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { screenshotOnTarget } from "../cdp.ts";
import type { HarnessContext } from "../run.ts";
import { parseJson } from "../validation.ts";
import { array, record } from "../values.ts";
import { hooksReadyStep, obtainCompanionToken, pinNextTrack, playbackFixture, queueBeforeCurrent } from "./lib.ts";

const CLEAN_ID = "dQw4w9WgXcQ";
const MARKED_ID = "9bZkp7q19f0";
const NUDGE_AFTER_MS = 15000;
const STAYS_FOR_MS = 20000;
const SETTINGS_WINDOW = /windows\/settings\/index\.html/;
const SKIP_LINE = new RegExp(`AI skip ${MARKED_ID} source=youtube`);
const HELD_NOTICE = /test-seams: held notification "Skipped an AI song"/;
const AI_FIXTURE = readFileSync(path.join(import.meta.dirname, "../../../tests/fixtures/ai-label/web-next-ai.json"), "utf8");

const isInspectMain = true;
export { isInspectMain as inspectMain };
export const needsCompanion = true;
export const fixture = {
  playback: playbackFixture({ adBlockerEnabled: false, preventIdlePause: true }),
  addons: {
    states: { "ai-label": { enabled: true, riskAcknowledged: true } },
    settings: { "ai-label": { mode: "label" } },
  },
  integrations: {
    companionServerEnabled: true,
    companionServerAuthTokens: null,
    companionServerCORSWildcardEnabled: false,
    discordPresenceEnabled: false,
    lastFMEnabled: false,
  },
};

const LABEL_STUB = `(() => {
  if (window.__ytmdAiLabelStub) return true;
  const pageFetch = window.fetch;
  const stub = { requests: [] };
  window.__ytmdAiLabelStub = stub;
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : "";
    let body = null;
    try {
      body = url.startsWith("/youtubei/v1/next") && init && typeof init.body === "string" ? JSON.parse(init.body) : null;
    } catch {
      body = null;
    }
    if (body && body.context && body.context.client && body.context.client.clientName === "WEB") {
      stub.requests.push({ url, body, credentials: init.credentials ?? null, referrerPolicy: init.referrerPolicy ?? null, hasSignal: init.signal instanceof AbortSignal });
      if (body.videoId === "${MARKED_ID}") return Promise.resolve(new Response(${JSON.stringify(AI_FIXTURE)}, { status: 200, headers: { "Content-Type": "application/json" } }));
    }
    return Reflect.apply(pageFetch, this, arguments);
  };
  return true;
})()`;

const PAGE_STATE = `JSON.stringify((() => {
  const bar = document.querySelector("ytmusic-app-layout>ytmusic-player-bar");
  const api = bar && bar.playerApi;
  return {
    playerState: api && api.getPlayerState ? api.getPlayerState() : null,
    videoId: api && api.getVideoData ? api.getVideoData().video_id : null,
    chips: [...document.querySelectorAll(".ytmd-ai-chip")].map((chip) => ({
      videoId: chip.dataset.videoId,
      place: chip.closest("ytmusic-player-bar") ? "bar" : chip.closest("ytmusic-player-queue-item") ? "queue" : "other",
    })),
  };
})())`;

const TITLEBAR_BADGES = `JSON.stringify([...document.querySelectorAll(".badge-button .badge-text")].map((text) => text.textContent.trim()))`;

const OPEN_ADDON_SETTINGS = `(() => {
  const tab = document.getElementById("settings-tab-addons");
  if (!tab) return false;
  tab.click();
  const card = [...document.querySelectorAll(".addon-card")].find((candidate) => candidate.querySelector(".name")?.textContent.trim() === "AI song labels");
  const expander = card && [...card.querySelectorAll("button.expander")].find((button) => button.textContent.toLowerCase().includes("settings"));
  if (!expander) return false;
  if (!card.querySelector(".addon-settings")) expander.click();
  card.scrollIntoView({ block: "start" });
  return true;
})()`;

const ADDON_SETTINGS_SHOWN = `(() => {
  const card = [...document.querySelectorAll(".addon-card")].find((candidate) => candidate.querySelector(".name")?.textContent.trim() === "AI song labels");
  const settings = card && card.querySelector(".addon-settings");
  if (!settings) return false;
  settings.scrollIntoView({ block: "end" });
  return true;
})()`;

type PageState = Record<string, unknown>;

const sleep = (delayMs: number) => new Promise((resolve) => setTimeout(resolve, delayMs));

const countLines = (file: string, pattern: RegExp) =>
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((line) => pattern.test(line)).length;

async function readPage(ctx: HarnessContext): Promise<PageState> {
  return record(parseJson(await ctx.evalYtm(PAGE_STATE)));
}

async function titlebarBadges(ctx: HarnessContext): Promise<unknown[]> {
  return array(parseJson(await ctx.evalMain(TITLEBAR_BADGES)));
}

const hasChip = (page: PageState, videoId: string, place: string) =>
  array(page.chips).some((chip) => record(chip).videoId === videoId && record(chip).place === place);

async function command(ctx: HarnessContext, token: string | undefined, body: Record<string, unknown>) {
  const response = await ctx.companion.request("/api/v1/command", { method: "POST", token, body });
  if (response.status !== 204) throw new Error(`${String(body.command)} returned ${response.status}`);
}

async function waitFor<Value>(read: () => Promise<Value>, isDone: (value: Value) => boolean, timeoutMs: number, what: string): Promise<Value> {
  const deadline = Date.now() + timeoutMs;
  let last = await read();
  while (!isDone(last)) {
    if (Date.now() > deadline) throw new Error(`${what}: last seen ${JSON.stringify(last)}`);
    await sleep(1000);
    last = await read();
  }
  return last;
}

async function waitPlaying(ctx: HarnessContext, token: string | undefined, videoId: string) {
  const nudgeAt = Date.now() + NUDGE_AFTER_MS;
  let isNudged = false;
  return waitFor(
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
}

async function saveShots(ctx: HarnessContext, name: string) {
  writeFileSync(path.join(ctx.runDir, `${name}-ytm.png`), await ctx.screenshotYtm());
  writeFileSync(path.join(ctx.runDir, `${name}-titlebar.png`), await screenshotOnTarget(ctx.cdpPort, ctx.patterns.MAIN_WINDOW));
}

async function setMode(ctx: HarnessContext, mode: string) {
  await ctx.evalOnTarget(SETTINGS_WINDOW, `window.ytmd.store.set("addons.settings.ai-label.mode", "${mode}"); true`);
  await ctx.waitOnTarget(SETTINGS_WINDOW, `window.ytmd.store.get("addons").then((addons) => addons.settings["ai-label"].mode)`, (seen) => seen === mode, 10000);
}

function checkMinimalRequest(request: Record<string, unknown>) {
  const body = record(request.body);
  const client = record(record(body.context).client);
  const problems = [
    Object.keys(body).sort().join(",") === "context,videoId" ? null : `body keys ${Object.keys(body).join(",")}`,
    Object.keys(record(body.context)).join(",") === "client" ? null : `context keys ${Object.keys(record(body.context)).join(",")}`,
    Object.keys(client).sort().join(",") === "clientName,clientVersion,gl,hl" ? null : `client keys ${Object.keys(client).join(",")}`,
    client.clientName === "WEB" && client.hl === "en" && client.gl === "US" ? null : `client ${JSON.stringify(client)}`,
    /^2\.\d{8}\.01\.00$/.test(String(client.clientVersion)) ? null : `clientVersion ${String(client.clientVersion)}`,
    request.credentials === "omit" ? null : `credentials ${String(request.credentials)}`,
    request.referrerPolicy === "no-referrer" ? null : `referrerPolicy ${String(request.referrerPolicy)}`,
    request.hasSignal === true ? null : "no abort signal",
  ].filter((problem) => problem !== null);
  if (problems.length > 0) throw new Error(`label request for ${String(body.videoId)} is not minimal: ${problems.join("; ")}`);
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
  await ctx.step("stub the label answer for the marked fixture", async () => {
    if ((await ctx.evalYtm(LABEL_STUB)) !== true) throw new Error("label stub not installed");
  });

  await ctx.step(
    "label only: clean fixture checks as not AI",
    async () => {
      await command(ctx, token, { command: "changeVideo", data: { videoId: CLEAN_ID } });
      await waitPlaying(ctx, token, CLEAN_ID);
      const line = await ctx.waitMainLog(new RegExp(`AI label ${CLEAN_ID} \\S+`), 60000);
      if (!line.includes(`AI label ${CLEAN_ID} not-ai`)) throw new Error(`expected not-ai, got: ${line.trim()}`);
    },
    160000
  );

  await ctx.step(
    "label only: queued AI fixture gets a queue chip",
    async () => {
      await pinNextTrack(ctx, MARKED_ID);
      await ctx.waitMainLog(new RegExp(`AI label ${MARKED_ID} ai`), 60000);
      const page = await waitFor(
        () => readPage(ctx),
        (seen) => hasChip(seen, MARKED_ID, "queue"),
        30000,
        "no queue chip for the AI fixture"
      );
      if (array(page.chips).some((chip) => record(chip).videoId === CLEAN_ID)) throw new Error(`clean fixture has a chip: ${JSON.stringify(page.chips)}`);
      if ((await titlebarBadges(ctx)).includes("AI")) throw new Error("titlebar badge shown for the clean fixture");
    },
    100000
  );

  await ctx.step(
    "label only: playing the AI fixture shows the bar chip and titlebar badge",
    async () => {
      await command(ctx, token, { command: "next" });
      await waitPlaying(ctx, token, MARKED_ID);
      await waitFor(
        () => readPage(ctx),
        (seen) => hasChip(seen, MARKED_ID, "bar"),
        20000,
        "no player bar chip"
      );
      await waitFor(
        () => titlebarBadges(ctx),
        (badges) => badges.includes("AI"),
        20000,
        "no titlebar badge"
      );
      await sleep(5000);
      const page = await readPage(ctx);
      if (page.videoId !== MARKED_ID) throw new Error(`label only mode moved off the AI fixture to ${String(page.videoId)}`);
      await saveShots(ctx, "label-only");
    },
    130000
  );

  await ctx.step("label requests carry only the minimal context", async () => {
    const requests = array(record(parseJson(await ctx.evalYtm("JSON.stringify(window.__ytmdAiLabelStub)"))).requests).map(record);
    ctx.emit("probe-ai-label-requests", { count: requests.length, videoIds: requests.map((request) => record(request.body).videoId) });
    for (const videoId of [CLEAN_ID, MARKED_ID]) {
      const request = requests.find((candidate) => record(candidate.body).videoId === videoId);
      if (!request) throw new Error(`no label request seen for ${videoId}`);
      checkMinimalRequest(request);
    }
    for (const request of requests) checkMinimalRequest(request);
  });

  await ctx.step(
    "skip mode: settings switch to skip",
    async () => {
      await ctx.evalMain("window.ytmd.openSettingsWindow(); true");
      await ctx.waitTarget(SETTINGS_WINDOW, 20000);
      await ctx.waitOnTarget(SETTINGS_WINDOW, "!!(window.ytmd && window.ytmd.store)", (ready) => ready === true, 20000);
      await setMode(ctx, "skip");
    },
    60000
  );

  await ctx.step(
    "skip mode: the addon card shows its settings",
    async () => {
      await ctx.waitOnTarget(SETTINGS_WINDOW, OPEN_ADDON_SETTINGS, (opened) => opened === true, 20000);
      await ctx.waitOnTarget(SETTINGS_WINDOW, ADDON_SETTINGS_SHOWN, (shown) => shown === true, 10000);
      writeFileSync(path.join(ctx.runDir, "settings-skip.png"), await screenshotOnTarget(ctx.cdpPort, SETTINGS_WINDOW));
    },
    40000
  );

  await ctx.step(
    "skip mode: the AI fixture is skipped to the next fixture with a notice",
    async () => {
      await command(ctx, token, { command: "changeVideo", data: { videoId: CLEAN_ID } });
      await waitPlaying(ctx, token, CLEAN_ID);
      const markedIndex = await queueBeforeCurrent(ctx, MARKED_ID);
      await command(ctx, token, { command: "playQueueIndex", data: markedIndex });
      const line = await ctx.waitMainLog(SKIP_LINE, 60000);
      ctx.emit("probe-ai-skip", { line: line.trim().slice(-80) });
      await ctx.waitMainLog(HELD_NOTICE, 15000);
      await waitPlaying(ctx, token, CLEAN_ID);
    },
    200000
  );

  await ctx.step(
    "skip mode: play anyway returns to the AI fixture and leaves it playing",
    async () => {
      const skipsBefore = countLines(ctx.mainLog, SKIP_LINE);
      if ((await ctx.evalMainProcess("(globalThis.__ytmdHeldNotifications.at(-1).onClick(), true)")) !== true) throw new Error("notice click failed");
      await waitPlaying(ctx, token, MARKED_ID);
      await sleep(STAYS_FOR_MS);
      const page = await readPage(ctx);
      const skipsAfter = countLines(ctx.mainLog, SKIP_LINE);
      ctx.emit("probe-ai-play-anyway", { videoId: page.videoId, skipsBefore, skipsAfter });
      if (page.videoId !== MARKED_ID) throw new Error(`play anyway did not stay on the AI fixture: ${String(page.videoId)}`);
      if (skipsAfter !== skipsBefore) throw new Error("the AI fixture was skipped again after play anyway");
      if (!hasChip(page, MARKED_ID, "bar")) throw new Error("no bar chip in skip mode");
      if (!(await titlebarBadges(ctx)).includes("AI")) throw new Error("no titlebar badge in skip mode");
      await saveShots(ctx, "skip");
    },
    130000
  );

  await ctx.step(
    "off: chips and badge go away",
    async () => {
      await setMode(ctx, "off");
      await waitFor(
        () => readPage(ctx),
        (seen) => array(seen.chips).length === 0,
        15000,
        "chips stayed with the addon off"
      );
      await waitFor(
        () => titlebarBadges(ctx),
        (badges) => !badges.includes("AI"),
        15000,
        "badge stayed with the addon off"
      );
      await saveShots(ctx, "off");
    },
    45000
  );
}

export { aiLabel as runScenario };
