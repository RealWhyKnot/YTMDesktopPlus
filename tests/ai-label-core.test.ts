import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LABEL_TTL_MS, createLabelCache } from "../src/addons/bundled/ai-label/cache";
import { CHECK_TIMING, createChecker } from "../src/addons/bundled/ai-label/checker";
import type { AiLabel } from "../src/addons/bundled/ai-label/label";
import { RULE_LIMIT, decide, readRules, removeRule, toggleArtist, toggleSong, type Rules } from "../src/addons/bundled/ai-label/rules";
import { PLAY_ANYWAY_LIMIT, createSkipper } from "../src/addons/bundled/ai-label/skipper";
import { createLabelStore } from "../src/addons/bundled/ai-label/store";

const DAY = 24 * 60 * 60 * 1000;
const log = { warn: vi.fn(), info: vi.fn() };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("label cache", () => {
  it("keeps not-AI results for a week and AI results for much longer", () => {
    const cache = createLabelCache();
    cache.set("plainSong01", "not-ai", "Band");
    cache.set("synthSong01", "ai", "Bot");
    vi.advanceTimersByTime(LABEL_TTL_MS["not-ai"] - 1000);
    expect(cache.get("plainSong01")?.label).toBe("not-ai");
    vi.advanceTimersByTime(2000);
    expect(cache.get("plainSong01")).toBeUndefined();
    expect(cache.get("synthSong01")?.label).toBe("ai");
    vi.advanceTimersByTime(LABEL_TTL_MS.ai);
    expect(cache.get("synthSong01")).toBeUndefined();
  });

  it("never stores an unknown result", () => {
    const cache = createLabelCache();
    cache.set("unsureSong1", "unknown", "Band");
    expect(cache.get("unsureSong1")).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("evicts the oldest entry once it is full", () => {
    const cache = createLabelCache(3);
    for (const id of ["songAAAAAA1", "songBBBBBB1", "songCCCCCC1"]) cache.set(id, "not-ai", "Band");
    cache.set("songAAAAAA1", "not-ai", "Band");
    cache.set("songDDDDDD1", "ai", "Bot");
    expect(cache.size).toBe(3);
    expect(cache.get("songBBBBBB1")).toBeUndefined();
    expect(cache.get("songAAAAAA1")).toBeDefined();
    expect(cache.get("songDDDDDD1")).toBeDefined();
  });

  it("remembers which artists have a labeled song", () => {
    const cache = createLabelCache();
    cache.set("synthSong01", "ai", "  The  Bots ");
    cache.set("plainSong01", "not-ai", "Band");
    expect(cache.hasAiArtist("the bots")).toBe(true);
    expect(cache.hasAiArtist("Band")).toBe(false);
  });

  it("snapshots only fresh AI video IDs and deduplicated non-empty artist keys", () => {
    const cache = createLabelCache();
    cache.set("synthSong01", "ai", "  The  Bots ");
    cache.set("synthSong02", "ai", "the bots");
    cache.set("synthSong03", "ai", "   ");
    cache.set("plainSong01", "not-ai", "Human Band");
    vi.advanceTimersByTime(LABEL_TTL_MS["not-ai"] + 1000);
    cache.set("freshAiSong", "ai", "Fresh Synth");
    expect(cache.snapshotAi()).toEqual({
      videoIds: ["synthSong01", "synthSong02", "synthSong03", "freshAiSong"],
      artistKeys: ["the bots", "fresh synth"],
    });
    vi.advanceTimersByTime(LABEL_TTL_MS.ai - LABEL_TTL_MS["not-ai"]);
    expect(cache.snapshotAi()).toEqual({
      videoIds: ["freshAiSong"],
      artistKeys: ["fresh synth"],
    });
  });

  it("round-trips through JSON and drops stale or broken entries", () => {
    const cache = createLabelCache();
    cache.set("synthSong01", "ai", "Bot");
    const saved = cache.toJSON();
    const stale = ["plainSong01", { label: "not-ai", at: Date.now() - 8 * DAY, artist: "Band" }];
    const broken = ["badEntry001", { label: "maybe", at: 0, artist: "x" }];
    const restored = createLabelCache();
    restored.load({ ...saved, entries: [...saved.entries, stale, broken, "junk"] });
    expect(restored.size).toBe(1);
    expect(restored.get("synthSong01")?.label).toBe("ai");
    restored.load({ version: 99, entries: [] });
    expect(restored.size).toBe(1);
  });

  it("increments aiVersion only when AI entries change", () => {
    const cache = createLabelCache(2);
    expect(cache.aiVersion).toBe(0);

    cache.set("plainSong01", "not-ai", "Band");
    cache.set("plainSong01", "not-ai", "Other Band");
    cache.set("unsureSong1", "unknown", "Band");
    expect(cache.aiVersion).toBe(0);

    cache.set("synthSong01", "ai", "Bot");
    expect(cache.aiVersion).toBe(1);

    cache.set("synthSong01", "not-ai", "Bot");
    expect(cache.aiVersion).toBe(2);

    cache.set("synthSong02", "ai", "Bot");
    expect(cache.aiVersion).toBe(3);

    vi.advanceTimersByTime(LABEL_TTL_MS["not-ai"] + 1000);
    expect(cache.get("plainSong01")).toBeUndefined();
    expect(cache.aiVersion).toBe(3);

    vi.advanceTimersByTime(LABEL_TTL_MS.ai - LABEL_TTL_MS["not-ai"]);
    expect(cache.snapshotAi()).toEqual({ videoIds: [], artistKeys: [] });
    expect(cache.aiVersion).toBe(4);

    cache.set("evictAi0001", "ai", "Bot");
    expect(cache.aiVersion).toBe(5);
    cache.set("plainSong02", "not-ai", "Band");
    expect(cache.aiVersion).toBe(5);
    cache.set("plainSong03", "not-ai", "Band");
    expect(cache.aiVersion).toBe(6);

    cache.clear();
    expect(cache.aiVersion).toBe(6);

    cache.set("synthSong03", "ai", "Bot");
    expect(cache.aiVersion).toBe(7);
    cache.clear();
    expect(cache.aiVersion).toBe(8);

    const savedAt = Date.now();
    cache.load({ version: 1, entries: [["plainSong04", { label: "not-ai", at: savedAt, artist: "Band" }]] });
    expect(cache.aiVersion).toBe(8);

    cache.load({ version: 1, entries: [["synthSong04", { label: "ai", at: savedAt, artist: "Bot" }]] });
    expect(cache.aiVersion).toBe(9);

    cache.load({
      version: 1,
      entries: [
        ["synthSong04", { label: "ai", at: savedAt, artist: "Bot" }],
        ["plainSong05", { label: "not-ai", at: savedAt, artist: "Band" }],
      ],
    });
    expect(cache.aiVersion).toBe(9);
  });
});

describe("label store", () => {
  let folder = "";
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "ai-label-"));
  });
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("saves labels to disk and reads them back", async () => {
    const file = join(folder, "labels.json");
    const cache = createLabelCache();
    cache.set("synthSong01", "ai", "Bot");
    await createLabelStore(file, cache, log).flush();
    const reloaded = createLabelCache();
    await createLabelStore(file, reloaded, log).load();
    expect(reloaded.get("synthSong01")?.label).toBe("ai");
  });

  it("starts fresh when the saved file is corrupt", async () => {
    const file = join(folder, "labels.json");
    writeFileSync(file, "{not json");
    const cache = createLabelCache();
    await createLabelStore(file, cache, log).load();
    expect(cache.size).toBe(0);
    expect(readFileSync(file, "utf8")).toBe("{not json");
  });

  it("does nothing without a data folder", async () => {
    const cache = createLabelCache();
    cache.set("synthSong01", "ai", "Bot");
    const store = createLabelStore(null, cache, log);
    await store.load();
    await store.flush();
    expect(cache.size).toBe(1);
  });
});

