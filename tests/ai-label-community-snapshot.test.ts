import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCommunityList, parseLovedMusic, parseSoulOverAi, parseZoundhub } from "../src/addons/bundled/ai-label/community";
import { REMOVED_CHANNEL, VALID_CHANNEL, jsonResponse, makeFeedFetch } from "./helpers/community-feed";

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

describe("community list cache, lifecycle, and snapshots", () => {
  let folder = "";
  const log = { info: vi.fn(), warn: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    folder = mkdtempSync(join(tmpdir(), "ai-label-community-snapshot-"));
    log.info.mockReset();
    log.warn.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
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

  it("tracks monotonic version across load and refresh changes and returns snapshot copies", async () => {
    const file = join(folder, "community-artists.json");
    let artistName = "The Velvet Sundown";
    const { fetcher } = makeFeedFetch({
      zoundhub: () => jsonResponse({ artists: [{ name: artistName, rating: 5 }] }, 200, { ETag: '"zh-1"' }),
      lovedMusic: () => jsonResponse({ artists: [] }),
      soulOverAi: () => jsonResponse([{ removed: false, youtube: VALID_CHANNEL }], 200, { ETag: '"soa-1"' }),
    });

    const community = createCommunityList({ file, log, fetcher, allowNetwork: true });
    expect(community.version).toBe(0);
    expect(community.snapshot()).toEqual({ names: [], channelIds: [] });

    await community.load();
    expect(community.version).toBe(0);

    await community.refresh({ force: true });
    expect(community.version).toBe(1);
    const snap = community.snapshot();
    expect(snap).toEqual({ names: ["the velvet sundown"], channelIds: [VALID_CHANNEL] });
    snap.names.push("mutated");
    expect(community.snapshot().names).toEqual(["the velvet sundown"]);

    await community.refresh({ force: true });
    expect(community.version).toBe(1);

    artistName = "Updated Synth Artist";
    await community.refresh({ force: true });
    expect(community.version).toBe(2);

    const reloaded = createCommunityList({ file, log, allowNetwork: false });
    expect(reloaded.version).toBe(0);
    await reloaded.load();
    expect(reloaded.version).toBe(1);
    expect(reloaded.snapshot()).toEqual({ names: ["updated synth artist"], channelIds: [VALID_CHANNEL] });
  });
});
