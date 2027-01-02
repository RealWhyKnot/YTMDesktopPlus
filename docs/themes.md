# Themes

A theme restyles YTMDesktop+: the app's own windows and the YouTube Music page
inside it. Colours, spacing, corners, fonts. It's CSS and nothing else. A theme
can't run code, add buttons or reach the network, and that's what makes one safe
to pass around. Installing a theme doesn't ask you to trust anybody, which an
addon does.

If you want to add behaviour or new UI instead of restyling what's there, you
want an [addon](addons.md). The loader tells you that if you put `main` or
`ytmScripts` in a theme manifest.

The app has 17 themes. Each has its own background, thumbnail and playback controls.

## Picking a theme

Open Settings and choose Themes. Pick a theme to try it immediately. A checkmark
shows which one is active. Choose Default to use YouTube Music’s own styling.
Your add-ons and desktop controls stay available.

Choose [Seasonal](https://ytmdesktopplus.com/?theme=seasonal#themes) to follow your
computer’s calendar. Spring starts in March, Summer in June and Autumn in
September. Halloween takes over in October. Autumn returns in November.

[Christmas](https://ytmdesktopplus.com/?theme=seasonal&season=christmas#themes)
runs from December 1 to 26. New Year lasts from December 27 to January 5,
then Winter stays until March.

To keep a favourite year-round, pick it from the Season menu. The app remembers
your choice after a restart. Choose Automatic to follow the calendar again.

Try [Velvet](https://ytmdesktopplus.com/?theme=velvet#themes) on the website.
Drag the playhead to move the light across the rose petals. Switch themes at any
point to compare them at the same line in the song. The preview is silent.

## Making one

The quickest start is to copy a working theme.

1. Open Settings, go to Themes and pick the one closest to what you want.
2. Under **Manage themes**, click **Duplicate**. The app switches to
   the copy and opens its folder.
3. Edit the stylesheet listed under `styles` in `theme.json` and save. The app repaints as you type, without a restart.

An eye next to the theme name under **Manage themes** means live reloading is on.

"New theme" starts from a blank palette instead, if nothing bundled is close.
If a pair of your colours would be hard to read, the card warns you and shows
the measured contrast ratio. The bundled themes have to pass the same check.

When you're happy with it, "Export ZIP" gives you one file to hand to someone
else. They install it with "Install ZIP". A theme folder you copy in by
hand shows up after "Rescan", and that doesn't need a restart either.

## Anatomy

```
my-theme/
  theme.json       required
  theme.css        tokens, applied everywhere
  app.css          optional, only the app's own windows
  ytm.css          optional, only the YouTube Music page
  fonts/*.woff2    optional, embedded when the theme loads
  preview.png      optional, shown on the card
```

A palette theme is `theme.json` plus one `theme.css` of about forty lines. The
other files are there for when you want to go further.

The bundled themes use `ytm.user.css` for page styles. Your theme can use any
filenames listed in its manifest, such as `ytm.css` under `ytmStyles`.

### theme.json

```json
{
  "id": "my-theme",
  "name": "My Theme",
  "version": "1.0.0",
  "author": "you",
  "description": "One sentence about what it looks like.",
  "homepage": "https://example.com/my-theme",
  "apiVersion": 1,
  "styles": ["theme.css"],
  "appStyles": ["app.css"],
  "ytmStyles": ["ytm.css"],
  "titleBarOverlay": { "color": "#12171d", "symbolColor": "#a9b6c4" },
  "preview": "preview.png"
}
```

| Field             | Required | Meaning                                                                     |
| ----------------- | -------- | --------------------------------------------------------------------------- |
| `id`              | yes      | Lowercase letters, digits and dashes. Must equal the folder name.           |
| `name`            | yes      | Shown on the card.                                                          |
| `version`         | yes      | Your theme's own version, semver style.                                     |
| `author`          | yes      | Shown on the card.                                                          |
| `description`     | yes      | Shown on the card.                                                          |
| `homepage`        | no       | An http(s) link.                                                            |
| `apiVersion`      | no       | Theme API generation this targets. Current: 1.                              |
| `minAppVersion`   | no       | Oldest app version it works with. An older app lists it but never loads it. |
| `styles`          | no       | CSS applied to the app windows and the music page. Put your tokens here.    |
| `appStyles`       | no       | CSS for the app's own windows and addon panels only.                        |
| `ytmStyles`       | no       | CSS for the YouTube Music page only.                                        |
| `titleBarOverlay` | no       | Colours for the Windows caption buttons. The main process can't read CSS.   |
| `preview`         | no       | An image for the card. Without one the card shows your colours instead.     |

All paths are relative and must stay inside the theme folder.

Text fields have length limits: 64 characters for `name` and `author`, 32 for
`version` and `minAppVersion`, 300 for `description` and 2048 for `homepage`.
A longer value makes the manifest invalid.

## Tokens

Set tokens, not selectors. The app has a base layer that maps both its own
components and YouTube Music's markup onto these. Overriding `--bg` restyles the
app and the music page together. It's also why a theme keeps working when
YouTube changes their markup: the mapping is in the app, and a release fixes it
there instead of in your theme.

App tokens:

| Token                   | What it colours                                 |
| ----------------------- | ----------------------------------------------- |
| `--bg`                  | Window background                               |
| `--bg-raised`           | Cards, the player bar, panels                   |
| `--bg-control`          | Buttons and inputs                              |
| `--bg-control-hover`    | Those, hovered                                  |
| `--border`              | Hairlines and dividers                          |
| `--border-strong`       | Focused and emphasised edges                    |
| `--text`                | Body text                                       |
| `--text-muted`          | Secondary text                                  |
| `--text-faint`          | Captions and hints                              |
| `--accent`              | The colour the app leans on                     |
| `--on-accent`           | Text drawn on top of the accent                 |
| `--success`             | Confirmations                                   |
| `--danger`              | Destructive actions and the close button        |
| `--danger-hover`        | Those, hovered                                  |
| `--knob`                | The dot in a toggle switch                      |
| `--overlay`             | The scrim behind a modal                        |
| `--scrollbar-thumb`     | Scrollbar thumb                                 |
| `--titlebar-symbol`     | Title bar glyphs                                |
| `--titlebar-separator`  | Title bar dividers                              |
| `--shadow`              | Default box shadow                              |
| `--radius`              | Corner radius. Set `0px` for a squared off look |
| `--radius-lg`           | Corner radius for larger surfaces               |
| `--space-xs`            | Spacing step                                    |
| `--space-sm`            | Spacing step                                    |
| `--space-md`            | Spacing step                                    |
| `--space-lg`            | Spacing step                                    |
| `--titlebar-height`     | Title bar height                                |
| `--layer-close-confirm` | Unsaved settings dialog stacking level          |
| `--layer-toggle-knob`   | Toggle switch knob stacking level               |
| `--font-size-reference` | Root font size at the default browser text size |
| `--font-ui`             | Body font                                       |
| `--font-title`          | Title bar and headings                          |
| `--font-mono`           | Room codes and anything monospaced              |
| `--motion-fast`         | Duration for hovers and presses                 |
| `--motion-base`         | Duration for ordinary transitions               |
| `--motion-slow`         | Duration for entrances and larger movement      |
| `--ease`                | The easing curve motion uses                    |

Most page colours follow the app palette. The bundled themes also use these
properties for artwork and playback controls.

| Token               | What it colours                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `--ytmd-scene`      | Background behind the library and player                                                                                                   |
| `--ytmd-light`      | A second background that moves with the song. Leave parts of it transparent so the scene shows through.                                    |
| `--ytmd-foreground` | Optional fixed layer in front of the light, behind the music and controls                                                                  |
| `--ytmd-contour`    | Optional clip path for the foreground                                                                                                      |
| `--ytmd-backlight`  | Colour behind the light when the scene itself has transparent areas                                                                        |
| `--ytmd-path`       | Use `scan`, `traffic`, `mist`, `rays` or `flash`. Cassette uses `reels` for two rotating copies of the light.                              |
| `--ytmd-width`      | Width of the moving light as a fraction of the picture width                                                                               |
| `--ytmd-height`     | Height of the moving light as a fraction of the picture height                                                                             |
| `--ytmd-align`      | Margins around the light, in CSS shorthand order. `auto auto 0` puts it at the bottom.                                                     |
| `--ytmd-origin`     | Pivot for rotating rays, in CSS `transform-origin` units                                                                                   |
| `--ytmd-left`       | Space reserved for the library sidebar                                                                                                     |
| `--ytmd-top`        | Space reserved for the navigation bar                                                                                                      |
| `--ytmd-bottom`     | Space reserved for the player bar                                                                                                          |
| `--ytmd-position`   | Fraction of the track played, from 0 to 1. Available to themes without a cycle.                                                            |
| `--ytmd-elapsed`    | Seconds into the song, including fractions. Available to themes without a cycle.                                                           |
| `--ytmd-pan`        | Horizontal travel over one track in percent, or the distance from the centre to each reel as a percentage of its width                     |
| `--ytmd-rise`       | Vertical travel over one track, in percent. Leave this out for a repeating tile.                                                           |
| `--ytmd-sway`       | Travel per cycle in percent, or degrees for `rays`                                                                                         |
| `--ytmd-cycle`      | Length of one loop in seconds, from `1s` to `600s`. The app moves the light in time with the song.                                         |
| `--ytmd-tile`       | Height of a repeating image in pixels. Use a negative height for rising sparks.                                                            |
| `--ytmd-flow`       | Vertical travel per second as a percentage. Applies to themes without a cycle.                                                             |
| `--ytmd-sleeve`     | Fallback artwork when a bundled theme has no photo preview                                                                                 |
| `--ytmd-mark`       | Graphic on the thumbnail                                                                                                                   |
| `--ytmd-cut`        | Clip path for the graphic                                                                                                                  |
| `--ytmd-inset`      | Space around the graphic in CSS shorthand order (top, right, bottom, left)                                                                 |
| `--ytmd-foil`       | Layer over the fallback thumbnail                                                                                                          |
| `--ytmd-lift`       | Transform on hover or keyboard focus in the theme picker                                                                                   |
| `--ytmd-selection`  | Background of the current queue item, lyric line and active navigation items                                                               |
| `--ytmd-frame`      | Box shadow around the player                                                                                                               |
| `--ytmd-key-ink`    | Play and pause icon colour                                                                                                                 |
| `--ytmd-cap`        | Background image on the play button                                                                                                        |
| `--ytmd-bevel`      | Box shadow on the play button                                                                                                              |
| `--ytmd-rail`       | Gradient along the progress bar                                                                                                            |
| `--ytmd-ticks`      | Mask image for a segmented progress bar                                                                                                    |
| `--ytmd-key`        | Corner radius of the play button.                                                                                                          |
| `--ytmd-deck`       | Background for the playback controls.                                                                                                      |
| `--ytmd-radius`     | Small corners on add-on controls.                                                                                                          |
| `--ytmd-radius-lg`  | Large corners on add-on panels.                                                                                                            |
| `--ytmd-bg`         | Page background                                                                                                                            |
| `--ytmd-surface`    | Player bar and raised shelves                                                                                                              |
| `--ytmd-elevated`   | Search field and menu surfaces                                                                                                             |
| `--ytmd-hover`      | Hover and pressed fills, chip backgrounds                                                                                                  |
| `--ytmd-border`     | Dividers, outlines, the progress track                                                                                                     |
| `--ytmd-text`       | Page text                                                                                                                                  |
| `--ytmd-text-muted` | Secondary page text, card subtitles                                                                                                        |
| `--ytmd-text-faint` | Disabled text                                                                                                                              |
| `--ytmd-icon`       | Icons                                                                                                                                      |
| `--ytmd-icon-muted` | Disabled icons                                                                                                                             |
| `--ytmd-highlight`  | Optional second color at the end of the progress bar. Defaults to the accent.                                                              |
| `--ytmd-accent`     | Progress bar and selected items                                                                                                            |
| `--ytmd-on-accent`  | Text drawn on top of the accent                                                                                                            |
| `--ytmd-danger`     | Warnings on the page, such as the boosted part of the volume bar                                                                           |
| `--ytmd-overlay`    | Scrims over artwork                                                                                                                        |
| `--ytmd-scheme`     | `light` or `dark`. Controls native scrollbars and form controls. Set it in `styles`, not `ytmStyles`, and the app's own windows switch too |
| `--ytmd-font`       | Page font. Leave it alone to keep YouTube's own                                                                                            |

A palette theme is one `:root` block setting the ones it cares about:

```css
:root {
  --bg: #12171d;
  --bg-raised: #1a212a;
  --text: #e3e9ef;
  --accent: #7fb3d5;
}
```

Beyond tokens you can write ordinary CSS. YouTube Music runs Polymer in a mode
that flattens component styles into the page, and normal selectors work inside
its components. `Cathode` and `Millennium` both do this. Read those two when you
want to go past colours.

## Motion

Winter’s snow is a strip of transparent WebP, 304 pixels high. At 11.9 seconds a flake is about to leave the bottom of the strip. At 12 seconds the next copy takes its place. If the snow jumps there, check that `--ytmd-tile` matches the height of the image.

Neon Drive does the reverse. The photo sits in front of the moving light. The photographer caught the headlights as streaks on the highway, and those parts of the photo are translucent. The buildings block the light.

Put the artwork in `ytmStyles` to keep the full photo out of the settings window. Here’s Winter’s stylesheet.

```css
:root {
  --ytmd-scene: center 40% / cover no-repeat url("art/winter.webp");
  --ytmd-light: url("art/snow.webp") repeat;
  --ytmd-cycle: 12s;
  --ytmd-tile: 304px;
  --ytmd-pan: -5%;
  --ytmd-sway: -1.35%;
}
```

If you leave out `--ytmd-cycle`, the app sets `--ytmd-position` and
`--ytmd-elapsed` on `::before`. The base stylesheet uses `--ytmd-wave` for
sway and `--ytmd-drop` for repeating patterns. Inspect `--ytmd-x` and
`--ytmd-y` to see where the light falls.

Themes can animate. Write ordinary `transition` and `animation` rules in any of
your stylesheets and take durations and easing from the tokens:

```css
.sidebar li {
  transition: background-color var(--motion-fast) var(--ease);
}

ytmusic-shelf {
  animation: rise var(--motion-slow) var(--ease) both;
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}
```

When reduced motion is turned on in the OS, the base layer sets the three
duration tokens to zero, and anything timed through them stops. An ambient loop
with a literal duration (a 60s background drift, a spinning record) isn't
covered by that. Give it your own block:

```css
@media (prefers-reduced-motion: reduce) {
  ytmusic-app::after {
    animation: none;
  }
}
```

Keep motion away from the progress bar (`#primaryProgress`). The base layer
paints it and the volume boost addon repaints it, and animating it fights both.
Leave the slider knob box (`#sliderKnob`) alone too: YouTube positions it, it's
also the volume knob, and touching it moves the dot off the timeline. Decorate
`.slider-knob-inner` under `#progress-bar` instead. A full-page overlay should
only animate `transform` and `opacity`, because animating anything else there
repaints the whole window every frame.

Animated images: `.gif` isn't on the install allowlist and a zip of your theme
would drop it. Use animated WebP, SVG or plain CSS.

## Fonts

Drop a `.woff2` in your theme folder and point at it with a relative path:

```css
@font-face {
  font-family: "My Font";
  src: url("fonts/MyFont.woff2") format("woff2");
  font-display: swap;
}

:root {
  --font-ui: "My Font", sans-serif;
  --ytmd-font: "My Font", sans-serif;
}
```

The file is read off disk and embedded when the theme loads. That's how it works
on the music page as well as in the app. Put `--font-ui` in `styles` instead of
`appStyles` and both the app and the page use it.

If you include someone else's font, include its licence next to it. Each bundled
font has its `OFL.txt` beside it.

## Network and file limits

A theme doesn't make network requests. `@import` is stripped in any spelling,
and so is any `url()`, `src()`, `image-set()` or `image()` reference that
starts with a scheme other than `data:` (`https:`, `file:` and the rest) or
with `//`. A reference built from `var()`, `env()` or `attr()` inside one of
those is removed as well, since the app can't tell where it points. Only
relative paths inside your own folder are kept, and those are embedded instead
of fetched. Anything removed
this way shows up as a note on the theme's card. If your webfont did nothing,
check there first.

I did that on purpose. A stylesheet that can fetch can report what you're
listening to, and a theme shouldn't be able to.

Installing from a zip is checked too. Entries that try to escape the folder are
refused, only the file types above are extracted, and a theme zip can hold at
most 200 files and 32 MB once extracted. The app checks the sizes the zip
declares before it unpacks anything, then checks the real sizes again.

## Themes and addons together

Both can style the music page. Theme CSS goes in first, and an addon that
restyles the player bar still overrides the theme. Addons can read your theme's
tokens and follow it, and the bundled ones do.

## When something is wrong

A broken theme never stops the app from starting. A bad manifest, a folder name
that doesn't match the id, a missing stylesheet or a stripped remote url shows
up on that theme's card in Settings, with more detail in `logs/main.log`.

If a theme is listed under **Not loaded**, the reason is on the row. The most
common one is a folder name that doesn't match the `id` in `theme.json`.