type Deferred = { videoId: string; resolve: (value: unknown) => void; reject: (error: Error) => void };

function checkerHarness() {
  const calls: Deferred[] = [];
  const cache = createLabelCache();
  const onLabel = vi.fn();
  const check = vi.fn(
    (videoId: string, _timeoutMs: number) =>
      new Promise<unknown>((resolve, reject) => {
        calls.push({ videoId, resolve, reject });
      })
  );
  const checker = createChecker({ check, cache, onLabel, log });
  const answer = async (index: number, label: AiLabel) => {
    calls[index]?.resolve({ kind: "label", label });
    await vi.advanceTimersByTimeAsync(0);
  };
  return { calls, cache, check, checker, onLabel, answer };
}

const target = (videoId: string) => ({ videoId, artist: "Band" });

describe("label checker", () => {
  it("runs one request at a time with a gap between them", async () => {
    const harness = checkerHarness();
    harness.checker.want(["trackAAAAA1", "trackBBBBB1", "trackCCCCC1", "trackDDDDD1"].map(target));
    expect(harness.check).toHaveBeenCalledTimes(1);
    await harness.answer(0, "not-ai");
    expect(harness.check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    expect(harness.check).toHaveBeenCalledTimes(2);
    expect(harness.calls.map((call) => call.videoId)).toEqual(["trackAAAAA1", "trackBBBBB1"]);
    expect(harness.onLabel).toHaveBeenCalledWith("trackAAAAA1", "not-ai");
  });

  it("gives the page request the same time limit the checker waits for", () => {
    const harness = checkerHarness();
    harness.checker.want([target("trackAAAAA1")]);
    expect(harness.check).toHaveBeenCalledWith("trackAAAAA1", CHECK_TIMING.timeoutMs);
  });

  it("never asks twice for a song in flight, queued or cached", async () => {
    const harness = checkerHarness();
    harness.cache.set("cachedSong1", "not-ai", "Band");
    harness.checker.want([target("trackAAAAA1"), target("trackAAAAA1"), target("cachedSong1")]);
    harness.checker.want([target("trackAAAAA1")]);
    const pending = harness.checker.resolve(target("trackAAAAA1"));
    await harness.answer(0, "ai");
    await expect(pending).resolves.toBe("ai");
    await vi.advanceTimersByTimeAsync(10 * CHECK_TIMING.gapMs);
    expect(harness.check).toHaveBeenCalledTimes(1);
    await expect(harness.checker.resolve(target("cachedSong1"))).resolves.toBe("not-ai");
  });

  it("replaces the prefetch list instead of piling up old targets", async () => {
    const harness = checkerHarness();
    harness.checker.want(["trackAAAAA1", "trackBBBBB1", "trackCCCCC1"].map(target));
    harness.checker.want([target("trackDDDDD1")]);
    await harness.answer(0, "not-ai");
    await vi.advanceTimersByTimeAsync(10 * CHECK_TIMING.gapMs);
    expect(harness.calls.map((call) => call.videoId)).toEqual(["trackAAAAA1", "trackDDDDD1"]);
  });

  it("moves a song someone is waiting on to the front", async () => {
    const harness = checkerHarness();
    harness.checker.want(["trackAAAAA1", "trackBBBBB1", "trackCCCCC1"].map(target));
    const pending = harness.checker.resolve(target("trackCCCCC1"));
    await harness.answer(0, "not-ai");
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    expect(harness.calls[1]?.videoId).toBe("trackCCCCC1");
    await harness.answer(1, "ai");
    await expect(pending).resolves.toBe("ai");
  });

  it("backs off after errors, doubling each time, and waits at least five minutes after a 429", async () => {
    const harness = checkerHarness();
    harness.checker.want(["trackAAAAA1", "trackBBBBB1", "trackCCCCC1"].map(target));
    harness.calls[0]?.resolve({ kind: "http-error", status: 500 });
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.backoffBaseMs - 1);
    expect(harness.check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(harness.check).toHaveBeenCalledTimes(2);
    harness.calls[1]?.resolve({ kind: "http-error", status: 429 });
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.rateLimitedMs - 1);
    expect(harness.check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(harness.check).toHaveBeenCalledTimes(3);
  });

  it("gives up on a hung request, answers unknown and backs off", async () => {
    const harness = checkerHarness();
    harness.checker.want([target("trackAAAAA1"), target("trackBBBBB1")]);
    const pending = harness.checker.resolve(target("trackAAAAA1"));
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.timeoutMs);
    await expect(pending).resolves.toBe("unknown");
    await expect(harness.checker.resolve(target("trackCCCCC1"))).resolves.toBe("unknown");
    expect(harness.check).toHaveBeenCalledTimes(1);
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining("timed out"));
  });

  it("treats a thrown error or a strange reply as unknown", async () => {
    const harness = checkerHarness();
    const first = harness.checker.resolve(target("trackAAAAA1"));
    harness.calls[0]?.reject(new Error("no view"));
    await expect(first).resolves.toBe("unknown");
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.backoffBaseMs);
    const second = harness.checker.resolve(target("trackBBBBB1"));
    await vi.advanceTimersByTimeAsync(0);
    harness.calls[1]?.resolve({ nonsense: true });
    await expect(second).resolves.toBe("unknown");
    expect(harness.cache.size).toBe(0);
  });

  it("does not ask again for an unknown song for ten minutes", async () => {
    const harness = checkerHarness();
    harness.checker.want([target("trackAAAAA1")]);
    await harness.answer(0, "unknown");
    harness.checker.want([target("trackAAAAA1")]);
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.unknownRetryMs - 1000);
    harness.checker.want([target("trackAAAAA1")]);
    await vi.advanceTimersByTimeAsync(0);
    expect(harness.check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    harness.checker.want([target("trackAAAAA1")]);
    expect(harness.check).toHaveBeenCalledTimes(2);
  });

  it("stops and answers unknown when disposed", async () => {
    const harness = checkerHarness();
    harness.checker.want([target("trackAAAAA1"), target("trackBBBBB1")]);
    const pending = harness.checker.resolve(target("trackBBBBB1"));
    harness.checker.dispose();
    await expect(pending).resolves.toBe("unknown");
    await harness.answer(0, "ai");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(harness.check).toHaveBeenCalledTimes(1);
    expect(harness.onLabel).not.toHaveBeenCalled();
    expect(harness.cache.size).toBe(0);
  });
});

