import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HELD_SKIP_RETRY_MS, PREFETCH_AHEAD, QUEUE_SETTLE_MS, aiLabelAddon } from "../src/addons/bundled/ai-label";
import { CHECK_TIMING } from "../src/addons/bundled/ai-label/checker";
import type { AiLabel } from "../src/addons/bundled/ai-label/label";
import { ACTIONS, removeKey } from "../src/addons/bundled/ai-label/settings-ui";
import { SKIP_LIMIT } from "../src/addons/bundled/ai-label/skipper";
import { RepeatMode, type PlayerQueue, type PlayerQueueItem, type VideoDetails } from "../src/shared/addons/sdk";
import { isRecord } from "../src/shared/unknown";
import { fakeAddonContext, makePlayerState, makeVideoDetails } from "./helpers/fake-addon-context";
import { requireValue } from "./helpers/require-value";

type Song = { id: string; artist: string };

const SONGS: Song[] = [
  { id: "songAAAAAA1", artist: "Band" },
  { id: "songBBBBBB1", artist: "Band" },
  { id: "songCCCCCC1", artist: "Band" },
  { id: "songDDDDDD1", artist: "Band" },
  { id: "songEEEEEE1", artist: "Band" },
  { id: "songFFFFFF1", artist: "Band" },
  { id: "songGGGGGG1", artist: "Band" },
  { id: "songHHHHHH1", artist: "Other" },
];

const details = (song: Song): VideoDetails => makeVideoDetails({ id: song.id, title: `Title ${song.id}`, author: song.artist });
const item = (song: Song): PlayerQueueItem => ({
  thumbnails: [],
  title: `Title ${song.id}`,
  author: song.artist,
  duration: "3:00",
  selected: false,
  videoId: song.id,
  counterparts: null,
});
const queueOf = (songs: Song[], selectedItemIndex: number): PlayerQueue => ({
  automixItems: [],
  autoplay: true,
  isGenerating: false,
  isInfinite: false,
  items: songs.map(item),
  repeatMode: RepeatMode.None,
  selectedItemIndex,
});

type Options = {
  settings?: Record<string, unknown>;
  labels?: Record<string, AiLabel>;
  isHeld?: boolean;
  songs?: Song[];
  current?: number | null;
};

function harness(options: Options = {}) {
  const songs = options.songs ?? SONGS;
  const labels = options.labels ?? {};
  const held = new Map<string, (label: AiLabel) => void>();
  const bag = fakeAddonContext({
    manifest: aiLabelAddon.manifest,
    settings: options.settings,
    invokeScript: (name, arg) => {
      if (name !== "check") return Promise.resolve(true);
      const videoId = isRecord(arg) && typeof arg.videoId === "string" ? arg.videoId : "";
      if (!options.isHeld) return Promise.resolve({ kind: "label", label: labels[videoId] ?? "not-ai" });
      return new Promise((resolve) => held.set(videoId, (label) => resolve({ kind: "label", label })));
    },
  });
  const startIndex = options.current === undefined ? 0 : options.current;
  const player: { index: number | null; adPlaying: boolean; queue: PlayerQueue | null } = {
    index: startIndex,
    adPlaying: false,
    queue: startIndex === null ? null : queueOf(songs, startIndex),
  };
  bag.ctx.player.getState = vi.fn(() => {
    const song = player.index === null ? undefined : songs[player.index];
    return makePlayerState({ videoDetails: song ? details(song) : null, adPlaying: player.adPlaying });
  });
  bag.ctx.player.getQueue = vi.fn(() => player.queue);
  bag.ctx.playback.next = vi.fn(() => true);

  const play = (index: number) => {
    player.index = index;
    if (player.queue) player.queue = { ...player.queue, selectedItemIndex: index };
    bag.emitPlayerEvent("trackChanged", { current: details(requireValue(songs[index])), previous: null, playlistId: null });
  };
  const checks = () => bag.captured.invocations.filter((call) => call.name === "check").map((call) => (isRecord(call.arg) ? call.arg.videoId : null));
  const chipCalls = () => bag.captured.invocations.filter((invocation) => invocation.name === "chips").map((invocation) => invocation.arg);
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
  bag.fireLoaded();
  return { ...bag, player, songs, instance, play, checks, chipCalls, lastChips, answer, changeSetting, held };
}

