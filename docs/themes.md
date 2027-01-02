# Themes

In [Cassette](https://ytmdesktopplus.com/?theme=cassette#themes), the two reels
turn at slightly different speeds. Pause the song and they stop. Drag the
playhead back and you can watch the tape rewind.

There’s only one picture of a reel in the folder. Cassette uses it twice,
once on each side of the tape. The app reads the time from the player and
works out how far to turn each one.

A theme can change the colours, spacing and fonts in the app and on the
YouTube Music page. It can’t run a script or fetch anything over the network.

If you want to add behaviour or new UI instead of restyling what's there, you
want an [addon](addons.md). The loader tells you that if you put `main` or
`ytmScripts` in a theme manifest.

## Picking a theme

You can keep any of the 16 year-round themes or pick Seasonal and let the
app change the photo for you.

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

1. Open Settings, go to Themes and pick the one closest to what you want.
2. Under **Manage themes**, click **Duplicate**. The app switches to
   the copy and opens its folder.
3. Open the stylesheet listed under `styles` in `theme.json`. You’ll see your changes as soon as you save.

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
  --on-accent: #12171d;
}
```

Beyond tokens you can write ordinary CSS. YouTube Music runs Polymer in a mode
that flattens component styles into the page, and normal selectors work inside
its components. `Cathode` and `Millennium` both do this. Read those two when you
want to go past colours.

## Motion

Winter’s snow is a strip of transparent WebP, 304 pixels high. At 11.9 seconds a flake is about to leave the bottom of the strip. At 12 seconds the next copy takes its place. If the snow jumps there, check that `--ytmd-tile` matches the height of the image.

In Neon Drive the light moves behind the photograph. It shines through
the trails left by the headlights on the road. Drag the playhead back
and forth across the first four seconds to see where the light goes.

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

For a single sweep over a whole song, start with just a scene and a light.
Add `--ytmd-pan: 60%` and leave out `--ytmd-cycle`. The light starts 30% of
its own width to the left of centre. It passes the middle halfway through
the song and finishes the same distance to the right.

If you’ve got a three-minute track handy, pause it at 1:30. On the player
page, select `::before` in DevTools. You should see these two numbers.

```text
--ytmd-elapsed: 90
--ytmd-position: 0.5
```

If the light’s off centre, look at `--ytmd-x` and `--ytmd-y` next. You can
trace any sway back to `--ytmd-wave`. If you’ve set `--ytmd-flow`, you’ll
find the vertical offset in `--ytmd-drop`.

For a hover or a shelf fading in, you can use ordinary CSS. Here’s how to
match the speed of the rest of the app.

```css
.sidebar .tab {
  transition: background-color var(--motion-fast) var(--ease);
}

ytmusic-shelf-renderer {
  animation: rise var(--motion-slow) var(--ease) both;
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}
```

Turn on reduced motion in your system settings. Winter’s snow will stop and
the shelf above will appear straight away. The app sets `--motion-fast`,
`--motion-base` and `--motion-slow` to zero. If you gave an animation a
duration of your own, you’ll need to stop it yourself.

```css
@media (prefers-reduced-motion: reduce) {
  ytmusic-app::after {
    animation: none;
  }
}
```

Cathode has a square dot on the seek bar. Look for `.slider-knob-inner`
under `#progress-bar` in its stylesheet if you want to change the shape
of yours. Moving the outer `#sliderKnob` throws the dot off the line and
can also move the volume knob.

Leave `#primaryProgress` to the base stylesheet and the volume boost addon.
If you want something to move with the song, try moving a small patch of
light over the photograph. Animating its `transform` and `opacity` saves
you repainting the whole background on each frame.

`Export ZIP` leaves out `.gif` files. If you plan to share your theme, use
animated WebP, SVG or CSS.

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