const EMPTY: Rules = { markedSongs: [], allowedSongs: [], markedArtists: [], allowedArtists: [] };
const song = { videoId: "trackAAAAA1", title: "Song", artist: "Band" };

describe("personal rules", () => {
  const verdict = (rules: Rules, label: AiLabel, isArtistRuleOn = false, aiArtists: string[] = [], isCommunityListOn = false, hasCommunityMatch = false) =>
    decide(song, { rules, label, isArtistRuleOn, hasAiArtist: (name) => aiArtists.includes(name), isCommunityListOn, hasCommunityMatch });

  it("goes by YouTube's label when no rule applies", () => {
    expect(verdict(EMPTY, "ai")).toEqual({ kind: "ai", source: "youtube" });
    expect(verdict(EMPTY, "not-ai")).toEqual({ kind: "clear" });
    expect(verdict(EMPTY, "unknown")).toEqual({ kind: "unknown" });
  });

  it("lets your own lists override YouTube, songs before artists", () => {
    const markedSong = { ...EMPTY, ...toggleSong(EMPTY, "markedSongs", song) };
    expect(verdict(markedSong, "not-ai")).toEqual({ kind: "ai", source: "you" });
    const allowedSong = { ...EMPTY, ...toggleSong(EMPTY, "allowedSongs", song), ...toggleArtist(EMPTY, "markedArtists", "band") };
    expect(verdict(allowedSong, "ai")).toEqual({ kind: "allowed" });
    const allowedArtist = { ...EMPTY, ...toggleArtist(EMPTY, "allowedArtists", "BAND") };
    expect(verdict(allowedArtist, "ai")).toEqual({ kind: "allowed" });
    const markedArtist = { ...EMPTY, ...toggleArtist(EMPTY, "markedArtists", "Band") };
    expect(verdict(markedArtist, "unknown")).toEqual({ kind: "ai", source: "you" });
  });

  it("applies the labeled-artist option only when it is on", () => {
    expect(verdict(EMPTY, "not-ai", false, ["Band"])).toEqual({ kind: "clear" });
    expect(verdict(EMPTY, "not-ai", true, ["Band"])).toEqual({ kind: "ai", source: "artist" });
    expect(verdict({ ...EMPTY, ...toggleArtist(EMPTY, "allowedArtists", "Band") }, "not-ai", true, ["Band"])).toEqual({ kind: "allowed" });
  });

  it("applies community matches only when enabled and below personal, YouTube, and artist verdicts", () => {
    expect(verdict(EMPTY, "unknown", false, [], false, true)).toEqual({ kind: "unknown" });
    expect(verdict(EMPTY, "not-ai", false, [], true, true)).toEqual({ kind: "ai", source: "community" });
    expect(verdict(EMPTY, "ai", false, [], true, true)).toEqual({ kind: "ai", source: "youtube" });
    expect(verdict(EMPTY, "not-ai", true, ["Band"], true, true)).toEqual({ kind: "ai", source: "artist" });
    expect(verdict({ ...EMPTY, ...toggleArtist(EMPTY, "allowedArtists", "Band") }, "not-ai", false, [], true, true)).toEqual({ kind: "allowed" });
    expect(verdict({ ...EMPTY, ...toggleSong(EMPTY, "allowedSongs", song) }, "not-ai", false, [], true, true)).toEqual({ kind: "allowed" });
  });

  it("keeps a song or artist on only one side and toggles it off again", () => {
    const marked = { ...EMPTY, ...toggleSong(EMPTY, "markedSongs", song) };
    const allowed = { ...marked, ...toggleSong(marked, "allowedSongs", song) };
    expect(allowed.markedSongs).toEqual([]);
    expect(allowed.allowedSongs.map((rule) => rule.videoId)).toEqual(["trackAAAAA1"]);
    expect({ ...allowed, ...toggleSong(allowed, "allowedSongs", song) }.allowedSongs).toEqual([]);
    const artist = { ...EMPTY, ...toggleArtist(EMPTY, "markedArtists", "Band") };
    expect({ ...artist, ...removeRule(artist, "markedArtists", "band") }.markedArtists).toEqual([]);
  });

  it("reads stored lists defensively and caps their length", () => {
    const many = Array.from({ length: RULE_LIMIT + 10 }, (_slot, index) => ({ name: `Artist ${index}`, at: index }));
    const stored = new Map<string, unknown>([
      ["markedSongs", [song, { videoId: "../bad", title: "x", artist: "y", at: 1 }, "junk", { ...song, at: 1 }]],
      ["allowedSongs", "not a list"],
      ["markedArtists", many],
      ["allowedArtists", [{ name: "   ", at: 1 }, null]],
    ]);
    const rules = readRules((key) => stored.get(key));
    expect(rules.markedSongs).toHaveLength(1);
    expect(rules.allowedSongs).toEqual([]);
    expect(rules.markedArtists).toHaveLength(RULE_LIMIT);
    expect(rules.allowedArtists).toEqual([]);
  });
});

describe("skipper", () => {
  it("remembers only the most recent songs you chose to play anyway", () => {
    const skipper = createSkipper({
      currentId: () => null,
      isAdPlaying: () => false,
      hasNext: () => true,
      next: () => true,
      onSkipped: vi.fn(),
      onHalted: vi.fn(),
      log,
    });
    skipper.allowOnce("song00000000");
    for (let index = 1; index <= PLAY_ANYWAY_LIMIT; index++) skipper.allowOnce(`song${String(index).padStart(8, "0")}`);
    expect(skipper.isAllowedOnce("song00000000")).toBe(false);
    expect(skipper.isAllowedOnce("song00000001")).toBe(true);
    expect(skipper.isAllowedOnce(`song${String(PLAY_ANYWAY_LIMIT).padStart(8, "0")}`)).toBe(true);
  });
});
