# Changelog

## Unreleased

- perf: stop hidden themes at startup
- docs: explain playhead timing
- docs: update the theme guide
- feat: preview photos in Themes
- feat: animate photos with playback
- perf: reuse compiled theme styles
- fix: run Deck downloads directly
- build: load Vite configs as modules

## [v2027.102.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2027.102.0-beta) - 2027-01-02

- perf: emit ascii bundles and lazy log builtins
- perf: compact ai-label and throttle hidden view
- perf: cache compiled themes on disk
- perf: remove Vue from main window shell
- perf: cut boot memory and idle wakeups
- perf: raise cache sizes and preconnect CDN origins
- perf: skip hidden taskbar progress updates
- perf: unhook ad-prune JSON.parse when disabled
- perf: coalesce lyrics ResizeObserver onto rAF
- perf: flush ai-label chips post-paint and coalesce bursts
- perf: scope selection rule and extend content-visibility

## [v2027.101.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2027.101.0) - 2027-01-01

- Stable build of v2027.101.0-beta.

## [v2027.101.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2027.101.0-beta) - 2027-01-01

- chore(deps): resolve dependabot alerts
- fix: restore icon button labels and addon targets
- perf: cut integration and audio overhead
- perf: cut bundled addon hot-path overhead
- perf: speed up themes and ytmview hooks
- perf: shrink renderer assets and ipc churn
- perf: speed up startup and config store
- feat: update about tab and local version
- perf: speed up history rows and themes
- perf: cut ad-prune json parse overhead
- perf: speed up ai-label rules and chips
- perf: improve responsiveness under load
- perf: speed up history tab rendering
- fix: stop lyrics pulling up other tabs
- fix: block discord presence under debug

## [v2026.1230.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1230.0-beta) - 2026-12-30

- feat: add support link on about tab
- chore: add github funding config

## [v2026.1229.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1229.0-beta) - 2026-12-29

- feat: add smooth listen-along rate sync
- docs: link terms and privacy policy

## [v2026.1226.2](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1226.2) - 2026-12-26

- fix: release builds with Forge 8
- fix: lock the AppImage patch
- perf: lighten animated themes
- chore: upgrade desktop dependencies

## [v2026.1225.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1225.0) - 2026-12-25

- fix: patch domutils and selector parser

## [v2026.1224.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1224.1-beta) - 2026-12-24

- revert: restore desktop themes

## [v2026.1224.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1224.0-beta) - 2026-12-24

- feat: animate themes with playback
- ci: check main.log and idle CPU in smoke test
- perf: idle paused audio and minimized views
- perf: start room capture only with listeners
- perf: keep theme motion on GPU compositor

## [v2026.1222.1](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1222.1) - 2026-12-22

- fix: remove 3D theme backgrounds

## [v2026.1222.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1222.0) - 2026-12-22

- perf: fix 3D theme frame pacing and CPU overhead
- feat: add 2D and 3D backgrounds
- feat: add 3D playhead theme scenes
- chore(deps): fix build tooling alerts

## [v2026.1222.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1222.0-beta) - 2026-12-22

- perf: move only the theme layer on screen
- fix: skip unreadable listen along updates
- fix: start with defaults when settings are damaged
- fix: hold links and commands until the page loads
- fix: apply the saved zoom at launch
- fix: recover from page crashes and failed loads
- perf: stop drawing while in the tray
- fix: keep the current song through shutdown
- fix: keep windows on active displays
- docs: fix the README status badges

## [v2026.1221.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1221.0) - 2026-12-21

- feat: bring out motion during playback
- fix: follow the song clock in lyrics
- feat: add a seasonal theme
- feat: draw themes behind the music
- feat: redraw all 16 bundled themes

## [v2026.1216.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1216.0-beta) - 2026-12-18

- fix: resolve shellcheck warnings
- perf: pause upload with zero listeners
- chore(deps): resolve build tooling alerts
- chore(deps): upgrade vitest to 4.1.12
- chore(deps): upgrade vite to 6.4.6
- chore(deps): refresh transitive lockfile
- chore(deps): refresh vulnerable lockfile entries
- chore: drop references to removed CI

## [v2026.1214.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1214.0-beta) - 2026-12-14

