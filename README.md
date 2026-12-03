<p align="center">
  <img src=".github/assets/banner.png" alt="YTMDesktop+" width="100%">
</p>

<p align="center">
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/RealWhyKnot/YTMDesktopPlus/ci.yml?branch=main&label=ci&style=flat-square&labelColor=212121"></a>
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/RealWhyKnot/YTMDesktopPlus?label=release&style=flat-square&labelColor=212121&color=ff0033"></a>
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/releases"><img alt="Downloads" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fytmdesktopplus.com%2Fdownload%2Fbadge.json&style=flat-square&labelColor=212121&color=ff0033"></a>
  <a href="https://ytmdesktopplus.com"><img alt="ytmdesktopplus.com status" src="https://img.shields.io/website?url=https%3A%2F%2Fytmdesktopplus.com%2Fhealth&label=ytmdesktopplus.com&up_message=online&down_message=offline&style=flat-square&labelColor=212121"></a>
  <img alt="Windows, macOS and Linux" src="https://img.shields.io/badge/platform-windows%20%7C%20macos%20%7C%20linux-ff0033?style=flat-square&labelColor=212121">
  <a href="LICENSE"><img alt="License: GPL-3.0-only" src="https://img.shields.io/badge/license-GPL--3.0--only-ff0033?style=flat-square&labelColor=212121"></a>
</p>

<p align="center">
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/releases/latest">Download</a> ·
  <a href="https://ytmdesktopplus.com">Website</a> ·
  <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/issues/new">Report a bug</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href=".github/SECURITY.md">Security</a>
</p>

YTMDesktop+ is a desktop app for YouTube Music (`music.youtube.com`) on Windows, macOS, Linux, and Steam Deck. It adds AI song labels, synced lyrics, crossfades, Listen Along rooms, live themes, Discord presence, Last.fm scrobbling, and desktop controls to YouTube Music. Sign in with your normal YouTube Music account; if you're coming from an older YouTube Music Desktop App install, your settings and login carry over automatically.

![YTMDesktop+](.github/images/readme_main_app.png)

## What you get

### Spot and skip AI music anywhere in YouTube Music

Turn on AI song labels in Settings to tag AI-generated tracks before you even hit play. You'll see a subtle `AI` chip on Home, Explore, Search results, Artist pages, Album tracklists, the player bar, and your queue. It pairs YouTube Music's own AI disclosures with community AI artist lists (Zoundhub, loved.music, and Soul Over AI) and checks upcoming queue tracks in the background. Leave it on label-only mode to see what's in your feed, or turn on auto-skip with "Play anyway" and "Always allow" recovery plus your own allow and mark lists for songs and artists.

### Listen together in synced rooms

Start a Listen Along room from the tray menu and share a link, an 8-letter code, or a Discord presence button. Friends hear your playback in sync inside YTMDesktop+ or through the anonymous web player with nothing to install, and your volume changes won't affect them unless you mute. You can promote listeners so they can change tracks, pause, and seek for the room. Discord presence can start a room automatically (or you can turn automatic rooms off in settings). You pick your own display name when hosting or joining, nothing is pulled from your Google account, and room data is discarded once closed. Turn Listen Along off and the app won't connect to the room server.

### Synced lyrics you can click through

Open the Lyrics tab for large, clean lyrics that follow along line by line as the track plays. Click any line to jump straight to that moment in the song, choose your preferred text size, and fall back to LRCLIB automatically when YouTube Music doesn't have synced timings.

### Smoother audio and nonstop playback

Blend overlaps the end of one track with the start of the next (from 1 to 12 seconds), with an option to crossfade manual skips too. Volume boost pushes your volume slider past 100% up to 500% with an optional peak limiter to stop clipping. You also get a built-in sleep timer right in the player bar, Keep playing when idle to dismiss "Continue watching" prompts, ratio volume, multi-channel speaker fill, continue where you left off, and an optional ad blocker (off by default).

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

Download `darwin-arm64` (Apple Silicon) or `darwin-x64` (Intel), unzip, and drag to Applications. Builds aren't notarized, so allow the app in **System Settings > Privacy & Security** on first launch. If macOS reports it as damaged, run:

```bash
xattr -dr com.apple.quarantine /Applications/YTMDesktopPlus.app
```

### Linux and Steam Deck

- Debian / Ubuntu: `.deb`
- Fedora: `.rpm`
- Steam Deck (Flatpak, uses Flathub): install via Discover or run `flatpak install --user ./YTMDesktopPlus-x86_64.flatpak`
- AppImage (`x86_64` and `aarch64`): mark executable and run. On Ubuntu 24.04 / Debian 13, install the [AppArmor profile](packaging/apparmor/ytmdesktop-plus) with the AppImage placed at `/opt/YTMDesktopPlus`:

```bash
sudo install -D -m 755 YTMDesktopPlus-<version>-<arch>.AppImage /opt/YTMDesktopPlus/YTMDesktopPlus.AppImage
sudo cp packaging/apparmor/ytmdesktop-plus /etc/apparmor.d/ytmdesktop-plus
sudo apparmor_parser -r /etc/apparmor.d/ytmdesktop-plus
```

## Troubleshooting

Beta builds enable debug logging by default; stable builds leave it off.

## Building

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
