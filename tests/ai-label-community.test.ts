import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiLabelAddon } from "../src/addons/bundled/ai-label";
import { CHECK_TIMING } from "../src/addons/bundled/ai-label/checker";
import {
  LOVED_MUSIC_URL,
  MAX_BODY_BYTES,
  REFRESH_INTERVAL_MS,
  RETRY_BACKOFF_MS,
  SOUL_OVER_AI_URL,
  ZOUNDHUB_URL,
  createCommunityList,
  parseLovedMusic,
  parseSoulOverAi,
  parseZoundhub,
  type CommunityChangeEvent,
  type CommunityFetch,
} from "../src/addons/bundled/ai-label/community";
import type { AiLabel } from "../src/addons/bundled/ai-label/label";
import { ACTIONS } from "../src/addons/bundled/ai-label/settings-ui";
import { RESOLVE_WINDOW_MS } from "../src/addons/bundled/ai-label/skipper";
import { RepeatMode, type PlayerQueue, type PlayerQueueItem, type VideoDetails } from "../src/shared/addons/sdk";
import { isRecord } from "../src/shared/unknown";
import { fakeAddonContext, makePlayerState, makeVideoDetails } from "./helpers/fake-addon-context";
import { requireValue } from "./helpers/require-value";

const VALID_CHANNEL = "UC1234567890123456789012";
const REMOVED_CHANNEL = "UCaaaaaaaaaaaaaaaaaaaaaa";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

type FeedHandlers = Partial<{
  zoundhub: (requestOptions?: RequestInit) => Response | Promise<Response>;
  lovedMusic: (requestOptions?: RequestInit) => Response | Promise<Response>;
  soulOverAi: (requestOptions?: RequestInit) => Response | Promise<Response>;
}>;

function makeFeedFetch(handlers: FeedHandlers) {
  const calls: { url: string; requestOptions?: RequestInit }[] = [];
  const fetcher: CommunityFetch = async (input, requestOptions) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, requestOptions });
    if (url === ZOUNDHUB_URL) {
      return handlers.zoundhub
        ? handlers.zoundhub(requestOptions)
        : jsonResponse({ artists: [{ name: "The Velvet Sundown", rating: 5 }] }, 200, { ETag: '"zh-1"' });
    }
    if (url === LOVED_MUSIC_URL) return handlers.lovedMusic ? handlers.lovedMusic(requestOptions) : jsonResponse({ artists: [{ name: "Xania Monet" }] });
    if (url === SOUL_OVER_AI_URL) {
      return handlers.soulOverAi ? handlers.soulOverAi(requestOptions) : jsonResponse([{ removed: false, youtube: VALID_CHANNEL }], 200, { ETag: '"soa-1"' });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  return { fetcher, calls };
}

describe("community source parsers", () => {
  it("filters Zoundhub to rating 5 artists with normalized length >= 5", () => {
    const parsed = parseZoundhub({
      artists: [
        { name: "The Velvet Sundown", rating: 5 },
        { name: "  The   Velvet Sundown ", rating: 5 },
        { name: "Not Sure", rating: 4 },
        { name: "String Five", rating: "5" },
        { name: "ai", rating: 5 },
        { name: "NOVA", rating: 5 },
        { name: "Luna", rating: 5 },
        { name: "Q", rating: 5 },
        { name: 123, rating: 5 },
      ],
    });
    expect(parsed).toEqual(["the velvet sundown"]);
  });

  it("filters loved.music to normalized length >= 5", () => {
    expect(parseLovedMusic({ artists: [{ name: "Xania Monet" }, { name: "NOVA" }, { name: "  ai  " }, { name: "xania monet" }] })).toEqual(["xania monet"]);
  });

  it("extracts only active YouTube channel IDs from soul-over-ai", () => {
    const parsed = parseSoulOverAi([
      { removed: false, youtube: VALID_CHANNEL },
      { youtube: ` ${VALID_CHANNEL} ` },
      { removed: true, youtube: REMOVED_CHANNEL },
      { removed: false, youtube: "not-a-channel" },
      { removed: false, youtube: "UCshort" },
      { removed: false, youtube: null },
    ]);
    expect(parsed).toEqual([VALID_CHANNEL]);
  });

  it("rejects malformed feed payloads", () => {
    expect(() => parseZoundhub({})).toThrow();
    expect(() => parseLovedMusic([])).toThrow();
    expect(() => parseSoulOverAi({ artists: [] })).toThrow();
  });

  it("excludes Zoundhub names that also appear with a rating below 5", () => {
    const parsed = parseZoundhub({
      artists: [
        { name: "Solaris", rating: 5 },
        { name: "Iron Vex", rating: 2 },
        { name: "Solaris", rating: 3 },
        { name: "Iron Vex", rating: 5 },
        { name: "Clean Match", rating: 5 },
      ],
    });
    expect(parsed).toEqual(["clean match"]);
  });
});