const settle = () => vi.advanceTimersByTimeAsync(20 * CHECK_TIMING.gapMs);
const marked = (...songs: Song[]) => songs.map((song) => ({ videoId: song.id, title: `Title ${song.id}`, artist: song.artist, at: 1 }));
const [first, second, third] = [requireValue(SONGS[0]), requireValue(SONGS[1]), requireValue(SONGS[2])];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("YTMD_TEST", "1");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("AI label addon setup", () => {
  it("ships disabled like the other optional addons and defaults to labels only", () => {
    expect(aiLabelAddon.manifest.defaultEnabled).toBe(false);
    const bag = harness();
    expect(bag.settings.get("mode")).toBe("label");
    expect(bag.settings.get("artistRule")).toBe(false);
    expect(bag.settings.get("useCommunityList")).toBe(true);
    expect(Object.keys(bag.captured.scripts).sort()).toEqual(["check", "chips"]);
    const fields = bag.captured.sections.flatMap((section) => section.fields);
    expect(fields[0]).toMatchObject({ key: "mode", type: "select" });
    expect(fields[1]).toMatchObject({ key: "artistRule", type: "toggle", description: "Treat other songs by a labeled artist as AI." });
    expect(fields[2]).toMatchObject({ key: "useCommunityList", type: "toggle", label: "Use community AI artist list" });
    expect(fields[3]).toMatchObject({ key: ACTIONS.refreshCommunity, type: "button", label: "Community list", buttonText: "Refresh" });
  });
});

