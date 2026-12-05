import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AI_CHANNEL,
  OTHER_CHANNEL,
  PLAYING,
  QUEUED,
  artistRun,
  browseEndpoint,
  createChipsHarness,
  emptyDir,
  flexColumns,
  requireEl,
  type ChipsHarness,
} from "./helpers/chips-page";
import { readPageScript, runPageScript } from "./helpers/page-script";

const source = await readPageScript("src/addons/bundled/ai-label/scripts/chips.script.ts");

let harness: ChipsHarness;

beforeEach(() => {
  harness = createChipsHarness();
});

afterEach(() => {
  harness.cleanup(source);
});

describe("AI chips page script views and lifecycle", () => {
  it("ignores hidden sibling routes, isolates stale 0x0 headers, and updates on Polymer recycling and navigation events", async () => {
    harness.contentEl().innerHTML = `
      <ytmusic-browse-response id="hidden-route" hidden>
        <ytmusic-responsive-list-item-renderer id="hidden-row">
          <div class="title-column"><yt-formatted-string class="title">Hidden</yt-formatted-string></div>
        </ytmusic-responsive-list-item-renderer>
      </ytmusic-browse-response>
      <ytmusic-browse-response id="active-route">
        <ytmusic-immersive-header-renderer id="stale-header">
          <h1><yt-formatted-string class="title">Synth Bot</yt-formatted-string></h1>
        </ytmusic-immersive-header-renderer>
        <ytmusic-immersive-header-renderer id="live-header">
          <h1><yt-formatted-string class="title">Human Band</yt-formatted-string></h1>
        </ytmusic-immersive-header-renderer>
        <ytmusic-responsive-list-item-renderer id="recycled-row">
          <div class="title-column"><yt-formatted-string class="title">Item</yt-formatted-string></div>
        </ytmusic-responsive-list-item-renderer>
      </ytmusic-browse-response>`;

    const hiddenRoute = requireEl(harness.contentEl().querySelector("#hidden-route"), "hiddenRoute");
    const hiddenRow = requireEl(harness.contentEl().querySelector("#hidden-row"), "hiddenRow");
    const staleHeader = requireEl(harness.contentEl().querySelector("#stale-header"), "staleHeader");
    const liveHeader = requireEl(harness.contentEl().querySelector("#live-header"), "liveHeader");
    const recycledRow = requireEl(harness.contentEl().querySelector("#recycled-row"), "recycledRow");

    Object.assign(staleHeader, {
      data: { title: { runs: [{ text: "Synth Bot" }] }, subscriptionButton: { subscribeButtonRenderer: { channelId: AI_CHANNEL } } },
      getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0, bottom: 0, right: 0, x: 0, y: 0, toJSON: () => ({}) }),
    });
    Object.assign(liveHeader, {
      data: { title: { runs: [{ text: "Human Band" }] }, subscriptionButton: { subscribeButtonRenderer: { channelId: OTHER_CHANNEL } } },
      getBoundingClientRect: () => ({ width: 800, height: 300, top: 0, left: 0, bottom: 300, right: 800, x: 0, y: 0, toJSON: () => ({}) }),
    });
    Object.assign(hiddenRow, {
      data: {
        playlistItemData: { videoId: "hiddenSong1" },
        flexColumns: flexColumns([{ text: "Hidden" }], [artistRun("Synth Bot", AI_CHANNEL)]),
      },
    });
    Object.assign(recycledRow, {
      data: {
        playlistItemData: { videoId: "recycled001" },
        flexColumns: flexColumns([{ text: "Song" }], [artistRun("Synth Bot", AI_CHANNEL)]),
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ markedArtists: ["synth bot"], communityChannelIds: [AI_CHANNEL] }),
    });

    expect(hiddenRow.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(staleHeader.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(liveHeader.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(recycledRow.querySelector(".ytmd-ai-chip")?.getAttribute("data-video-id")).toBe("recycled001");
    expect(recycledRow.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("you");

    Object.assign(recycledRow, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint(AI_CHANNEL, "MUSIC_PAGE_TYPE_ARTIST") },
        flexColumns: flexColumns([{ text: "Different Community Bot" }], [{ text: "Artist" }]),
      },
    });
    harness.page.dispatchEvent(new harness.page.Event("yt-navigate-finish"));
    await vi.advanceTimersByTimeAsync(20);
    const recycledChip = recycledRow.querySelector(".ytmd-ai-chip");
    expect(recycledChip?.getAttribute("data-source")).toBe("community");
    expect(recycledChip?.hasAttribute("data-video-id")).toBe(false);

    Object.assign(recycledRow, {
      data: {
        playlistItemData: { videoId: "cleanSong01" },
        flexColumns: flexColumns([{ text: "Clean" }], [artistRun("Human Band", OTHER_CHANNEL)]),
      },
    });
    hiddenRoute.removeAttribute("hidden");
    await vi.advanceTimersByTimeAsync(20);
    expect(recycledRow.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(hiddenRow.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("you");

    runPageScript(source, { disable: true });
    expect(harness.page.document.querySelectorAll(".ytmd-ai-chip")).toHaveLength(0);
    expect(harness.watching.size).toBe(0);
  });

  it("renders chips on Search Top Result Artist card and all #undercards rows even when #undercards contains watch links", () => {
    harness.contentEl().innerHTML = `<ytmusic-search-page>
      <ytmusic-card-shelf-renderer id="top-artist">
        <div class="main-card-container">
          <div class="main-card-content-container">
            <yt-formatted-string class="title"><a href="channel/${AI_CHANNEL}">The Velvet Sundown</a></yt-formatted-string>
            <div class="subtitle-container"><yt-formatted-string class="subtitle">Artist</yt-formatted-string></div>
          </div>
          <div id="undercards">
            <ytmusic-responsive-list-item-renderer id="undercard-1">
              <div class="title-column"><yt-formatted-string class="title"><a href="watch?v=undercard01">Dust on the Wind</a></yt-formatted-string></div>
            </ytmusic-responsive-list-item-renderer>
            <ytmusic-responsive-list-item-renderer id="undercard-2">
              <div class="title-column"><yt-formatted-string class="title"><a href="watch?v=undercard02">End the Pain</a></yt-formatted-string></div>
            </ytmusic-responsive-list-item-renderer>
          </div>
        </div>
      </ytmusic-card-shelf-renderer>
    </ytmusic-search-page>`;

    const topArtist = requireEl(harness.contentEl().querySelector("#top-artist"), "topArtist");
    const undercard1 = requireEl(harness.contentEl().querySelector("#undercard-1"), "undercard1");
    const undercard2 = requireEl(harness.contentEl().querySelector("#undercard-2"), "undercard2");

    Object.assign(topArtist, {
      data: {
        title: { runs: [artistRun("The Velvet Sundown", AI_CHANNEL)] },
        onTap: { browseEndpoint: browseEndpoint(AI_CHANNEL, "MUSIC_PAGE_TYPE_ARTIST") },
      },
    });
    Object.assign(undercard1, {
      data: {
        playlistItemData: { videoId: "undercard01" },
        flexColumns: flexColumns([{ text: "Dust on the Wind" }], [{ text: "Song" }, { text: " • " }, { text: "2:54" }]),
      },
    });
    Object.assign(undercard2, {
      data: {
        playlistItemData: { videoId: "undercard02" },
        flexColumns: flexColumns([{ text: "End the Pain" }], [{ text: "Song" }, { text: " • " }, { text: "2:46" }]),
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityNames: ["the velvet sundown"], communityChannelIds: [AI_CHANNEL] }),
    });

    const cardChip = topArtist.querySelector("div.subtitle-container > .ytmd-ai-chip");
    expect(cardChip?.getAttribute("data-source")).toBe("community");
    expect(cardChip?.hasAttribute("data-video-id")).toBe(false);
    expect(undercard1.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(undercard1.querySelector(".ytmd-ai-chip")?.getAttribute("data-video-id")).toBe("undercard01");
    expect(undercard2.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(undercard2.querySelector(".ytmd-ai-chip")?.getAttribute("data-video-id")).toBe("undercard02");
  });

  it("inherits Artist pageContext on year-only Album cards but never on watchEndpoint video cards", () => {
    harness.page.history.replaceState({}, "", `/channel/${AI_CHANNEL}`);
    harness.contentEl().innerHTML = `<ytmusic-browse-response>
      <ytmusic-immersive-header-renderer>
        <h1><yt-formatted-string class="title">The Velvet Sundown</yt-formatted-string></h1>
      </ytmusic-immersive-header-renderer>
      <ytmusic-two-row-item-renderer id="artist-album-year">
        <span class="substring-group"><yt-formatted-string class="subtitle">2025</yt-formatted-string></span>
      </ytmusic-two-row-item-renderer>
      <ytmusic-two-row-item-renderer id="third-party-video">
        <span class="substring-group"><yt-formatted-string class="subtitle">LouisDaneShubert • 78K views</yt-formatted-string></span>
      </ytmusic-two-row-item-renderer>
      <ytmusic-two-row-item-renderer id="views-only-video">
        <span class="substring-group"><yt-formatted-string class="subtitle">12K views</yt-formatted-string></span>
      </ytmusic-two-row-item-renderer>
    </ytmusic-browse-response>`;

    const header = requireEl(harness.contentEl().querySelector("ytmusic-immersive-header-renderer"), "header");
    const albumCard = requireEl(harness.contentEl().querySelector("#artist-album-year"), "albumCard");
    const thirdPartyVideo = requireEl(harness.contentEl().querySelector("#third-party-video"), "thirdPartyVideo");
    const viewsOnlyVideo = requireEl(harness.contentEl().querySelector("#views-only-video"), "viewsOnlyVideo");

    Object.assign(header, {
      data: {
        title: { runs: [{ text: "The Velvet Sundown" }] },
        subscriptionButton: { subscribeButtonRenderer: { channelId: AI_CHANNEL } },
      },
    });
    Object.assign(albumCard, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint("MPREb_RY9FArjSNnL", "MUSIC_PAGE_TYPE_ALBUM") },
        subtitle: { runs: [{ text: "2025" }] },
      },
    });
    Object.assign(thirdPartyVideo, {
      data: {
        navigationEndpoint: { watchEndpoint: { videoId: "parodyVid01" } },
        subtitle: {
          runs: [artistRun("LouisDaneShubert", OTHER_CHANNEL, "MUSIC_PAGE_TYPE_USER_CHANNEL"), { text: " • " }, { text: "78K views" }],
        },
      },
    });
    Object.assign(viewsOnlyVideo, {
      data: {
        navigationEndpoint: { watchEndpoint: { videoId: "plainVid002" } },
        subtitle: { runs: [{ text: "12K views" }] },
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityNames: ["the velvet sundown"], communityChannelIds: [AI_CHANNEL] }),
    });

    expect(albumCard.querySelector("span.substring-group > .ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(thirdPartyVideo.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(viewsOnlyVideo.querySelector(".ytmd-ai-chip")).toBeNull();
  });

  it("removes stale chips inside display: none sections on re-render", async () => {
    harness.contentEl().innerHTML = `<ytmusic-browse-response id="browse-page">
      <ytmusic-section-list-renderer id="artist-section">
        <ytmusic-two-row-item-renderer id="artist-album">
          <span class="substring-group"><yt-formatted-string class="subtitle">The Velvet Sundown • 2025</yt-formatted-string></span>
        </ytmusic-two-row-item-renderer>
      </ytmusic-section-list-renderer>
    </ytmusic-browse-response>`;

    const artistSection = harness.contentEl().querySelector("#artist-section");
    const artistAlbum = requireEl(harness.contentEl().querySelector("#artist-album"), "artistAlbum");
    if (!artistSection || !(artistSection instanceof harness.page.HTMLElement)) throw new Error("Missing elements");

    Object.assign(artistAlbum, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint("MPREb_1234", "MUSIC_PAGE_TYPE_ALBUM") },
        subtitle: { runs: [artistRun("The Velvet Sundown", AI_CHANNEL), { text: " • " }, { text: "2025" }] },
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityChannelIds: [AI_CHANNEL] }),
    });
    expect(artistAlbum.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");

    artistSection.style.display = "none";
    const albumSection = harness.page.document.createElement("ytmusic-section-list-renderer");
    albumSection.id = "album-section";
    albumSection.innerHTML = `<ytmusic-responsive-list-item-renderer id="album-row">
      <div class="title-column"><yt-formatted-string class="title">Dust on the Wind</yt-formatted-string></div>
    </ytmusic-responsive-list-item-renderer>`;
    harness.contentEl().querySelector("#browse-page")?.appendChild(albumSection);
    const albumRow = requireEl(albumSection.querySelector("#album-row"), "albumRow");
    Object.assign(albumRow, {
      data: {
        playlistItemData: { videoId: "albumSong01" },
        flexColumns: flexColumns([{ text: "Dust on the Wind" }], [artistRun("The Velvet Sundown", AI_CHANNEL)]),
      },
    });

    harness.page.dispatchEvent(new harness.page.Event("yt-navigate-finish"));
    await vi.advanceTimersByTimeAsync(20);

    expect(artistSection.querySelectorAll(".ytmd-ai-chip")).toHaveLength(0);
    expect(albumRow.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
  });

  it("skips hidden chip hosts without inserting or scheduling extra rAFs and completes reads before writes", async () => {
    const rafSpy = vi.spyOn(harness.page, "requestAnimationFrame");

    harness.contentEl().innerHTML = `<ytmusic-search-page>
      <ytmusic-responsive-list-item-renderer id="row-hidden-display">
        <div class="title-column" style="display: none"><yt-formatted-string class="title">Hidden Host</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
      <ytmusic-two-row-item-renderer id="card-hidden-attr">
        <span class="substring-group" hidden><yt-formatted-string class="subtitle">The Velvet Sundown</yt-formatted-string></span>
      </ytmusic-two-row-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-visible">
        <div class="title-column"><yt-formatted-string class="title">Visible Host</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
    </ytmusic-search-page>`;

    const hiddenDisplayRow = requireEl(harness.contentEl().querySelector("#row-hidden-display"), "hiddenDisplayRow");
    const hiddenAttrCard = requireEl(harness.contentEl().querySelector("#card-hidden-attr"), "hiddenAttrCard");
    const visibleRow = requireEl(harness.contentEl().querySelector("#row-visible"), "visibleRow");

    Object.assign(hiddenDisplayRow, {
      data: {
        playlistItemData: { videoId: "hiddenHost1" },
        flexColumns: flexColumns([{ text: "Hidden Host" }], [artistRun("The Velvet Sundown", AI_CHANNEL)]),
      },
    });
    Object.assign(hiddenAttrCard, {
      data: {
        navigationEndpoint: { watchEndpoint: { videoId: "hiddenHost2" } },
        subtitle: { runs: [artistRun("The Velvet Sundown", AI_CHANNEL)] },
      },
    });
    Object.assign(visibleRow, {
      data: {
        playlistItemData: { videoId: "visibleHost1" },
        flexColumns: flexColumns([{ text: "Visible Host" }], [artistRun("The Velvet Sundown", AI_CHANNEL)]),
      },
    });

    const events: string[] = [];
    const origGetComputedStyle = harness.page.getComputedStyle.bind(harness.page);
    vi.spyOn(harness.page, "getComputedStyle").mockImplementation((el) => {
      events.push("read");
      return origGetComputedStyle(el);
    });
    const spyHostInsert = (host: ReturnType<typeof harness.page.document.querySelector>, label: string) => {
      const target = requireEl(host, `host for ${label}`);
      const origInsert = target.insertBefore.bind(target);
      return vi.spyOn(target, "insertBefore").mockImplementation((node, child) => {
        events.push(`write:${label}`);
        return origInsert(node, child);
      });
    };
    spyHostInsert(hiddenDisplayRow.querySelector(".title-column"), "hidden-display");
    spyHostInsert(hiddenAttrCard.querySelector(".substring-group"), "hidden-attr");
    spyHostInsert(visibleRow.querySelector(".title-column"), "visible");

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityChannelIds: [AI_CHANNEL] }),
    });
    await vi.advanceTimersByTimeAsync(20);

    expect(hiddenDisplayRow.querySelectorAll(".ytmd-ai-chip")).toHaveLength(0);
    expect(hiddenAttrCard.querySelectorAll(".ytmd-ai-chip")).toHaveLength(0);
    expect(visibleRow.querySelectorAll(".ytmd-ai-chip")).toHaveLength(1);
    expect(rafSpy).not.toHaveBeenCalled();
    expect(events.filter((event) => event.startsWith("write:"))).toEqual(["write:visible"]);

    const firstWrite = events.indexOf("write:visible");
    const lastRead = events.lastIndexOf("read");
    expect(firstWrite).toBeGreaterThan(-1);
    expect(lastRead).toBeLessThan(firstWrite);
  });

  it("ignores self-mutations from chip placement and removal while still reacting to external DOM mutations", async () => {
    const rafSpy = vi.spyOn(harness.page, "requestAnimationFrame");

    harness.contentEl().innerHTML = `<ytmusic-search-page>
      <ytmusic-responsive-list-item-renderer id="row-1">
        <div class="title-column"><yt-formatted-string class="title">Row 1</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
    </ytmusic-search-page>`;
    const row1 = requireEl(harness.contentEl().querySelector("#row-1"), "row1");
    const searchPage = requireEl(harness.contentEl().querySelector("ytmusic-search-page"), "searchPage");

    Object.assign(row1, {
      data: {
        playlistItemData: { videoId: "rowSong0001" },
        flexColumns: flexColumns([{ text: "Row 1" }], [artistRun("The Velvet Sundown", AI_CHANNEL)]),
      },
    });

    runPageScript(source, {
      entries: [[PLAYING, "youtube"]],
      directory: emptyDir({ communityChannelIds: [AI_CHANNEL] }),
    });
    await vi.advanceTimersByTimeAsync(20);
    expect(row1.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(rafSpy).not.toHaveBeenCalled();

    runPageScript(source, {
      entries: [[PLAYING, "youtube"]],
      directory: emptyDir(),
    });
    await vi.advanceTimersByTimeAsync(20);
    expect(row1.querySelectorAll(".ytmd-ai-chip")).toHaveLength(0);
    expect(rafSpy).not.toHaveBeenCalled();

    runPageScript(source, {
      entries: [[PLAYING, "youtube"]],
      directory: emptyDir({ communityChannelIds: [AI_CHANNEL] }),
    });
    await vi.advanceTimersByTimeAsync(20);
    expect(rafSpy).not.toHaveBeenCalled();

    const row2 = harness.page.document.createElement("ytmusic-responsive-list-item-renderer");
    row2.innerHTML = `<div class="title-column"><yt-formatted-string class="title">Row 2</yt-formatted-string></div>`;
    Object.assign(row2, {
      data: {
        playlistItemData: { videoId: "rowSong0002" },
        flexColumns: flexColumns([{ text: "Row 2" }], [artistRun("The Velvet Sundown", AI_CHANNEL)]),
      },
    });
    searchPage.appendChild(row2);
    await vi.advanceTimersByTimeAsync(0);
    expect(rafSpy).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(20);
    expect(row2.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
  });

  it("blocks Playlist/Podcast headers with DOM channel links, unhydrated Profile rows/cards, and user-channel non-English view counts", () => {
    harness.contentEl().innerHTML = `
      <ytmusic-browse-response id="podcast-page">
        <ytmusic-responsive-header-renderer>
          <div class="subtitle">Podcast • 2025</div>
          <div class="strapline"><yt-formatted-string class="strapline-text"><a href="channel/${AI_CHANNEL}">AI Host</a></yt-formatted-string></div>
        </ytmusic-responsive-header-renderer>
      </ytmusic-browse-response>
      <ytmusic-browse-response id="playlist-page">
        <ytmusic-responsive-header-renderer>
          <div class="subtitle">Playlist • 2025</div>
          <div class="strapline"><yt-formatted-string class="strapline-text"><a href="channel/${AI_CHANNEL}">AI Curator</a></yt-formatted-string></div>
        </ytmusic-responsive-header-renderer>
      </ytmusic-browse-response>
      <ytmusic-search-page>
        <ytmusic-card-shelf-renderer id="user-card-shelf">
          <div class="subtitle-container"><yt-formatted-string class="subtitle">AI Uploader • 78K Aufrufe</yt-formatted-string></div>
        </ytmusic-card-shelf-renderer>
        <ytmusic-responsive-list-item-renderer id="unhydrated-profile-row">
          <div class="title-column"><yt-formatted-string class="title"><a href="channel/${AI_CHANNEL}">AI Profile</a></yt-formatted-string></div>
          <div class="secondary-flex-columns">Profile</div>
        </ytmusic-responsive-list-item-renderer>
        <ytmusic-responsive-list-item-renderer id="user-uploader-row">
          <div class="title-column"><yt-formatted-string class="title">Upload Video</yt-formatted-string></div>
          <div class="secondary-flex-columns">AI Uploader • 78K Aufrufe</div>
        </ytmusic-responsive-list-item-renderer>
        <ytmusic-two-row-item-renderer id="unhydrated-profile-card">
          <span class="substring-group"><yt-formatted-string class="subtitle">Profile</yt-formatted-string></span>
        </ytmusic-two-row-item-renderer>
        <ytmusic-two-row-item-renderer id="user-uploader-card">
          <span class="substring-group"><yt-formatted-string class="subtitle">AI Uploader • 78K Aufrufe</yt-formatted-string></span>
        </ytmusic-two-row-item-renderer>
      </ytmusic-search-page>`;

    const podcastHeader = requireEl(harness.contentEl().querySelector("#podcast-page ytmusic-responsive-header-renderer"), "podcastHeader");
    const playlistHeader = requireEl(harness.contentEl().querySelector("#playlist-page ytmusic-responsive-header-renderer"), "playlistHeader");
    const userCardShelf = requireEl(harness.contentEl().querySelector("#user-card-shelf"), "userCardShelf");
    const profileRow = requireEl(harness.contentEl().querySelector("#unhydrated-profile-row"), "profileRow");
    const userRow = requireEl(harness.contentEl().querySelector("#user-uploader-row"), "userRow");
    const profileCard = requireEl(harness.contentEl().querySelector("#unhydrated-profile-card"), "profileCard");
    const userCard = requireEl(harness.contentEl().querySelector("#user-uploader-card"), "userCard");

    Object.assign(podcastHeader, { data: { subtitle: { runs: [{ text: "Podcast • 2025" }] } } });
    Object.assign(playlistHeader, { data: { subtitle: { runs: [{ text: "Playlist • 2025" }] } } });
    Object.assign(userCardShelf, {
      data: {
        onTap: { watchEndpoint: { videoId: "uploadVid01" } },
        subtitle: { runs: [artistRun("AI Uploader", OTHER_CHANNEL, "MUSIC_PAGE_TYPE_USER_CHANNEL"), { text: " • " }, { text: "78K Aufrufe" }] },
      },
    });
    Object.assign(profileRow, {
      data: { flexColumns: flexColumns([{ text: "AI Profile" }], [{ text: "Profile" }]) },
    });
    Object.assign(userRow, {
      data: {
        playlistItemData: { videoId: "uploadVid02" },
        flexColumns: flexColumns(
          [{ text: "Upload Video" }],
          [artistRun("AI Uploader", OTHER_CHANNEL, "MUSIC_PAGE_TYPE_USER_CHANNEL"), { text: " • " }, { text: "78K Aufrufe" }]
        ),
      },
    });
    Object.assign(profileCard, {
      data: {
        navigationEndpoint: { browseEndpoint: { browseId: AI_CHANNEL } },
        subtitle: { runs: [{ text: "Profile" }] },
      },
    });
    Object.assign(userCard, {
      data: {
        navigationEndpoint: { watchEndpoint: { videoId: "uploadVid03" } },
        subtitle: { runs: [artistRun("AI Uploader", OTHER_CHANNEL, "MUSIC_PAGE_TYPE_USER_CHANNEL"), { text: " • " }, { text: "78K Aufrufe" }] },
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({
        communityChannelIds: [AI_CHANNEL],
        communityNames: ["ai uploader", "78k aufrufe", "ai profile"],
      }),
    });

    expect(podcastHeader.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(playlistHeader.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(userCardShelf.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(profileRow.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(userRow.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(profileCard.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(userCard.querySelector(".ytmd-ai-chip")).toBeNull();
  });

  it("reuses active state and existing MutationObservers across consecutive updates", () => {
    runPageScript(source, { entries: [[PLAYING, "youtube"]] });
    const firstState: unknown = Reflect.get(harness.page, "__ytmdAiChips");
    const initialObservers = new Set(harness.watching);
    expect(initialObservers.size).toBe(3);

    runPageScript(source, { entries: [[QUEUED, "youtube"]] });
    expect(Reflect.get(harness.page, "__ytmdAiChips")).toBe(firstState);
    expect(harness.watching.size).toBe(3);
    for (const observer of initialObservers) expect(harness.watching.has(observer)).toBe(true);
    expect(harness.chips()).toEqual([QUEUED]);
  });

  it("skips computed style lookups on hidden subtrees and layout reads for a single visible header", () => {
    harness.contentEl().innerHTML = `
      <ytmusic-browse-response id="hidden-page" style="display: none">
        <ytmusic-responsive-list-item-renderer id="hidden-item">
          <div class="title-column"><yt-formatted-string class="title">Hidden</yt-formatted-string></div>
        </ytmusic-responsive-list-item-renderer>
      </ytmusic-browse-response>
      <ytmusic-browse-response id="single-header-page">
        <ytmusic-immersive-header-renderer id="only-header">
          <h1><yt-formatted-string class="title">The Velvet Sundown</yt-formatted-string></h1>
        </ytmusic-immersive-header-renderer>
      </ytmusic-browse-response>`;

    const hiddenPage = requireEl(harness.contentEl().querySelector("#hidden-page"), "hiddenPage");
    const hiddenItem = requireEl(harness.contentEl().querySelector("#hidden-item"), "hiddenItem");
    const onlyHeader = requireEl(harness.contentEl().querySelector("#only-header"), "onlyHeader");
    Object.assign(onlyHeader, {
      data: { title: { runs: [{ text: "The Velvet Sundown" }] }, subscriptionButton: { subscribeButtonRenderer: { channelId: AI_CHANNEL } } },
    });

    const rectSpy = vi.spyOn(onlyHeader, "getBoundingClientRect");
    const styleSpy = vi.spyOn(harness.page, "getComputedStyle");

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityChannelIds: [AI_CHANNEL] }),
    });

    expect(onlyHeader.querySelector("h1 > .ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(rectSpy).not.toHaveBeenCalled();
    expect(styleSpy.mock.calls.some(([el]) => el === hiddenPage || el === hiddenItem)).toBe(false);
  });
});