describe("community list behavior", () => {
  let folder = "";
  const log = { info: vi.fn(), warn: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    folder = mkdtempSync(join(tmpdir(), "ai-label-community-"));
    log.info.mockReset();
    log.warn.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });

  it("matches by channelId, normalized artist name, and Topic suffix while ignoring short names", async () => {
    const { fetcher, calls } = makeFeedFetch({});
    const community = createCommunityList({ file: null, log, fetcher, allowNetwork: true });
    await community.refresh({ force: true });

    expect(community.hasMatch({ artist: "The Velvet Sundown" })).toBe(true);
    expect(community.hasMatch({ artist: "the velvet sundown - Topic" })).toBe(true);
    expect(community.hasMatch({ artist: "XANIA MONET - topic" })).toBe(true);
    expect(community.hasMatch({ artist: "Unknown Artist", channelId: VALID_CHANNEL })).toBe(true);
    expect(community.hasMatch({ artist: "Luna - Topic" })).toBe(false);
    expect(community.hasMatch({ artist: "Real Band", channelId: REMOVED_CHANNEL })).toBe(false);

    for (const call of calls) {
      expect(call.requestOptions?.credentials).toBe("omit");
      expect(call.requestOptions?.referrerPolicy).toBe("no-referrer");
      expect(call.requestOptions?.signal).toBeInstanceOf(AbortSignal);
    }
    expect(community.status()).toEqual({ artistCount: 2, channelCount: 1, updatedAt: Date.now(), refreshing: false, lastError: null });
  });

  it("sends If-None-Match and preserves cached entries on 304 Not Modified", async () => {
    let phase = 1;
    const events: CommunityChangeEvent[] = [];
    const { fetcher, calls } = makeFeedFetch({
      zoundhub: () =>
        phase === 1
          ? jsonResponse({ artists: [{ name: "The Velvet Sundown", rating: 5 }] }, 200, { ETag: '"zh-1"' })
          : new Response(null, { status: 304, headers: { ETag: '"zh-1"' } }),
      soulOverAi: () => (phase === 1 ? jsonResponse([{ youtube: VALID_CHANNEL }], 200, { ETag: '"soa-1"' }) : new Response(null, { status: 304 })),
    });

    const file = join(folder, "community-artists.json");
    const community = createCommunityList({ file, log, fetcher, allowNetwork: true, onChange: (event) => events.push(event) });
    await community.refresh({ force: true });
    phase = 2;
    await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
    await community.refresh();

    expect(calls[3]?.requestOptions?.headers).toEqual({ "If-None-Match": '"zh-1"' });
    expect(calls[5]?.requestOptions?.headers).toEqual({ "If-None-Match": '"soa-1"' });
    expect(community.hasMatch({ artist: "The Velvet Sundown" })).toBe(true);
    expect(community.hasMatch({ artist: "", channelId: VALID_CHANNEL })).toBe(true);
    expect(community.status().lastError).toBeNull();
    expect(events).toEqual([{ dataChanged: false }, { dataChanged: true }, { dataChanged: false }, { dataChanged: false }]);
    expect(log.info).toHaveBeenCalledWith(expect.stringContaining("zoundhub=304"));
  });

  it("preserves failed sources on partial failure and enforces retry backoff unless forced", async () => {
    let shouldFailLovedMusic = false;
    const { fetcher, calls } = makeFeedFetch({
      zoundhub: () =>
        jsonResponse({
          artists: [{ name: shouldFailLovedMusic ? "Updated Synth" : "The Velvet Sundown", rating: 5 }],
        }),
      lovedMusic: () => (shouldFailLovedMusic ? new Response("unavailable", { status: 503 }) : jsonResponse({ artists: [{ name: "Xania Monet" }] })),
    });

    const community = createCommunityList({ file: join(folder, "community-artists.json"), log, fetcher, allowNetwork: true });
    await community.refresh({ force: true });
    shouldFailLovedMusic = true;
    await vi.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
    await community.refresh();

    expect(community.hasMatch({ artist: "Updated Synth" })).toBe(true);
    expect(community.hasMatch({ artist: "Xania Monet" })).toBe(true);
    expect(community.status().lastError).toContain("loved.music");

    const countAfterFailure = calls.length;
    await vi.advanceTimersByTimeAsync(RETRY_BACKOFF_MS - 1000);
    await community.refresh();
    expect(calls).toHaveLength(countAfterFailure);

    await community.refresh({ force: true });
    expect(calls.length).toBeGreaterThan(countAfterFailure);

    shouldFailLovedMusic = false;
    await vi.advanceTimersByTimeAsync(RETRY_BACKOFF_MS);
    await community.refresh();
    expect(community.status().lastError).toBeNull();
  });

  it("coalesces overlapping refreshes into a single flight", async () => {
    let resolveZoundhub: ((value: Response) => void) | undefined;
    const { fetcher, calls } = makeFeedFetch({ zoundhub: () => new Promise((resolve) => (resolveZoundhub = resolve)) });

    const community = createCommunityList({ file: null, log, fetcher, allowNetwork: true });
    const first = community.refresh({ force: true });
    const second = community.refresh({ force: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toHaveLength(3);
    resolveZoundhub?.(jsonResponse({ artists: [{ name: "The Velvet Sundown", rating: 5 }] }));
    await Promise.all([first, second]);
    expect(calls).toHaveLength(3);
  });

  it("rejects responses larger than 10 MiB via content-length or streamed bytes", async () => {
    const halfPlusChunk = new Uint8Array(Math.floor(MAX_BODY_BYTES / 2) + 1024);
    let wasCancelled = false;
    let pulledCount = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (++pulledCount <= 3) controller.enqueue(halfPlusChunk);
        else controller.close();
      },
      cancel() {
        wasCancelled = true;
      },
    });
    const { fetcher } = makeFeedFetch({
      zoundhub: () => new Response(JSON.stringify({ artists: [] }), { status: 200, headers: { "content-length": String(MAX_BODY_BYTES + 1) } }),
      lovedMusic: () => new Response(stream, { status: 200 }),
    });

    const community = createCommunityList({ file: null, log, fetcher, allowNetwork: true });
    await community.refresh({ force: true });
    expect(community.status().lastError).toContain("zoundhub");
    expect(community.status().lastError).toContain("loved.music");
    expect(wasCancelled).toBe(true);
    expect(community.status().artistCount).toBe(0);
  });

  it("saves atomically to disk and recovers cleanly from missing or corrupt cache files", async () => {
    const file = join(folder, "community-artists.json");
    const { fetcher } = makeFeedFetch({});
    await createCommunityList({ file, log, fetcher, allowNetwork: true }).refresh({ force: true });

    expect(readdirSync(folder)).toEqual(["community-artists.json"]);
    expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ version: 1, etags: { zoundhub: '"zh-1"', soulOverAi: '"soa-1"' } });

    const reloaded = createCommunityList({ file, log, allowNetwork: false });
    await reloaded.load();
    expect(reloaded.hasMatch({ artist: "The Velvet Sundown" })).toBe(true);
    expect(reloaded.hasMatch({ artist: "Xania Monet" })).toBe(true);
    expect(reloaded.hasMatch({ artist: "", channelId: VALID_CHANNEL })).toBe(true);
    expect(log.warn).not.toHaveBeenCalled();

    const missing = createCommunityList({ file: join(folder, "missing.json"), log, allowNetwork: false });
    await missing.load();
    expect(missing.status().artistCount).toBe(0);
    expect(log.warn).not.toHaveBeenCalled();

    writeFileSync(file, "{broken json");
    const corrupt = createCommunityList({ file, log, allowNetwork: false });
    await corrupt.load();
    expect(corrupt.status().artistCount).toBe(0);
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it("never fetches in test mode while still reading seeded disk cache", async () => {
    vi.stubEnv("YTMD_TEST_PROFILE", folder);
    const file = join(folder, "community-artists.json");
    const cache = {
      version: 1,
      updatedAt: Date.now(),
      etags: {},
      sources: { zoundhub: ["the velvet sundown"], lovedMusic: [], soulOverAiChannels: [VALID_CHANNEL] },
    };
    writeFileSync(file, JSON.stringify(cache));
    const { fetcher, calls } = makeFeedFetch({});
    const community = createCommunityList({ file, log, fetcher });
    await community.load();
    await community.refresh({ force: true });
    expect(calls).toHaveLength(0);
    expect(community.hasMatch({ artist: "The Velvet Sundown" })).toBe(true);
    expect(community.hasMatch({ artist: "", channelId: VALID_CHANNEL })).toBe(true);
  });

  it("aborts in-flight fetches on dispose and skips writes and callbacks", async () => {
    let seenSignal: AbortSignal | null | undefined;
    let resolveFetch: ((response: Response) => void) | undefined;
    const onChange = vi.fn();
    const { fetcher } = makeFeedFetch({
      zoundhub: (requestOptions) => {
        seenSignal = requestOptions?.signal;
        return new Promise((resolve) => (resolveFetch = resolve));
      },
    });

    const file = join(folder, "community-artists.json");
    const community = createCommunityList({ file, log, fetcher, allowNetwork: true, onChange });
    const pending = community.refresh({ force: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(seenSignal?.aborted).toBe(false);

    onChange.mockClear();
    community.dispose();
    expect(seenSignal?.aborted).toBe(true);

    resolveFetch?.(jsonResponse({ artists: [{ name: "The Velvet Sundown", rating: 5 }] }));
    await pending;
    expect(onChange).not.toHaveBeenCalled();
    expect(readdirSync(folder)).toEqual([]);
  });

  it("records timeout errors and warns on failed disk saves without crashing", async () => {
    const { fetcher } = makeFeedFetch({
      zoundhub: () => Promise.reject(new DOMException("The operation was aborted due to timeout", "AbortError")),
    });
    const community = createCommunityList({ file: join(folder, "missing-dir", "community-artists.json"), log, fetcher, allowNetwork: true });
    await community.refresh({ force: true });

    expect(community.status().lastError).toContain("zoundhub");
    expect(community.hasMatch({ artist: "Xania Monet" })).toBe(true);
    expect(log.warn).toHaveBeenCalledWith("Saving community AI artist list failed", expect.anything());
    expect(log.info).toHaveBeenCalledWith(expect.stringContaining("zoundhub=failed"));
  });
});