describe("AI label addon labels", () => {
  it("marks a labeled song in the player bar, queue and titlebar without skipping it", async () => {
    const bag = harness({ labels: { [first.id]: "ai" } });
    await settle();
    expect(bag.lastChips()).toMatchObject({
      entries: [[first.id, "youtube"]],
      directory: { cachedSongs: [first.id], cachedArtists: [] },
    });
    expect(bag.captured.badges.at(-1)).toEqual({ icon: "info", text: "AI", tooltip: "Labeled as AI by YouTube Music" });
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    expect(bag.ctx.log.info).toHaveBeenCalledWith(`AI label ${first.id} ai`);
  });

  it("shows your own marks with their own tooltip", async () => {
    const bag = harness({ settings: { markedSongs: marked(first) } });
    await settle();
    expect(bag.lastChips()).toMatchObject({
      entries: [[first.id, "you"]],
      directory: { markedSongs: [first.id] },
    });
    expect(bag.captured.badges.at(-1)).toMatchObject({ tooltip: "Marked as AI by you" });
  });

  it("only offers to allow a song YouTube already labels", async () => {
    const bag = harness({ labels: { [first.id]: "ai" } });
    await settle();
    const nowPlaying = requireValue(bag.captured.sections.find((section) => section.title === "Now playing"));
    const keys = nowPlaying.fields.map((field) => field.key);
    expect(keys).toContain(ACTIONS.allowSong);
    expect(keys).not.toContain(ACTIONS.markSong);
    bag.play(7);
    await settle();
    const cleanKeys = requireValue(bag.captured.sections.find((section) => section.title === "Now playing")).fields.map((field) => field.key);
    expect(cleanKeys).toContain(ACTIONS.markSong);
  });

  it("clears the badge when a clean song starts", async () => {
    const bag = harness({ labels: { [first.id]: "ai" } });
    await settle();
    bag.play(1);
    expect(bag.captured.badges.at(-1)).toBeNull();
  });

  it("draws nothing when turned off", async () => {
    const bag = harness({ labels: { [first.id]: "ai" }, settings: { mode: "off" } });
    await settle();
    expect(bag.checks()).toEqual([]);
    expect(bag.lastChips()).toEqual({
      entries: [],
      directory: {
        allowedSongs: [],
        markedSongs: [],
        allowedArtists: [],
        markedArtists: [],
        cachedSongs: [],
        cachedArtists: [],
        communityNames: [],
        communityChannelIds: [],
      },
    });
  });

  it("omits directory on routine playback ticks when unchanged, skips redundant IPC, and resets on reload or mode off", async () => {
    const bag = harness({
      songs: [first, second, third],
      settings: { markedSongs: marked(first, third) },
    });
    await settle();
    const initialCalls = bag.chipCalls().length;
    expect(bag.lastChips()).toMatchObject({
      entries: [
        [first.id, "you"],
        [third.id, "you"],
      ],
      directory: { markedSongs: [first.id, third.id] },
    });

    bag.play(1);
    expect(bag.chipCalls()).toHaveLength(initialCalls);

    bag.player.queue = queueOf([second], 0);
    bag.emitPlayerEvent("queueChanged", { queue: bag.player.queue });
    await vi.advanceTimersByTimeAsync(QUEUE_SETTLE_MS);
    expect(bag.lastChips()).toEqual({ entries: [] });
    expect(bag.lastChips()).not.toHaveProperty("directory");

    bag.changeSetting("artistRule", true);
    expect(bag.lastChips()).toHaveProperty("directory");

    bag.fireLoaded();
    expect(bag.lastChips()).toHaveProperty("directory");

    bag.changeSetting("mode", "off");
    expect(bag.lastChips()).toEqual({
      entries: [],
      directory: {
        allowedSongs: [],
        markedSongs: [],
        allowedArtists: [],
        markedArtists: [],
        cachedSongs: [],
        cachedArtists: [],
        communityNames: [],
        communityChannelIds: [],
      },
    });
  });

  it("includes cachedArtists in directory only when artistRule is enabled", async () => {
    const bag = harness({ labels: { [first.id]: "ai" } });
    await settle();
    expect(bag.lastChips()).toMatchObject({
      directory: { cachedSongs: [first.id], cachedArtists: [] },
    });
    bag.changeSetting("artistRule", true);
    expect(bag.lastChips()).toMatchObject({
      directory: { cachedSongs: [first.id], cachedArtists: ["band"] },
    });
  });

  it("does not resend directory on not-ai background checks, but resends when a check finds ai", async () => {
    const bag = harness({ isHeld: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.chipCalls()).toHaveLength(1);
    expect(bag.lastChips()).toHaveProperty("directory");

    await bag.answer(first.id, "not-ai");
    expect(bag.chipCalls()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    await bag.answer(second.id, "not-ai");
    expect(bag.chipCalls()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    await bag.answer(third.id, "ai");
    expect(bag.chipCalls()).toHaveLength(2);
    expect(bag.lastChips()).toMatchObject({
      entries: [[third.id, "youtube"]],
      directory: { cachedSongs: [third.id] },
    });

    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    await bag.answer(requireValue(SONGS[3]).id, "not-ai");
    expect(bag.chipCalls()).toHaveLength(2);
  });
});

describe("AI label addon checks", () => {
  it("checks only the current song and the next three, one at a time", async () => {
    const bag = harness({ isHeld: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.checks()).toEqual([first.id]);
    await vi.advanceTimersByTimeAsync(10 * CHECK_TIMING.gapMs);
    expect(bag.checks()).toHaveLength(1);
    for (const song of SONGS.slice(0, PREFETCH_AHEAD + 1)) {
      await bag.answer(song.id, "not-ai");
      await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    }
    expect(bag.checks()).toEqual(SONGS.slice(0, PREFETCH_AHEAD + 1).map((song) => song.id));
  });

  it("waits for the queue to settle before checking again", async () => {
    const bag = harness();
    await settle();
    const before = bag.checks().length;
    bag.player.queue = queueOf([...SONGS].reverse(), 0);
    for (let index = 0; index < 5; index++) bag.emitPlayerEvent("queueChanged", { queue: bag.player.queue });
    await vi.advanceTimersByTimeAsync(QUEUE_SETTLE_MS - 1);
    expect(bag.checks()).toHaveLength(before);
    await settle();
    expect(bag.checks().length).toBeGreaterThan(before);
    expect(new Set(bag.checks()).size).toBe(bag.checks().length);
  });

  it("does not check songs your lists already decide", async () => {
    const bag = harness({ settings: { markedSongs: marked(first), allowedArtists: [{ name: "Band", at: 1 }] } });
    await settle();
    expect(bag.checks()).toEqual([]);
  });
});

describe("AI label addon skipping", () => {
  it("skips a marked song once and says which song it was", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    bag.play(1);
    bag.play(1);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    expect(bag.captured.notificationsShown).toHaveLength(1);
    expect(bag.captured.notificationsShown[0]).toMatchObject({
      title: "Skipped an AI song",
      body: `Title ${second.id} by Band. Click to play it anyway. Always allow this artist in Settings > Addons > AI song labels.`,
    });
    expect(bag.captured.sections.map((section) => section.title)).toContain("Last skipped");
  });

  it("waits for an ad to finish before skipping", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    bag.player.adPlaying = true;
    bag.play(1);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    bag.player.adPlaying = false;
    bag.emitPlayerEvent("adStateChanged", { adPlaying: false });
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
  });

  it("keeps a song you allow during the ad that held its skip", async () => {
    const bag = harness({ settings: { mode: "skip" }, labels: { [second.id]: "ai" } });
    await settle();
    bag.player.adPlaying = true;
    bag.play(1);
    requireValue(bag.captured.actionCallbacks[ACTIONS.allowSong])();
    expect(bag.settings.get("allowedSongs")).toMatchObject([{ videoId: second.id }]);
    bag.player.adPlaying = false;
    bag.emitPlayerEvent("adStateChanged", { adPlaying: false });
    await settle();
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
  });

  it("starts a fresh run after skipping is turned off and on again", async () => {
    const bag = harness({ settings: { mode: "skip", markedArtists: [{ name: "Band", at: 1 }] } });
    await settle();
    for (let index = 0; index <= SKIP_LIMIT; index++) bag.play(index);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(SKIP_LIMIT);
    bag.changeSetting("mode", "off");
    bag.changeSetting("mode", "skip");
    bag.play(SKIP_LIMIT + 1);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(SKIP_LIMIT + 1);
  });

  it("stops after a run of AI songs and starts again after a clean one", async () => {
    const bag = harness({ settings: { mode: "skip", markedArtists: [{ name: "Band", at: 1 }] } });
    await settle();
    for (let index = 0; index <= SKIP_LIMIT; index++) bag.play(index);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(SKIP_LIMIT);
    expect(bag.captured.notificationsShown.at(-1)).toMatchObject({ title: "Stopped skipping AI songs" });
    bag.play(SKIP_LIMIT + 1);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(SKIP_LIMIT);
    bag.play(SONGS.length - 1);
    await settle();
    bag.play(0);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(SKIP_LIMIT + 1);
  });

  it("holds when there is nothing to skip to", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(third) }, songs: SONGS.slice(0, 3) });
    await settle();
    bag.play(2);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    expect(bag.ctx.log.info).toHaveBeenCalledWith(expect.stringContaining("nothing to skip to"));
  });

  it("skips a held song once the queue fills in soon after it starts", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(third) }, songs: SONGS.slice(0, 3) });
    await settle();
    bag.play(2);
    bag.player.queue = queueOf(SONGS, 2);
    bag.emitPlayerEvent("queueChanged", { queue: bag.player.queue });
    await vi.advanceTimersByTimeAsync(QUEUE_SETTLE_MS);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
  });

  it("leaves a held song playing if the queue fills in much later", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(third) }, songs: SONGS.slice(0, 3) });
    await settle();
    bag.play(2);
    await vi.advanceTimersByTimeAsync(HELD_SKIP_RETRY_MS);
    bag.player.queue = queueOf(SONGS, 2);
    bag.emitPlayerEvent("queueChanged", { queue: bag.player.queue });
    await vi.advanceTimersByTimeAsync(QUEUE_SETTLE_MS);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
  });

  const clickSkipNotice = (bag: ReturnType<typeof harness>) => {
    const notification: unknown = bag.captured.notificationsShown[0];
    const onClick = isRecord(notification) ? notification.onClick : undefined;
    if (typeof onClick !== "function") throw new Error("the skip notification has no click handler");
    Reflect.apply(onClick, undefined, []);
  };

  it("plays a skipped song on request and leaves it alone afterwards", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    bag.play(1);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    bag.play(2);
    clickSkipNotice(bag);
    expect(bag.ctx.playback.playQueueIndex).toHaveBeenCalledWith(1);
    bag.play(1);
    await settle();
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
  });

  it("allows a skipped song's artist from Now playing the same way as from Last skipped", async () => {
    const allowedNames = (bag: ReturnType<typeof harness>) => {
      const value: unknown = bag.settings.get("allowedArtists");
      return Array.isArray(value) ? value.map((rule: unknown) => (isRecord(rule) ? rule.name : null)) : [];
    };
    const fromNowPlaying = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    fromNowPlaying.play(1);
    clickSkipNotice(fromNowPlaying);
    fromNowPlaying.play(1);
    const nowPlaying = requireValue(fromNowPlaying.captured.sections.find((section) => section.title === "Now playing"));
    expect(nowPlaying.fields.map((field) => field.key)).toContain(ACTIONS.allowArtist);
    requireValue(fromNowPlaying.captured.actionCallbacks[ACTIONS.allowArtist])();

    const fromLastSkipped = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    fromLastSkipped.play(1);
    requireValue(fromLastSkipped.captured.actionCallbacks[ACTIONS.allowSkippedArtist])();

    expect(allowedNames(fromNowPlaying)).toEqual(["Band"]);
    expect(allowedNames(fromNowPlaying)).toEqual(allowedNames(fromLastSkipped));
    expect(fromNowPlaying.settings.get("markedArtists")).toEqual(fromLastSkipped.settings.get("markedArtists"));
  });

  it("ignores a skip notice clicked after the addon is turned off", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    bag.play(1);
    await bag.instance.destroy();
    clickSkipNotice(bag);
    expect(bag.ctx.playback.playQueueIndex).not.toHaveBeenCalled();
    expect(bag.ctx.playback.cueTrack).not.toHaveBeenCalled();
  });

  it("never skips the current song because of a late answer about the previous one", async () => {
    const bag = harness({ settings: { mode: "skip" }, isHeld: true, current: null });
    bag.player.queue = null;
    await vi.advanceTimersByTimeAsync(0);
    bag.player.queue = queueOf(SONGS, 0);
    bag.play(0);
    await vi.advanceTimersByTimeAsync(1000);
    bag.play(1);
    await bag.answer(first.id, "ai");
    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    expect(bag.lastChips()?.entries).toContainEqual([first.id, "youtube"]);
    await bag.answer(second.id, "not-ai");
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
  });

  it("shows whether the skipped artist is allowed and lets you undo it", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    bag.play(1);
    const artistRow = () => requireValue(bag.captured.sections.flatMap((section) => section.fields).find((field) => field.key === ACTIONS.allowSkippedArtist));
    expect(artistRow()).toMatchObject({ label: "Band", description: "Artist", buttonText: "Always allow" });
    requireValue(bag.captured.actionCallbacks[ACTIONS.allowSkippedArtist])();
    expect(artistRow()).toMatchObject({ description: "Artist, always allowed by you", buttonText: "Undo" });
    requireValue(bag.captured.actionCallbacks[ACTIONS.allowSkippedArtist])();
    expect(bag.settings.get("allowedArtists")).toEqual([]);
    expect(artistRow()).toMatchObject({ buttonText: "Always allow" });
  });

  it("cues a skipped song that left the queue", async () => {
    const bag = harness({ settings: { mode: "skip", markedSongs: marked(second) } });
    await settle();
    bag.play(1);
    bag.player.queue = null;
    requireValue(bag.captured.actionCallbacks[ACTIONS.playSkipped])();
    expect(bag.ctx.playback.cueTrack).toHaveBeenCalledWith({ videoId: second.id, playlistId: null, anchor: null });
  });

  it("never skips a song or artist you always allow", async () => {
    const bag = harness({
      labels: { [first.id]: "ai", [second.id]: "ai" },
      settings: { mode: "skip", allowedSongs: marked(first), allowedArtists: [{ name: "band", at: 1 }], markedArtists: [] },
    });
    await settle();
    bag.play(0);
    bag.play(1);
    await settle();
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
  });

  it("treats other songs by a labeled artist as AI only when asked", async () => {
    const bag = harness({ labels: { [first.id]: "ai" } });
    await settle();
    bag.changeSetting("mode", "skip");
    bag.play(1);
    await settle();
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
    bag.changeSetting("artistRule", true);
    bag.play(2);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    expect(bag.captured.notificationsShown).toHaveLength(1);
  });

  it("skips an unchecked song only if the answer comes in the first few seconds", async () => {
    const bag = harness({ settings: { mode: "skip" }, isHeld: true, current: null });
    bag.player.queue = null;
    await vi.advanceTimersByTimeAsync(0);
    bag.player.queue = queueOf(SONGS, 0);
    bag.play(0);
    await vi.advanceTimersByTimeAsync(2000);
    await bag.answer(first.id, "ai");
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(CHECK_TIMING.gapMs);
    bag.play(1);
    await vi.advanceTimersByTimeAsync(7000);
    await bag.answer(second.id, "ai");
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    expect(bag.lastChips()?.entries).toContainEqual([second.id, "youtube"]);
  });
});

