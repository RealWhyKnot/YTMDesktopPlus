<p align="center">
  <img src=".github/assets/banner.png" alt="YTMDesktop+" width="100%">
</p>

<p align="center">For Windows, Linux, and Steam Deck.</p>

<p align="center">
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/releases/latest"><img src=".github/assets/download.svg" alt="Download YTMDesktop+"></a>
  <a href="https://ytmdesktopplus.com"><img src=".github/assets/website.svg" alt="YTMDesktop+ website"></a>
  <a href="docs/themes.md"><img src=".github/assets/themes.svg" alt="Themes guide"></a>
</p>

<p align="center">
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/RealWhyKnot/YTMDesktopPlus?label=&amp;style=flat&amp;labelColor=202024&amp;color=ba2143"></a>
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/releases"><img alt="Downloads" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fytmdesktopplus.com%2Fdownload%2Fbadge.json&amp;style=flat&amp;labelColor=202024&amp;color=4b484f"></a>
  <a href="https://ytmdesktopplus.com"><img alt="ytmdesktopplus.com status" src="https://img.shields.io/website?url=https%3A%2F%2Fytmdesktopplus.com%2Fhealth&amp;label=site&amp;up_message=online&amp;down_message=offline&amp;style=flat&amp;labelColor=202024&amp;up_color=16705a&amp;down_color=af2842"></a>
</p>

YTMDesktop+ adds synced lyrics, crossfades, Listen Along rooms, and AI song labels to YouTube Music. You can also change themes, share what you’re playing on Discord, and scrobble to Last.fm.

Sign in with your usual YouTube Music account. If you already use YouTube Music Desktop App, your settings and login carry over automatically.

![YTMDesktop+ player](.github/images/readme_main_app.png)

## What you get

### Spot and skip AI music anywhere in YouTube Music

Turn on **AI song labels** in **Settings** to tag AI-generated tracks before you even hit play. You'll see a subtle `AI` chip on Home, Explore, Search results, Artist pages, Album tracklists, the player bar, and your queue. It pairs YouTube Music's own AI disclosures with community AI artist lists (Zoundhub, loved.music, and Soul Over AI) and checks upcoming queue tracks in the background.

Choose **label-only** to see the tags without changing playback. If you turn on **auto-skip**, use **Play anyway** or **Always allow** to override a skip. You can also keep your own lists of songs and artists to allow or mark.

### Listen together in synced rooms

Start a **Listen Along** room from the tray menu. Share a link, an eight-letter code, or a button on your Discord profile.

Friends hear your playback in sync inside YTMDesktop+ or through the anonymous web player with nothing to install, and your volume changes won't affect them unless you mute. You can promote listeners so they can change tracks, pause, and seek for the room. Discord presence can start a room automatically (or you can turn automatic rooms off in settings).

You pick your own display name. The room doesn't use your Google account details, and its data disappears when it closes. Turn **Listen Along** off to stop the app from connecting to the room server.

### Synced lyrics you can click through

Open the **Lyrics** tab for large, clean lyrics that follow along line by line as the track plays. Click any line to jump straight to that moment in the song, choose your preferred text size, and fall back to LRCLIB automatically when YouTube Music doesn't have synced timings.

### Smoother audio and nonstop playback

**Blend** overlaps the end of one track with the start of the next (from 1 to 12 seconds), with an option to crossfade manual skips too.

**Volume boost** pushes your volume slider past 100% up to 500% with an optional peak limiter to stop clipping. You also get a built-in sleep timer right in the player bar, Keep playing when idle to dismiss "Continue watching" prompts, ratio volume, multi-channel speaker fill, continue where you left off, and an optional ad blocker (off by default).

### Live themes and addons

Switch between 16 bundled [themes](docs/themes.md) live without restarting, tweak colors or create your own, and import or export them as `.zip` files. The [addon system](docs/addons.md) supports live-reloading custom CSS, page scripts, and full addons. AI song labels, Synced lyrics, Blend, Volume boost, Phone playback, and Listen Along all ship as bundled addons you can toggle individually.

### Built for your desktop

- Discord Rich Presence with high-res album art, one-click Listen Along invites, and an option to hide presence while paused
- Phone playback mirroring into the desktop player bar, titlebar, and Discord presence when desktop playback is idle
- Last.fm scrobbling with Now Playing updates, a configurable scrobble threshold, offline scrobble queueing, and locally encrypted credentials
- Media keys, global keyboard shortcuts, system tray playback controls, song change notifications, Windows taskbar progress and thumbnail buttons, page zoom (30% to 300%), and `ytmdplus://` deep links
- Local REST and WebSocket companion server on port `9863` for external scripts and remote controls behind a one-time authorization prompt

## Install

Download from the [latest release](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/latest), or grab nightly betas from [Releases](https://github.com/RealWhyKnot/YTMDesktopPlus/releases).

### Windows

Run `YTMDesktopPlus-<version>.Setup.exe`. Auto-updates prompt on first launch and track whichever channel you installed (changeable between Stable and Beta in settings).

### macOS

macOS isn't supported. GitHub Actions macOS runner capacity limits stop us from building and testing releases reliably, so prebuilt installers are only available for Windows and Linux.

### Linux and Steam Deck

| System               | Package                                   |
| -------------------- | ----------------------------------------- |
| Debian or Ubuntu     | `.deb`                                    |
| Fedora               | `.rpm`                                    |
| Steam Deck           | Flatpak via Discover or the command below |
| Portable Linux build | AppImage for `x86_64` or `aarch64`        |

On **Steam Deck**, install from Flathub in Discover or run this command with the downloaded Flatpak.

```bash
flatpak install --user ./YTMDesktopPlus-x86_64.flatpak
```

**AppImage** users need to mark the file as executable.

<details>
<summary>Ubuntu 24.04 and Debian 13 · Install the AppArmor profile</summary>

Install the [AppArmor profile](packaging/apparmor/ytmdesktop-plus) with the AppImage at `/opt/YTMDesktopPlus`.

```bash
sudo install -D -m 755 YTMDesktopPlus-<version>-<arch>.AppImage /opt/YTMDesktopPlus/YTMDesktopPlus.AppImage
sudo cp packaging/apparmor/ytmdesktop-plus /etc/apparmor.d/ytmdesktop-plus
sudo apparmor_parser -r /etc/apparmor.d/ytmdesktop-plus
```

</details>

## Troubleshooting

Beta builds enable debug logging by default. Stable builds leave it off.

[Report a bug](https://github.com/RealWhyKnot/YTMDesktopPlus/issues/new) · [Changelog](CHANGELOG.md) · [Security](.github/SECURITY.md)

## Building

<a href="https://github.com/RealWhyKnot/YTMDesktopPlus/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/RealWhyKnot/YTMDesktopPlus/ci.yml?branch=main&amp;label=build&amp;style=flat&amp;labelColor=202024"></a>

Requires Git and Node.js 22.18+ (or 23.6+ on Node 23).

```bash
git clone https://github.com/RealWhyKnot/YTMDesktopPlus.git
cd YTMDesktopPlus
corepack enable
yarn install
yarn start
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for PR checks and building installers.

## License

GPL-3.0-only. See [LICENSE](LICENSE).

Forked from [ytmdesktop](https://github.com/ytmdesktop/ytmdesktop) (GPL-3.0) in August 2026. Not affiliated with Google or YouTube.