- perf: inline settings and room icons
- perf: speed up startup and runtime loops
- perf: lazy-load themes and zip codecs
- perf: narrow ad-blocker filter rules
- perf: replace fastify companion server
- perf: replace conf with zero-ajv store
- perf: lighten renderer icons and scripts
- perf: trim hidden view and boot overhead
- perf: offload adblock and list builders
- perf: lazy-load relay and bundled addons
- perf: route main fetches through net.fetch
- perf: lazy-load companion server runtime

## [v2026.1213.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1213.1-beta) - 2026-12-13

- fix: strip build stamps from release changelogs

## [v2026.1213.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1213.0) - 2026-12-13

- chore: move tests and lint tooling out of repo
- perf: skip redundant style queries in page scripts
- perf: defer inactive theme font reads
- fix: bound notification fetches and server restarts
- fix: stage ad-blocker cache and css migration writes
- fix: clear timers and guard view bounds on quit
- feat: rebuild desktop themes
- feat: refresh desktop themes
- docs: style the player links
- docs: put the record on the README

## [v2026.1206.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1206.0-beta) - 2026-12-06

- perf: tune Electron, lazy-load integrations, fix bugs
- chore(deps): upgrade dependencies and fix ws advisory
- chore(hooks): run repo checks in husky and sync lint
- ci(release): drop duplicate CI checks and sync lint config
- chore(lint): sync shared lint baseline and fix PS-8
- ci: drop macOS builds due to GitHub runner capacity
- fix(ci): grant release smoke jobs draft release access

## [v2026.1203.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1203.0) - 2026-12-03

- docs: highlight AI song labels and features in README
- feat: show AI chips across YouTube Music pages
- docs: remove unused third-party notices file
- docs: rewrite README for clarity
- docs: add third-party notices for AI artist lists
- fix: spell out community list names and clean temp saves
- fix: harden community AI artist list matching and skipping
- feat: add community AI artist list to AI label addon
- style: shorten skip notice body
- chore(lint): add repo_checks.sh and harden workflows
- style: name AI label log arguments in full
- fix: recover install-local leftovers before picking app
- fix: package before stopping client in install-local
- fix: show plain state in AI label settings rows
- feat: point the AI skip notice at the artist allow
- fix: hide Mark as AI on songs YouTube labels as AI
- fix: honor an allow pressed during an ad before skipping
- refactor: drop unreachable AI label checker guard
- refactor: reuse shared isRecord in AI label parser
- test: cover skip reset when AI label mode turns off
- refactor: spell out short names in AI label code
- fix: shorten the AI label reason text
- test: expect four template addon settings fields
- test: pin harness skips to fixture tracks
- test: hold notifications in hidden test runs
- fix: make AI label checks anonymous and fail open
- chore: log why a companion authorization ended
- test: write harness runs under out/ as CommonJS
- test: wait for the YTM view before harness commands
- fix: limit hidden window creation to test runs
- feat: add AI song label addon
- fix: create app windows hidden
- chore: remove issue and pull request templates
- ci: run husky shell check natively on Windows
- docs: update README and contributing guide
- ci: publish .sha256 files with release assets
- test: raise vitest timeouts for loaded machines
- build: only check tracked files with prettier
- build(deps): update stylelint to 18
- chore: refresh the shared lint files
- build(deps): update typescript to 6.0.3
- ci: keep Dependabot off the patched appimage maker
- build(deps): update @fastify/rate-limit to 11.2.2
- chore: keep .shellcheckrc on LF
- build(deps): update electron 44 and minor releases
- chore: refresh the shared lint files
- ci: draft releases until the notes are attached

## [v2026.1104.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1104.0-beta) - 2026-11-04

- fix(linux): build rpms with rpm 6
- fix(settings): repair settings saved by older builds
- fix(ipc): check every field of queue payloads
- fix(updates): skip updates in test clients
- ci: stop the release jobs downloading their own assets
- style: apply the shared code style across the repo
- docs: count only installer downloads in the badge
- fix(window): respect the start minimized setting
- feat(lyrics): highlight lyrics as they're sung
- test(harness): keep test windows off screen
- test(logging): check the queue without racing the write
- ci: find the macOS app without parsing ls
- ci: move checks onto the shared workflows
- fix(last-fm): scrobble on time actually played
- fix(rooms): harden listen along and the room window
- fix(addons): time out slow addons and harden theme CSS
- docs: add a downloads badge to the README
- docs: add a README banner, badges, issue templates, SECURITY.md and CONTRIBUTING.md