describe("AI label addon settings", () => {
  it("marks the playing song from settings, skips it, and removes it again", async () => {
    const bag = harness({ settings: { mode: "skip" } });
    await settle();
    requireValue(bag.captured.actionCallbacks[ACTIONS.markSong])();
    expect(bag.settings.get("markedSongs")).toMatchObject([{ videoId: first.id, artist: "Band" }]);
    expect(bag.ctx.playback.next).toHaveBeenCalledTimes(1);
    const remove = removeKey("markedSongs", first.id);
    expect(bag.captured.sections.flatMap((section) => section.fields).map((field) => field.key)).toContain(remove);
    requireValue(bag.captured.actionCallbacks[remove])();
    expect(bag.settings.get("markedSongs")).toEqual([]);
  });

  it("says no label was found while a song has no answer yet", async () => {
    const bag = harness({ isHeld: true });
    await vi.advanceTimersByTimeAsync(0);
    const fields = bag.captured.sections.flatMap((section) => section.fields);
    expect(fields.find((field) => field.key === ACTIONS.markSong)).toMatchObject({ description: "No label found" });
  });

  it("forgets saved labels on request", async () => {
    const bag = harness({ labels: { [first.id]: "ai" } });
    await settle();
    const fields = bag.captured.sections.flatMap((section) => section.fields);
    expect(fields.find((field) => field.key === ACTIONS.clearLabels)).toMatchObject({
      buttonText: "Clear saved labels",
      description: "Cleared songs get checked again the next time they play.",
    });
    requireValue(bag.captured.actionCallbacks[ACTIONS.clearLabels])();
    await vi.advanceTimersByTimeAsync(0);
    expect(bag.checks().filter((id) => id === first.id)).toHaveLength(2);
  });
});

describe("AI label addon teardown", () => {
  it("removes chips, badge, styles and listeners and stops checking", async () => {
    const bag = harness({ isHeld: true, settings: { mode: "skip", markedSongs: marked(second) } });
    await vi.advanceTimersByTimeAsync(0);
    await bag.instance.destroy();
    expect(bag.unsubscribe.mock.calls.length).toBeGreaterThanOrEqual(10);
    expect(bag.captured.badges.at(-1)).toBeNull();
    expect(bag.captured.cssRemoved).toBe(1);
    expect(bag.lastChips()).toEqual({ disable: true });
    const before = bag.checks().length;
    bag.play(1);
    await bag.answer(first.id, "ai");
    await settle();
    expect(bag.checks()).toHaveLength(before);
    expect(bag.ctx.playback.next).not.toHaveBeenCalled();
  });
});