describe("AI label addon community integration", () => {
  type Song = { id: string; artist: string; channelId?: string };

  let folder = "";

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    vi.stubEnv("YTMD_TEST", "1");
    folder = mkdtempSync(join(tmpdir(), "ai-label-addon-community-"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    rmSync(folder, { recursive: true, force: true });
  });

  const details = (song: Song): VideoDetails =>
    makeVideoDetails({ id: song.id, title: `Title ${song.id}`, author: song.artist, ...(song.channelId !== undefined ? { channelId: song.channelId } : {}) });

  const item = (song: Song): PlayerQueueItem => ({
    thumbnails: [],
    title: `Title ${song.id}`,
    author: song.artist,
    duration: "3:00",
    selected: false,
    videoId: song.id,
    counterparts: null,
  });

  function addonHarness(options: { songs: Song[]; settings?: Record<string, unknown>; dataDirectory?: string; isHeld?: boolean }) {
    const held = new Map<string, (label: AiLabel) => void>();
    const bag = fakeAddonContext({
      manifest: aiLabelAddon.manifest,
      settings: options.settings,
      invokeScript: (name, argument) => {
        if (name !== "check" || !options.isHeld) return Promise.resolve(true);
        const videoId = isRecord(argument) && typeof argument.videoId === "string" ? argument.videoId : "";
        return new Promise((resolve) => held.set(videoId, (label) => resolve({ kind: "label", label })));
      },
    });
    if (options.dataDirectory) bag.ctx.paths.data = options.dataDirectory;
    const player: { index: number; queue: PlayerQueue } = {
      index: 0,
      queue: {
        automixItems: [],
        autoplay: true,
        isGenerating: false,
        isInfinite: false,
        items: options.songs.map(item),
        repeatMode: RepeatMode.None,
        selectedItemIndex: 0,
      },
    };
    bag.ctx.player.getState = vi.fn(() => makePlayerState({ videoDetails: details(requireValue(options.songs[player.index])) }));
    bag.ctx.player.getQueue = vi.fn(() => player.queue);
    bag.ctx.playback.next = vi.fn(() => true);
    let resolveLoad: (() => void) | undefined;
    const loaded = options.dataDirectory ? new Promise<void>((resolve) => (resolveLoad = resolve)) : Promise.resolve();
    const baseRegister = bag.ctx.settings.registerSettingsUI;
    let uiCalls = 0;
    bag.ctx.settings.registerSettingsUI = vi.fn((sections) => {
      baseRegister(sections);
      if (++uiCalls >= 2) resolveLoad?.();
    });
    const play = (index: number) => {
      player.index = index;
      player.queue = { ...player.queue, selectedItemIndex: index };
      bag.emitPlayerEvent("trackChanged", { current: details(requireValue(options.songs[index])), previous: null, playlistId: null });
    };
    const lastChips = () => {
      const call = bag.captured.invocations.filter((invocation) => invocation.name === "chips").at(-1);
      return isRecord(call?.arg) ? call.arg : undefined;
    };
    const answer = async (videoId: string, label: AiLabel) => {
      requireValue(held.get(videoId))(label);
      held.delete(videoId);
      await vi.advanceTimersByTimeAsync(0);
    };
    const changeSetting = (key: string, value: unknown) => {
      bag.settings.set(key, value);
      requireValue(bag.captured.settingsListeners[key])(value);
    };
    const instance = aiLabelAddon.activate(bag.ctx);
    return { ...bag, play, lastChips, answer, changeSetting, loaded, instance };
  }

  function seedCache(data: { zoundhub?: string[]; lovedMusic?: string[]; soulOverAiChannels?: string[] }): string {
    const cache = {
      version: 1,
      updatedAt: Date.now(),
      etags: {},
      sources: { zoundhub: data.zoundhub ?? [], lovedMusic: data.lovedMusic ?? [], soulOverAiChannels: data.soulOverAiChannels ?? [] },
    };
    writeFileSync(join(folder, "community-artists.json"), JSON.stringify(cache));
    return folder;
  }

  it("flags cached community artists and channels and offers Always allow without Mark as AI", async () => {
    const dataDirectory = seedCache({ zoundhub: ["the velvet sundown"], soulOverAiChannels: [VALID_CHANNEL] });
    const songs: Song[] = [
      { id: "songAAAAAA1", artist: "The Velvet Sundown - Topic" },
      { id: "songBBBBBB1", artist: "Some Channel Artist", channelId: VALID_CHANNEL },
      { id: "songCCCCCC1", artist: "Human Band" },
    ];
    const bag = addonHarness({ dataDirectory, songs });
    await bag.loaded;
    await vi.advanceTimersByTimeAsync(20 * CHECK_TIMING.gapMs);

    expect(bag.lastChips()).toEqual({ entries: [["songAAAAAA1", "community"]] });
    expect(bag.captured.badges.at(-1)).toEqual({ icon: "info", text: "AI", tooltip: "On a community AI artist list" });

    const toggleRow = bag.captured.sections.flatMap((section) => section.fields).find((field) => field.key === "useCommunityList");
    expect(toggleRow).toMatchObject({
      description:
        "Treat songs by artists on the Zoundhub, loved.music, and Soul Over AI (souloverai.com) lists as AI. Filtered locally; CC BY 4.0 (creativecommons.org/licenses/by/4.0/) and MIT.",
    });

    const nowPlaying = requireValue(bag.captured.sections.find((section) => section.title === "Now playing"));
    expect(nowPlaying.fields.find((field) => field.key === ACTIONS.allowSong)).toMatchObject({
      description: "On a community AI artist list",
      buttonText: "Always allow",
    });
    expect(nowPlaying.fields.find((field) => field.key === ACTIONS.allowArtist)).toMatchObject({ buttonText: "Always allow" });
    expect(nowPlaying.fields.some((field) => field.key === ACTIONS.markSong || field.key === ACTIONS.markArtist)).toBe(false);

    bag.play(1);
    await vi.advanceTimersByTimeAsync(20 * CHECK_TIMING.gapMs);
    expect(bag.captured.badges.at(-1)).toEqual({ icon: "info", text: "AI", tooltip: "On a community AI artist list" });

    const refreshCallback = bag.captured.actionCallbacks[ACTIONS.refreshCommunity];
    bag.changeSetting("useCommunityList", false);
    expect(bag.captured.badges.at(-1)).toBeNull();
    expect(bag.captured.sections.flatMap((section) => section.fields).find((field) => field.key === ACTIONS.refreshCommunity)).toBeUndefined();
    vi.stubEnv("YTMD_TEST", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    refreshCallback?.();
    expect(fetchSpy).not.toHaveBeenCalled();
    await bag.instance.destroy();
  });

  it("skips a community match immediately without waiting on YouTube next, unless allowed", async () => {
    const dataDirectory = seedCache({ lovedMusic: ["xania monet"] });
    const songs: Song[] = [
      { id: "songAAAAAA1", artist: "Human Band" },
      { id: "songBBBBBB1", artist: "Xania Monet" },
      { id: "songCCCCCC1", artist: "Human Band" },
    ];
    const bag = addonHarness({ dataDirectory, songs, settings: { mode: "skip" } });
    await bag.loaded;
    bag.play(1);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    bag.changeSetting("allowedArtists", [{ name: "Xania Monet", at: 1 }]);
    bag.play(1);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    await bag.instance.destroy();
  });

  it("refreshes the community list from settings, updates status, and skips a newly matched playing track", async () => {
    vi.stubEnv("YTMD_TEST", "");
    let phase = 1;
    const { fetcher } = makeFeedFetch({
      zoundhub: () => jsonResponse({ artists: [{ name: phase === 1 ? "Other Synth" : "The Velvet Sundown", rating: 5 }] }),
      soulOverAi: () => jsonResponse([]),
    });
    vi.stubGlobal("fetch", fetcher);

    const songs: Song[] = [
      { id: "songAAAAAA1", artist: "The Velvet Sundown" },
      { id: "songBBBBBB1", artist: "Human Band" },
    ];
    const bag = addonHarness({ songs, settings: { mode: "skip" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();

    const communityRow = () => bag.captured.sections.flatMap((section) => section.fields).find((field) => field.key === ACTIONS.refreshCommunity);
    expect(communityRow()).toMatchObject({ description: "2 artists, updated just now", buttonText: "Refresh" });

    phase = 2;
    requireValue(bag.captured.actionCallbacks[ACTIONS.refreshCommunity])();
    expect(communityRow()).toMatchObject({ description: "Updating list...", buttonText: "Refreshing..." });
    await vi.advanceTimersByTimeAsync(0);
    expect(communityRow()).toMatchObject({ description: "2 artists, updated just now", buttonText: "Refresh" });
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    await bag.instance.destroy();
  });

  it("does not skip a song with a late YouTube AI label on community refresh start, 304, or unrelated updates", async () => {
    vi.stubEnv("YTMD_TEST", "");
    let phase = 1;
    let holdZoundhub: ((response: Response) => void) | undefined;
    const { fetcher } = makeFeedFetch({
      zoundhub: () => {
        if (phase === 1) return jsonResponse({ artists: [{ name: "Other Synth", rating: 5 }] }, 200, { ETag: '"zh-1"' });
        if (phase === 2) return new Promise<Response>((resolve) => (holdZoundhub = resolve));
        return jsonResponse({ artists: [{ name: "Another Synth", rating: 5 }] }, 200, { ETag: '"zh-2"' });
      },
      lovedMusic: () => jsonResponse({ artists: [] }),
      soulOverAi: () => jsonResponse([]),
    });
    vi.stubGlobal("fetch", fetcher);

    const songs: Song[] = [
      { id: "songAAAAAA1", artist: "Human Band" },
      { id: "songBBBBBB1", artist: "Other" },
    ];
    const bag = addonHarness({ songs, settings: { mode: "skip" }, isHeld: true });
    await vi.advanceTimersByTimeAsync(0);
    bag.play(0);
    await vi.advanceTimersByTimeAsync(RESOLVE_WINDOW_MS + 500);
    await bag.answer("songAAAAAA1", "ai");
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();

    phase = 2;
    requireValue(bag.captured.actionCallbacks[ACTIONS.refreshCommunity])();
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    holdZoundhub?.(new Response(null, { status: 304, headers: { ETag: '"zh-1"' } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();

    phase = 3;
    requireValue(bag.captured.actionCallbacks[ACTIONS.refreshCommunity])();
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    await bag.instance.destroy();
  });

  it("does not skip an already matched community song when switching from label to skip before an unrelated refresh", async () => {
    vi.stubEnv("YTMD_TEST", "");
    const dataDirectory = seedCache({ zoundhub: ["the velvet sundown"] });
    const { fetcher } = makeFeedFetch({
      zoundhub: () =>
        jsonResponse({
          artists: [
            { name: "The Velvet Sundown", rating: 5 },
            { name: "Other Synth", rating: 5 },
          ],
        }),
      lovedMusic: () => jsonResponse({ artists: [] }),
      soulOverAi: () => jsonResponse([]),
    });
    vi.stubGlobal("fetch", fetcher);

    const songs: Song[] = [
      { id: "songAAAAAA1", artist: "The Velvet Sundown" },
      { id: "songBBBBBB1", artist: "Human Band" },
    ];
    const bag = addonHarness({ dataDirectory, songs, settings: { mode: "label" } });
    await bag.loaded;
    bag.changeSetting("mode", "skip");
    requireValue(bag.captured.actionCallbacks[ACTIONS.refreshCommunity])();
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    await bag.instance.destroy();
  });
});