## [v2026.1015.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1015.0-beta) - 2026-10-15

- fix(rooms): log the close code, reason and socket error when a room or audio connection drops

## [v2026.1011.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.1011.0-beta) - 2026-10-11

- ci(release): upload each leg's files with gh, one at a time, and keep what landed
- ci(release): judge a leg's publish by what reached the release
- ci(release): retry a leg's publish after clearing its assets
- fix(rooms): let the edge pick a node once the room's own node is down for 30s
- fix(rooms): drop the old room's people when the relay hands back a new one
- fix(rooms): drop a pending room regrow once a room is back up
- fix(sdk): emit the addon declarations without loading every @types package
- fix(rooms): keep a hosted room through relay reconnects and regrow it when it fails
- test(themes): match the reworded no-network line in the themes guide
- docs: rewrite the addon and theme guides and drop the README's upstream branch link
- feat(main): tag main thread stalls with nearby display, device and power events
- fix(ytmview): pin YouTube Music's wiz miniplayer experiment off
- fix(blend): stop re-arming a shadow segment URL that already failed
- fix(main): stop the YTM permission handlers throwing after the main window closes
- feat(steamdeck): provision apt-based distros and preinstall the flatpak SDK

## [v2026.929.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.929.0-beta) - 2026-09-29

## [v2026.928.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.928.0-beta) - 2026-09-28

- build(deps): give the appimage maker's mksquashfs version check 60s instead of 3s
- test(harness): retry changeVideo in the playback scenario and poll state within its rate limit
- fix(test-seams): block watch history writes from test clients
- fix(test-seams): keep test clients away from discord, the ytmdplus handler and login items
- test(harness): let the app pick its own cdp and inspector ports
- test(harness): limit the process sweep to this checkout's harness runs
- test(harness): ignore binary audio frames in the auto-room listener
- build(deps): declare atomically and dot-prop, which the config store imports directly
- refactor(ipc): register the memory store subscribe channel with the store bridge
- perf(main): declare the package commonjs so node skips module format detection
- perf(tray): create the tray after the main window first shows
- perf(main): coalesce ytm view bounds updates while the window resizes
- perf(ytmview): update the player bar buttons only when the queue or toggle states change
- perf(memory-store): send only the changed key to windows
- fix(rooms): stop the audio uplink process once hosting ends
- fix(rooms): log a fatal uplink process error instead of throwing it in main
- perf(rooms): send room audio to the relay from a utility process
- fix(rooms): gate ad audio in the page and close the pause gate only on an explicit pause
- test(harness): block main for 3s while a room streams and check batches keep arriving
- test(harness): check settings survive quit and a revoked companion token is refused
- fix(store): finish a config write in flight before quitting
- perf(companion): decrypt auth tokens once per stored token list
- perf(logging): queue log file writes, writing synchronously on crash and quit
- perf(main): set the login item once per launch and when start on boot changes
- perf(settings): save a settings batch or window state in one config write
- perf(store): write config changes off the main thread
- perf(store): copy only the requested value on a keyed config read
- test(harness): declare the page globals the first-skip scenario reads
- feat(main): name the work that overlapped each main thread stall
- test(harness): add a first-skip scenario and a runner that repeats it without the app
- fix(store): backfill addon states and settings a stored config lacks
- test(harness): check a late remote next starts the next track from 0
- fix(ytmview): send remote next through the player bar's Next button
- fix(store): stop config migrations from erasing default sections
- fix(logging): ignore preload bootstrap errors from blank initial documents
- test(harness): retry the first play and check a muted host keeps streaming
- fix(blend): overlap with the song that is ending and advance without restarting it
- perf(rooms): capture room audio on the audio thread and encode it outside the page
- perf(ytmview): send player state only when it changes, and the queue in compact form
- fix(player): survive unreadable queue entries when detecting queue changes
- feat(main): log when the main thread stays blocked
- perf(store): serve config reads from memory instead of rereading the file
- perf(taskbar): touch the thumbnail buttons and progress bar only when they change
- fix(rooms): queue captured audio through page stalls instead of dropping it
- fix(rooms): keep streaming to listeners while the host is muted
- ci: let corepack replace the runner's global yarn shim
- build: run the toolchain on node 26
- fix(rooms): keep the leave button inside the listen along window

