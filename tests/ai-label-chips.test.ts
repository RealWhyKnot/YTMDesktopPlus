import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

describe("AI chips page script", () => {
  it("draws a chip on the player bar and the queue row and watches only for added or removed nodes", () => {
    harness.page.document.querySelector("#content")?.remove();
    runPageScript(source, {
      entries: [
        [PLAYING, "youtube"],
        [QUEUED, "you"],
      ],
    });
    expect(harness.chips().sort()).toEqual([PLAYING, QUEUED]);
    expect(harness.watching.size).toBe(2);
    expect(harness.watchOptions.every((options) => options.characterData !== true)).toBe(true);
  });

  it("draws a chip for community AI artist matches with its tooltip", () => {
    runPageScript(source, { entries: [[PLAYING, "community"]] });
    const chip = harness.page.document.querySelector(".ytmd-ai-chip");
    expect(chip?.getAttribute("data-source")).toBe("community");
    expect(chip?.getAttribute("title")).toBe("On a community AI artist list");
    expect(chip?.getAttribute("aria-label")).toBe("On a community AI artist list");
  });

  it("stops watching and removes its chips once no song is flagged", () => {
    runPageScript(source, { entries: [[PLAYING, "youtube"]] });
    expect(harness.watching.size).toBe(3);
    runPageScript(source, { entries: [] });
    expect(harness.watching.size).toBe(0);
    expect(harness.chips()).toEqual([]);
    expect(Reflect.get(harness.page, "__ytmdAiChips")).toBeUndefined();
  });

  it("preserves directory across entries-only updates and clears everything on empty directory or disable", () => {
    harness.contentEl().innerHTML = `<ytmusic-browse-response><ytmusic-two-row-item-renderer>
      <span class="substring-group"><yt-formatted-string class="subtitle">The Velvet Sundown</yt-formatted-string></span>
    </ytmusic-two-row-item-renderer></ytmusic-browse-response>`;
    const card = requireEl(harness.contentEl().querySelector("ytmusic-two-row-item-renderer"), "card");
    Object.assign(card, {
      data: {
        navigationEndpoint: { watchEndpoint: { videoId: "cardSong001" } },
        subtitle: { runs: [artistRun("The Velvet Sundown", AI_CHANNEL)] },
      },
    });

    runPageScript(source, {
      entries: [[PLAYING, "youtube"]],
      directory: emptyDir({ communityNames: ["the velvet sundown"] }),
    });
    expect(card.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");

    runPageScript(source, { entries: [] });
    expect(card.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");

    runPageScript(source, { entries: [], directory: emptyDir() });
    expect(harness.page.document.querySelectorAll(".ytmd-ai-chip")).toHaveLength(0);
    expect(harness.watching.size).toBe(0);
  });

  it("applies exact verdict precedence including allowedSongs, allowedArtists, combined artists, and topic suffix", () => {
    harness.contentEl().innerHTML = `<ytmusic-search-page>
      <ytmusic-responsive-list-item-renderer id="row-allowed-song"><div class="title-column"><yt-formatted-string class="title">T1</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-marked-song"><div class="title-column"><yt-formatted-string class="title">T2</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-allowed-artist"><div class="title-column"><yt-formatted-string class="title">T3</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-combined-allowed"><div class="title-column"><yt-formatted-string class="title">T4</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-partial-allowed"><div class="title-column"><yt-formatted-string class="title">T5</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-topic"><div class="title-column"><yt-formatted-string class="title">T6</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="row-short"><div class="title-column"><yt-formatted-string class="title">T7</yt-formatted-string></div></ytmusic-responsive-list-item-renderer>
    </ytmusic-search-page>`;

    const setRow = (id: string, videoId: string, runs: unknown[]) => {
      const row = requireEl(harness.contentEl().querySelector(`#${id}`), id);
      Object.assign(row, {
        data: {
          playlistItemData: { videoId },
          flexColumns: flexColumns([{ text: id }], runs),
        },
      });
      return row;
    };

    const r1 = setRow("row-allowed-song", "vidAllowed1", [artistRun("Marked Artist", OTHER_CHANNEL)]);
    const r2 = setRow("row-marked-song", "vidMarked01", [artistRun("Allowed Artist", OTHER_CHANNEL)]);
    const r3 = setRow("row-allowed-artist", "vidCached01", [artistRun("Allowed Artist", AI_CHANNEL)]);
    const r4 = setRow("row-combined-allowed", "vidCached02", [artistRun("Alpha", AI_CHANNEL), { text: " & " }, artistRun("Beta", OTHER_CHANNEL)]);
    const r5 = setRow("row-partial-allowed", "vidPartial1", [
      artistRun("Allowed Artist", OTHER_CHANNEL),
      { text: " & " },
      artistRun("Community Synth", OTHER_CHANNEL),
    ]);
    const r6 = setRow("row-topic", "vidTopic001", [{ text: "Community Synth - Topic" }]);
    const r7 = setRow("row-short", "vidShort001", [{ text: "Nova" }]);

    runPageScript(source, {
      entries: [],
      directory: emptyDir({
        allowedSongs: ["vidAllowed1"],
        markedSongs: ["vidAllowed1", "vidMarked01"],
        allowedArtists: ["allowed artist", "alpha & beta"],
        markedArtists: ["marked artist"],
        cachedSongs: ["vidCached01", "vidCached02"],
        cachedArtists: ["allowed artist", "beta"],
        communityNames: ["community synth", "nova"],
        communityChannelIds: [AI_CHANNEL],
      }),
    });

    expect(r1.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(r2.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("you");
    expect(r3.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(r4.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(r5.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(r6.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(r7.querySelector(".ytmd-ai-chip")).toBeNull();
  });

  it("renders Artist page header, Top songs, Albums/Singles/Videos fallback, and isolated Fans might also like cards", () => {
    harness.page.history.replaceState({}, "", `/channel/${AI_CHANNEL}`);
    harness.contentEl().innerHTML = `<ytmusic-browse-response>
      <ytmusic-immersive-header-renderer>
        <h1><yt-formatted-string class="title">Synth Bot</yt-formatted-string></h1>
      </ytmusic-immersive-header-renderer>
      <ytmusic-responsive-list-item-renderer id="top-song">
        <div class="title-column"><yt-formatted-string class="title">Track One</yt-formatted-string><div id="columnar-layout-badges"></div></div>
      </ytmusic-responsive-list-item-renderer>
      <ytmusic-two-row-item-renderer id="album-card">
        <span class="substring-group"><yt-formatted-string class="subtitle">Album • 2025</yt-formatted-string></span>
      </ytmusic-two-row-item-renderer>
      <ytmusic-two-row-item-renderer id="fan-card">
        <span class="substring-group"><yt-formatted-string class="subtitle">Artist</yt-formatted-string></span>
      </ytmusic-two-row-item-renderer>
    </ytmusic-browse-response>`;

    const header = requireEl(harness.contentEl().querySelector("ytmusic-immersive-header-renderer"), "header");
    const topSong = requireEl(harness.contentEl().querySelector("#top-song"), "topSong");
    const albumCard = requireEl(harness.contentEl().querySelector("#album-card"), "albumCard");
    const fanCard = requireEl(harness.contentEl().querySelector("#fan-card"), "fanCard");

    Object.assign(header, { data: { title: { runs: [{ text: "Synth Bot" }] } } });
    Object.assign(topSong, {
      data: {
        playlistItemData: { videoId: "topSong0001" },
        flexColumns: flexColumns([{ text: "Track One" }], [{ text: "1.2M plays" }]),
      },
    });
    Object.assign(albumCard, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint("MPREb_1234", "MUSIC_PAGE_TYPE_ALBUM") },
        subtitle: { runs: [{ text: "Album" }, { text: " • " }, { text: "2025" }] },
      },
    });
    Object.assign(fanCard, {
      data: {
        title: { runs: [{ text: "Human Artist" }] },
        navigationEndpoint: { browseEndpoint: browseEndpoint(OTHER_CHANNEL, "MUSIC_PAGE_TYPE_ARTIST") },
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityChannelIds: [AI_CHANNEL] }),
    });

    const headerChip = header.querySelector("h1 > .ytmd-ai-chip");
    expect(headerChip?.getAttribute("data-source")).toBe("community");
    expect(headerChip?.previousElementSibling.className).toBe("title");

    const topSongChip = topSong.querySelector(".title-column > .ytmd-ai-chip");
    expect(topSongChip?.getAttribute("data-source")).toBe("community");
    expect(topSongChip?.previousElementSibling.className).toBe("title");
    expect(topSongChip?.nextElementSibling.id).toBe("columnar-layout-badges");

    const albumChip = albumCard.querySelector("span.substring-group > .ytmd-ai-chip");
    expect(albumChip?.getAttribute("data-source")).toBe("community");
    expect(albumChip?.nextElementSibling.className).toBe("subtitle");

    expect(fanCard.querySelector(".ytmd-ai-chip")).toBeNull();
  });

  it("renders Album page strapline and tracklist fallback while refusing Playlist and user-channel leakage", () => {
    harness.contentEl().innerHTML = `
      <ytmusic-browse-response id="album-page">
        <ytmusic-responsive-header-renderer>
          <div class="strapline"><yt-formatted-string class="strapline-text">AI Album Band</yt-formatted-string></div>
        </ytmusic-responsive-header-renderer>
        <ytmusic-responsive-list-item-renderer id="album-track">
          <div class="title-column"><yt-formatted-string class="title">Track A</yt-formatted-string></div>
        </ytmusic-responsive-list-item-renderer>
      </ytmusic-browse-response>
      <ytmusic-browse-response id="playlist-page">
        <ytmusic-responsive-header-renderer>
          <div class="strapline"><yt-formatted-string class="strapline-text">Curator</yt-formatted-string></div>
        </ytmusic-responsive-header-renderer>
        <ytmusic-responsive-list-item-renderer id="playlist-track">
          <div class="title-column"><yt-formatted-string class="title">Track B</yt-formatted-string></div>
        </ytmusic-responsive-list-item-renderer>
      </ytmusic-browse-response>`;

    const albumHeader = requireEl(harness.contentEl().querySelector("#album-page ytmusic-responsive-header-renderer"), "albumHeader");
    const albumTrack = requireEl(harness.contentEl().querySelector("#album-track"), "albumTrack");
    const playlistHeader = requireEl(harness.contentEl().querySelector("#playlist-page ytmusic-responsive-header-renderer"), "playlistHeader");
    const playlistTrack = requireEl(harness.contentEl().querySelector("#playlist-track"), "playlistTrack");

    Object.assign(albumHeader, {
      data: {
        subtitle: { runs: [{ text: "Album" }, { text: " • " }, { text: "2025" }] },
        straplineTextOne: { runs: [artistRun("AI Album Band", AI_CHANNEL)] },
      },
    });
    Object.assign(albumTrack, {
      data: {
        playlistItemData: { videoId: "albumTrack1" },
        flexColumns: flexColumns([{ text: "Track A" }], [{ text: "45K plays" }]),
      },
    });
    Object.assign(playlistHeader, {
      data: {
        subtitle: { runs: [{ text: "Playlist" }, { text: " • " }, { text: "2025" }] },
        straplineTextOne: { runs: [artistRun("AI Album Band", AI_CHANNEL, "MUSIC_PAGE_TYPE_USER_CHANNEL")] },
      },
    });
    Object.assign(playlistTrack, {
      data: {
        playlistItemData: { videoId: "playlistTrack1" },
        flexColumns: flexColumns([{ text: "Track B" }], [{ text: "Human Artist" }]),
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ cachedArtists: ["ai album band"], communityChannelIds: [AI_CHANNEL] }),
    });

    const straplineChip = albumHeader.querySelector("div.strapline > .ytmd-ai-chip");
    expect(straplineChip?.getAttribute("data-source")).toBe("artist");
    expect(straplineChip?.previousElementSibling.className).toBe("strapline-text");
    expect(albumTrack.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("artist");

    expect(playlistHeader.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(playlistTrack.querySelector(".ytmd-ai-chip")).toBeNull();
  });

  it("renders Search Top Result, undercards fallback, Artist rows without titleLinks, and skips Playlists/Podcasts/User Channels", () => {
    harness.contentEl().innerHTML = `<ytmusic-search-page>
      <ytmusic-card-shelf-renderer id="top-artist">
        <div class="subtitle-container"><yt-formatted-string class="subtitle">Artist</yt-formatted-string></div>
        <div id="undercards">
          <ytmusic-responsive-list-item-renderer id="undercard-song">
            <div class="title-column"><yt-formatted-string class="title">Undercard Track</yt-formatted-string></div>
          </ytmusic-responsive-list-item-renderer>
        </div>
      </ytmusic-card-shelf-renderer>
      <ytmusic-responsive-list-item-renderer id="search-artist-row">
        <div class="title-column"><yt-formatted-string class="title">The Velvet Sundown</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="search-album-row">
        <div class="title-column"><yt-formatted-string class="title">Synthetic Dawn</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="search-playlist-row">
        <div class="title-column"><yt-formatted-string class="title">Best AI Mix</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
      <ytmusic-responsive-list-item-renderer id="search-user-row">
        <div class="title-column"><yt-formatted-string class="title">The Velvet Sundown</yt-formatted-string></div>
      </ytmusic-responsive-list-item-renderer>
    </ytmusic-search-page>`;

    const topArtist = requireEl(harness.contentEl().querySelector("#top-artist"), "topArtist");
    const undercardSong = requireEl(harness.contentEl().querySelector("#undercard-song"), "undercardSong");
    const artistRow = requireEl(harness.contentEl().querySelector("#search-artist-row"), "artistRow");
    const albumRow = requireEl(harness.contentEl().querySelector("#search-album-row"), "albumRow");
    const playlistRow = requireEl(harness.contentEl().querySelector("#search-playlist-row"), "playlistRow");
    const userRow = requireEl(harness.contentEl().querySelector("#search-user-row"), "userRow");

    Object.assign(topArtist, {
      data: {
        title: { runs: [{ text: "The Velvet Sundown" }] },
        onTap: { browseEndpoint: browseEndpoint(AI_CHANNEL, "MUSIC_PAGE_TYPE_ARTIST") },
      },
    });
    Object.assign(undercardSong, {
      data: {
        playlistItemData: { videoId: "undercard01" },
        flexColumns: flexColumns([{ text: "Undercard Track" }], [{ text: "Song" }, { text: " • " }, { text: "3:12" }]),
      },
    });
    Object.assign(artistRow, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint(AI_CHANNEL, "MUSIC_PAGE_TYPE_ARTIST") },
        flexColumns: flexColumns([{ text: "The Velvet Sundown" }], [{ text: "Artist" }, { text: " • " }, { text: "100K monthly listeners" }]),
      },
    });
    Object.assign(albumRow, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint("MPREb_999", "MUSIC_PAGE_TYPE_ALBUM") },
        flexColumns: flexColumns(
          [{ text: "Synthetic Dawn" }],
          [{ text: "Album" }, { text: " • " }, { text: "The Velvet Sundown" }, { text: " • " }, { text: "2025" }]
        ),
      },
    });
    Object.assign(playlistRow, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint("VLPL123", "MUSIC_PAGE_TYPE_PLAYLIST") },
        flexColumns: flexColumns([{ text: "Best AI Mix" }], [{ text: "Playlist" }, { text: " • " }, { text: "The Velvet Sundown" }]),
      },
    });
    Object.assign(userRow, {
      data: {
        navigationEndpoint: { browseEndpoint: browseEndpoint(AI_CHANNEL, "MUSIC_PAGE_TYPE_USER_CHANNEL") },
        flexColumns: flexColumns([{ text: "The Velvet Sundown" }], [{ text: "Profile" }]),
      },
    });

    runPageScript(source, {
      entries: [],
      directory: emptyDir({ communityNames: ["the velvet sundown"], communityChannelIds: [AI_CHANNEL] }),
    });

    const cardChip = topArtist.querySelector("div.subtitle-container > .ytmd-ai-chip");
    expect(cardChip?.getAttribute("data-source")).toBe("community");
    expect(cardChip?.nextElementSibling.className).toBe("subtitle");
    expect(undercardSong.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(artistRow.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(albumRow.querySelector(".ytmd-ai-chip")?.getAttribute("data-source")).toBe("community");
    expect(playlistRow.querySelector(".ytmd-ai-chip")).toBeNull();
    expect(userRow.querySelector(".ytmd-ai-chip")).toBeNull();
  });

  it("preserves player bar and queue chips when their ancestors are hidden and shown again", () => {
    const layout = requireEl(harness.page.document.querySelector("ytmusic-app-layout"), "layout");
    const bar = requireEl(harness.page.document.querySelector("ytmusic-player-bar"), "bar");
    const queue = requireEl(harness.page.document.querySelector("ytmusic-player-queue"), "queue");

    const queuePanel = harness.page.document.createElement("div");
    queuePanel.id = "queue-panel";
    queuePanel.setAttribute("hidden", "");
    queuePanel.style.display = "none";
    queue.replaceWith(queuePanel);
    queuePanel.appendChild(queue);

    layout.setAttribute("hidden", "");
    if (layout instanceof harness.page.HTMLElement) layout.style.display = "none";

    runPageScript(source, {
      entries: [
        [PLAYING, "youtube"],
        [QUEUED, "you"],
      ],
    });

    const barChip = bar.querySelector(".ytmd-ai-chip");
    const queueChip = queue.querySelector(".ytmd-ai-chip");
    expect(barChip?.getAttribute("data-video-id")).toBe(PLAYING);
    expect(queueChip?.getAttribute("data-video-id")).toBe(QUEUED);

    layout.removeAttribute("hidden");
    if (layout instanceof harness.page.HTMLElement) layout.style.display = "";
    queuePanel.removeAttribute("hidden");
    queuePanel.style.display = "";

    expect(bar.querySelector(".ytmd-ai-chip")).toBe(barChip);
    expect(queue.querySelector(".ytmd-ai-chip")).toBe(queueChip);
    expect(harness.chips().sort()).toEqual([PLAYING, QUEUED]);
  });
});
