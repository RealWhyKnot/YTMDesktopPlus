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

A desktop wrapper for YouTube Music (`music.youtube.com`) with media keys, Discord presence, Last.fm scrobbling, live themes and addons, and synced Listen Along rooms. Sign in with your normal YouTube Music account; settings and sign-in carry over automatically from an older YouTube Music Desktop App install.

![YTMDesktop+](.github/images/readme_main_app.png)

## What it adds

- Media keys and global shortcuts
- Discord Rich Presence with song artwork and a one-click Listen Along invite button
- Last.fm scrobbling and song change notifications
- Volume boost above 100% with a peak limiter
- Optional ad blocking (off by default)
- Phone playback mirroring in the player bar and Discord presence when desktop is idle
- 16 bundled [themes](docs/themes.md) that restyle the app and player live without restarting
- [Addons](docs/addons.md) for custom CSS, page scripts, and features (Custom CSS and Listen Along are built as addons)
- Local REST and WebSocket companion server on port `9863` for remote control (one-time authorization)

## Listen Along rooms

Start a room from the tray menu and share the link, Discord button, or 8-letter code. Friends hear your playback in sync (either in the app or via the anonymous web player, where your volume doesn't affect them unless you mute). You can promote listeners so they can change tracks, pause, and seek for the room.

Discord presence starts a room automatically and notifies you (you can turn automatic rooms off in settings). You pick your own display name when hosting or joining; nothing is pulled from your Google account, and room data is discarded once closed. With Listen Along disabled, the app doesn't connect to the room server.

## Install

Download from the [latest release](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/latest), or grab nightly betas from [Releases](https://github.com/RealWhyKnot/YTMDesktopPlus/releases).

### Windows

Run `YTMDesktopPlus-<version>.Setup.exe`. Auto-updates prompt on first launch and track whichever channel you installed (changeable in settings).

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