## [v2026.919.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.919.1-beta) - 2026-09-19

- fix(rooms): report a capture encode failure instead of going quiet
- fix(rooms): let a room link be acted on while already in a room
- fix(rooms): count the people listening in a browser
- feat(rooms)!: point the Listen Along button at the room

## [v2026.919.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.919.0-beta) - 2026-09-19

- fix(release): credit authors by profile link instead of a mention

## [v2026.918.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.918.0) - 2026-09-18

- test(harness): check blend cuts and blends a skip live
- feat(blend): add a blend skips toggle, off by default
- test(harness): audit player-bar geometry across bundled themes
- fix(themes): stop pitch repositioning the slider knob

## [v2026.915.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.915.0-beta) - 2026-09-15

- fix(ytmview): guard rating and playlist scripts against a null player response during preroll ads
- fix(ytmview): skip the resume video data send while a preroll ad nulls the player response

## [v2026.914.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.914.0) - 2026-09-14

- fix(tools): copy the whole packaged dir so asar integrity fuses accept it
- feat(tools): script to install the working tree into the local client
- fix(themes): repaint the light-scheme text YouTube hardcodes
- fix(themes): loop ambient effects and layer them above every page
- test(harness): add ytm-contrast-audit scenario

## [v2026.914.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.914.0-beta) - 2026-09-14

- feat(addons): manifest warnings on cards, wider dev reload, panel example
- feat(themes): per-theme warnings, rescan, scaffold and dev live reload
- feat(themes): bundle eight new themes with their own motion
- feat(themes): add motion tokens and full light-scheme coverage
- test(harness): sample popup and list item surfaces in the theme probe
- ci: enforce conventional commit subjects on push and locally
- ci(nightly): gate betas on functional changes

## [v2026.911.1](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.911.1) - 2026-09-11

- Stable build of v2026.911.1-beta.

## [v2026.911.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.911.1-beta) - 2026-09-11

- test(harness): measure how YouTube Music paints itself
- fix(themes): repaint YouTube Music through its own tokens

## [v2026.911.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.911.0-beta) - 2026-09-11

- fix(linux): attach the apparmor profile to the real appimage binary
- fix(blend): stand down when the shadow loaded but never started playing
- feat(addons)!: replace the dj addon with blend
- fix(rooms): clear the capture flag even when teardown fails
- fix(rooms): tear the audio capture down when a room fails for good
- feat(addons): let addons follow the active theme
- feat(themes): add themes, with eight bundled
- refactor(renderer): move the palette into a shared token layer
- feat(playback): report player response ad keys the ad blocker does not know
- feat(test-harness): measure runtime memory and build size
- fix(test-harness): mute audio by default and stop seeding stale logs
- fix(last-fm): guard scrobble prep against an absent queue
- docs(readme): shorten setup and feature descriptions
- fix(flatpak): let the sandbox own the mpris bus name
- docs(readme): rewrite
- ci: move actions off the deprecated node 20 runtime
- fix(linux): defer the update check until the app is ready
- feat(linux): report newer releases instead of staying silent
- feat(linux): add appimage target and close flatpak sandbox gaps
- chore(deps): move to electron 44 and current releases
- fix(ytmview): resolve the player api by discovery instead of a pinned name

## [v2026.909.1](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.909.1) - 2026-09-09

- fix(ytmview): restore playerApi from the async resolvePlayerApi
- ci: allow the changelog append to be dispatched manually
- ci: use the shared changelog-append workflow and a tag-based release input
- ci: use the shared workflows for wiki sync, version guard and dependabot merges

## [v2026.825.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.825.0-beta) - 2026-08-25

- tools(steamdeck): run the packaged flatpak on an arch wsl distro
- build(flatpak): stamp the version and arch onto the bundle name
- fix(volume-ratio): stop the enable script wrapping its own volume descriptor
- fix(integrations): re-inject nonstop and volume ratio into every document the view loads
- feat(playback): block ads in the player response instead of only their telemetry

## [v2026.820.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.820.0-beta) - 2026-08-20

- fix(main): quit on native window close instead of lingering headless
- fix(flatpak): install the icon into hicolor and ship appstream metadata
- fix(discord): find the ipc socket a flatpak discord opens

## [v2026.815.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.815.0-beta) - 2026-08-15

- test(harness): drive dj-automix from a real radio queue on the track clock
- fix(dj): keep the blend alive through the pause that advancing causes
- feat(dj): shape the blend into the queue's next track instead of choosing it
- fix(dj): time the blend off the track length instead of the media element
- feat(dj): report what each transition decided and recover from a wedged one
- fix(ytmview): serve script invokes before player state starts flowing

## [v2026.813.2-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.813.2-beta) - 2026-08-13

- ci(release): clear a leg's stale assets before publishing so re-runs are safe
- ci(release): smoke test the published flatpak before attaching notes
- feat(logging): record whether the music page loaded in the log
- ci: judge the windows install smoke by process age, not first pid
- ci: smoke test the flatpak, windows, and macos installs
- feat(linux): ship a flatpak bundle for SteamOS and other immutable distros
- fix(dj): keep recently played tracks in the library pool, priced by recency

## [v2026.813.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.813.1-beta) - 2026-08-13

- feat(addons): dj tempo-matches blends and mixes in library tracks
- feat(addons): dj learns tracks and picks the next one to mix
- feat(addons): windows can open hidden for background work
- feat(addons): dj addon with overlapping crossfade between tracks
- test(harness): hard-mute app audio in test runs
- test(harness): add dj stream and queue probe scenarios

## [v2026.813.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.813.0-beta) - 2026-08-13

- refactor: share powershell self-test preamble
- refactor: move shared scenario fixtures into harness lib
- test: manage temp dirs with shared helper
- test: reuse shared player state factories
- refactor: group window and store ipc into domain modules
- refactor: route event emitter errors through electron-log
- refactor: normalize settings store access pattern
- refactor: make integration script provider optional
- refactor: extract integration lifecycle table
- refactor: extract tray and taskbar setup
- refactor: table driven global shortcut registration
- refactor: extract deep link routing
- refactor: unify store change broadcasts
- refactor: extract config store creation and migrations
- refactor: extract shared app window factory
- refactor: consolidate ipc sender guards
- refactor: share vite config helpers
- refactor: add canonical player bar selector with drift guard
- refactor: derive like and dislike from one rating script
- style: use design tokens in ytm view loading screen
- refactor: deduplicate renderer entry bootstrap
- refactor: share window shell component
- chore: remove stale webpack comments from renderer entries
- chore: remove vestigial nested tsconfigs
- chore: remove unused control icon sources
- chore: remove unused script declaration shims
- chore: remove unused protocol constants
- ci: extract shared node setup composite action
- chore: replace deprecated husky install invocation
- chore: ignore harness run output in prettier
- ci: propagate harness exit codes in nightly canary
- refactor(addons): bundled addons use only the published context
- feat(addons): page scripts post to their addon; rooms audio drops its private sink
- refactor(rooms): room window channels ride the addon's namespaced ipc
- feat(addons): discord enablement api; rooms state lives in its own memory namespace
- docs(addons): full authoring guide held to the real surface by tests
- feat(addons): copy an addon's recent log lines from its card
- feat(logging): scoped labels ride along in the log line format
- feat(addons): live reload of external addons behind YTMD_ADDON_DEV
- feat(addons): copyable template addon loaded through the real external pipeline
- feat(addons): manifest homepage and api generation with warn-only checks
- feat(addons): richer settings fields with string selects, number inputs and action buttons
- feat(addons): page scripts registered after load reach the view live
- feat(addons): tray menu items per addon, listen along entry moves to rooms
- feat(addons): windows loading addon html through a namespaced preload bridge
- feat(addons): innertube requests through one host page script
- feat(addons): granular player events derived once from the snapshot stream
- feat(addons): typed playback commands, named methods, queue and playlist access
- fix(settings): addon settings registered after the window opens bind cleanly
- fix(addons): removed stylesheets stop riding view reloads
- fix(addons): callbacks are contained and recent runtime errors show on the card
- fix(addons): quit waits for addon destroy work, capped at three seconds
- fix(ipc): sender guards fail closed while their window is absent
- fix(addons): addon windows count as app senders for their own ipc
- style(tools): prettier over the harness scripts
- test(addons): shared compiler-checked fakes and typecheck over tests and tools
- feat(addons): self-contained sdk types emitted as ytmd-addon.d.ts
- fix(logging): drive the renderer console spy ourselves and filter Chromium's noise
- docs(readme): list ad blocking, phone playback and the boost, and drop the moved custom CSS line
- docs(readme): swap the removed normalization line for the volume boost
- feat(addons): volume boost past 100% with the boosted range coloured
- refactor(rooms): fold the audio capture into the addon that drives it
- refactor(audio): one shared page audio graph, and drop duplicate loudness normalization
- fix(ad-blocker): drop cosmetic filtering so the song menu stops breaking

## [v2026.811.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.811.1-beta) - 2026-08-11

- feat(addons): duration-aware mirror expiry with a one-shot lookup
- feat(discord): phone badge asset on the remote track activity
- feat(addons): phone playback addon mirroring what the phone is playing
- fix(dev): probe history poll calls innertube directly
- test(harness): stop vitest writing to the installed app's log file
- test(harness): profile seeding and action and network recorders for the probe
- feat(dev): remote playback probe compiled into dev and local builds only
- fix(ytmview): isolate optional setup modules so one failure cannot hang loading
- feat(addons): invokable page scripts and a remote track presence fallback
- test(harness): probe history and popups for remote device awareness
- feat(discord): hide presence while paused by default

## [v2026.811.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.811.0-beta) - 2026-08-11

- style(renderer): adopt the shared palette in the room and companion windows
- feat(addons): confirm before enabling an external addon and document the format
- feat(addons): ship listen along rooms as a bundled addon
- refactor(main): route presence buttons, titlebar badges and deep links through the addon host
- feat(addons): load addon folders and turn the custom css setting into one
- feat(addons): give addons a full host context
- feat(addons): addon manager skeleton with a settings tab
- refactor(settings): split the tabs into components around a shared staging composable
- fix(settings): keep the save bar on screen and adapt the sidebar to narrow widths
- fix(settings): resizable window and controls that wrap instead of clipping
- style(renderer): share the palette through css variables
- feat(discord): add setting to hide presence while paused

## [v2026.807.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.807.0-beta) - 2026-08-07

- ci(nightly-beta): skip nights with only changelog bookkeeping
- feat(playback): optional ad blocking and idle-pause prevention
- fix(companion-server): pass ws's server class to socket.io

## [v2026.805.0](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.805.0) - 2026-08-05

- Stable build of v2026.805.0-beta.

## [v2026.805.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.805.0-beta) - 2026-08-05

- feat(listen-along): show live room listeners in the main window title bar
- fix(loudness-normalization): inject the gain scripts as callable functions
- fix(discord-presence): keep updating the activity after a refresh with no track loaded

## [v2026.804.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.804.1-beta) - 2026-08-04

- feat(listen-along): open a room automatically while discord presence is shared

## [v2026.804.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.804.0-beta) - 2026-08-04

- ci(release): pre-create the release so platform publishes cannot race, keep builds independent, current action majors
- test(harness): audio capture capability probe and live stream scenario
- feat(listen-along): stream room audio and artwork to browser listeners
- fix(discord): route presence buttons through the https share page
- fix(updater): never install a build that is not newer, and skip checks on local builds
- build(scripts): install a local build over the windows installation
- docs: rooms, updater channels, loudness and explicit save in the readme
- test(harness): probe for remote device awareness in the ytm store
- feat(playback): loudness normalization from youtube's measured loudness
- fix(listen-along): retry floored decisions and seed idle listeners, add room-join scenario
- feat(listen-along): relay rooms with share links, roles and a room window
- feat(playback): allow autoplay and pause the restored track muted
- feat(updater): channel-aware feed with launch installs behind a first-run choice
- feat(settings): stage changes behind an explicit save bar
- fix(build): alias ~shared for the main process bundle
- fix(discord): point presence at the application's asset keys
- assets: add discord rich presence badge art
- revert(shortcuts): leave global accelerators unbound by default
- feat(listen-along): open and follow another player's position
- chore: use YTMDesktop+ in user-facing text
- fix(discord): reply to ping frames from the rpc socket
- fix(companion): reject a seek when no video is loaded
- ci(release): grouped commit notes with author attribution and compare footer

## [v2026.803.1](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.803.1) - 2026-08-03

- fix(release): publish immediately with prerelease flag and richer notes table

## [v2026.803.1-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.803.1-beta) - 2026-08-03

## [v2026.803.0-beta](https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/v2026.803.0-beta) - 2026-08-03

- fix(build): align executable name with package name for linux makers
