import { HEIGHT, move, type Art } from "./art";
import { fir, ridge } from "./landscape";
import { disc, glow, line, ramp, random, rect, shape, stars, vertical, type Brush } from "./paint";

function snow(art: Art, isNear: boolean) {
  const height = isNear ? 344 : 212;
  const dx = isNear ? 74 : 34;
  const width = art.width + dx + 16;
  const flakes = art.layer(
    -8,
    -height,
    width,
    HEIGHT + height,
    (ctx) => {
      const rng = random(isNear ? 139 : 30);
      const step = width * (isNear ? 0.057 : 0.15);
      for (let index = 0; index < step; index++) {
        const posX = rng() * width;
        const posY = rng() * height;
        const radius = isNear ? 1.3 + rng() ** 3 * 3.1 : 0.8 + rng();
        ctx.globalAlpha = isNear ? 0.5 + rng() * 0.4 : 0.28 + rng() * 0.36;
        for (let slot = 0; slot < HEIGHT + height; slot += height) disc(ctx, "#eafcff", (posX + (slot / height) * dx) % width, posY + slot, radius);
      }
    },
    art.root,
    isNear ? 0.34 : 0.3
  );
  art.animate(flakes, isNear ? 6.4 : 10, [{ transform: move(-dx, 0) }, { transform: move(0, height) }]);
}

function cottage(ctx: Brush, posX: number, posY: number, scale: number) {
  ctx.save();
  ctx.translate(posX, posY);
  ctx.scale(scale, scale);
  disc(ctx, "#09233e60", 18, 2, 148, 9);
  rect(ctx, "#322532", -68, -68, 180, 68);
  shape(ctx, "#602f2d", "M-72 -60L-22 -113L24 -62V0H-72Z");
  shape(ctx, "#172436", "M-22 -110H75L125 -56H22Z");
  shape(ctx, "#ceecfa", "M-92 -58L-29 -120Q-24 -125 -16 -123L76 -120L132 -58Q124 -46 119 -55L109 -53L33 -54Q28 -46 20 -55L-23 -103L-80 -50Q-91 -50 -92 -58Z");
  shape(ctx, "#7caacd", "M-22 -122L76 -120L132 -58L31 -59Z");
  if (scale === 1) {
    for (let index = 1; index < 7; index++) {
      const posY = -index * 8;
      line(ctx, "#ffb4653b", 1, -71, posY, 111, posY);
    }
    shape(ctx, "#d4fdffdb", "M-80 -55l6 -4 -3 18ZM21 -56h8l-4 27ZM88 -57h7l-3 20ZM104 -58h10l-4 26Z");
    line(ctx, "#f4feff", 2.2, -19, -121, 74, -118);
  }
  rect(ctx, "#342336", 77, -133, 17, 53);
  rect(ctx, "#ddf8ff", 73, -138, 25, 7);
  for (const dx of [-52, -18, 42, 78]) {
    glow(ctx, dx + 9, -36, 40, 41, "#ff90319c");
    rect(ctx, "#ff9838", dx, -52, 18, 32);
    rect(ctx, "#ffe592", dx, -49, 16, 28);
    rect(ctx, "#813427", dx + 7, -52, 2, 33);
    rect(ctx, "#813427", dx, -40, 18, 2);
    rect(ctx, "#e4dada", dx - 3, -20, 24, 3);
    glow(ctx, dx + 5, 5, 45, 7, "#ffd378c7");
  }
  disc(ctx, "#ffcb68", -23, -80, 7);
  ctx.restore();
}

function village(art: Art, isChristmas: boolean) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background();
  rect(ctx, vertical(ctx, 0, 430, ...(isChristmas ? ["#041426", "#095050", "#82b6a9"] : ["#0e1039", "#34568e", "#fbcab5"])), 0, 0, sceneWidth, HEIGHT);
  stars(ctx, sceneWidth, 367, Math.round(sceneWidth * 0.32));
  const mx = focus + (isChristmas ? 183 : -97);
  const moonY = Math.min(168, art.clearance * 0.45);
  glow(ctx, mx, moonY, 224, 209, "#fff9dc75");
  disc(ctx, "#fff9db", mx, moonY, Math.min(isChristmas ? 42 : 74, moonY * 0.68));
  ridge(ctx, sceneWidth, 386, 178, isChristmas ? "#184455" : "#415584", isChristmas ? "#6c9191" : "#9397bb", 137, "#d3e0ea");
  const rng = random(59);
  for (let index = 0; index < 2; index++) {
    const posY = 414 + index * 41;
    const base = vertical(ctx, posY - 75, 640, "#a7cbdd", "#5f96b3", "#194365");
    for (let slot = -9; slot < sceneWidth + 30; slot += rng() * 14 + 6)
      fir(ctx, slot, posY - 25 * Math.sin(slot / 121 + index * 5), 37 + rng() * 69, index ? "#16304a" : "#345578", index ? "#346582" : "#688bab");
    shape(ctx, base, `M0 ${posY - 12}Q${sceneWidth * 0.6} ${posY - 61} ${sceneWidth} ${posY - 18}V640H0Z`);
    for (let slot = 0; slot < sceneWidth; slot += 164 + rng() * 200) cottage(ctx, slot + index * 129, posY + 9 + rng() * 6, 0.24 + rng() * 0.15);
  }
  shape(ctx, vertical(ctx, 411, 640, "#c2e3ef", "#4c789a"), `M0 464Q${focus + 123} 523 ${sceneWidth} 413V640H0Z`);
  for (let slot = -18; slot < sceneWidth + 67; slot += 49 + rng() * 42) {
    if (Math.abs(slot - focus) < 156) continue;
    const posY = 497 + 62 * Math.sin((slot - focus) / 137) ** 2;
    fir(ctx, slot, posY, 78 + rng() * 221, "#0b243b", "#6292a9");
  }
  if (isChristmas) return;
  const foreground = art.subject(249, 538);
  for (let puff = 0; puff < 3; puff++) {
    const smoke = art.layer(
      focus + 42,
      317,
      85,
      85,
      (brush) => {
        glow(brush, 42, 42, 41, 36, "#dbeeff9e");
        glow(brush, 56, 31, 23, 25, "#e7f0ff5e");
      },
      foreground,
      0.65
    );
    art.animate(
      smoke,
      6.3,
      [
        { transform: move(0, 4) + " scale(.21)", opacity: 0 },
        { transform: move(4, -15) + " scale(.5)", opacity: 0.82, offset: 0.17 },
        { transform: move(33, -62, 17) + " scale(.97)", opacity: 0.44, offset: 0.6 },
        { transform: move(92, -127, 43) + " scale(1.6)", opacity: 0 },
      ],
      puff * 2.1
    );
  }
  art.layer(
    focus - 232,
    327,
    414,
    210,
    (brush) => {
      cottage(brush, 232, 171, 1);
      for (let index = 0; index < 3; index++) fir(brush, 105 - index * 24, 189 + index * 8, 172 - 32 * index, "#0c223d", "#6799b7");
    },
    foreground
  );
  if (art.hasDepth) {
    const firelight = art.layer(
      focus - 114,
      386,
      256,
      194,
      (brush) => {
        for (const left of [71, 105, 165, 201]) {
          glow(brush, left, 76, 34, 42, "#ffd47b91");
          shape(brush, vertical(brush, 104, 184, "#ffe49499", "#ffe09b00"), `M${left - 10} 112h19l32 72h-49Z`);
        }
      },
      foreground,
      0.68
    );
    art.animate(firelight, 4.2, [{ opacity: 0.3 }, { opacity: 0.75 }, { opacity: 0.5 }, { opacity: 1 }, { opacity: 0.42 }, { opacity: 0.6 }, { opacity: 0.3 }]);
  }
  const meteor = art.layer(focus, Math.min(98, moonY), 140, 46, (brush) => {
    shape(brush, ramp(brush, 0, 42, 139, 2, "#ffffff", "#a9d5fe00"), "M4 38L139 0L4 41Z");
    disc(brush, "#ffffff", 5, 39, 2);
  });
  art.animate(
    meteor,
    14,
    [
      { transform: move(390, -86), opacity: 0 },
      { offset: 0.035, opacity: 1 },
      { offset: 0.12, transform: move(-211, 88), opacity: 0 },
      { transform: move(-211, 88), opacity: 0 },
    ],
    0.47
  );
}

function glints(art: Art, body: HTMLElement) {
  for (let index = 0; index < 3; index++) {
    const step = 1 + index * 2;
    const radius = 17 + step * 16;
    const spark = art.layer(
      119,
      56 + step * 49,
      48,
      48,
      (brush) => {
        glow(brush, 24, 24, 24, 24, "#ffde72");
        shape(brush, "#fffeed", "M24 3L27 21L44 24L27 27L24 45L21 27L4 24L21 21Z");
      },
      body
    );
    const flight: Keyframe[] = [];
    for (let slot = 0; slot <= 12; slot++) {
      const angle = slot * 30 - 90;
      const phase = (angle * Math.PI) / 180;
      const dy = Math.cos(phase) * 20 - Math.sin(phase) * 14;
      flight.push({
        transform: `translateY(${dy}px) rotateY(${angle}deg) translateZ(${radius}px) rotateY(${-angle}deg) rotate(${angle}deg)`,
        opacity: Math.max(0, Math.cos(phase)),
      });
    }
    art.animate(spark, 5.6, flight, 1.7 * index);
  }
}

function tree(art: Art) {
  const { focus } = art;
  const foreground = art.subject(69, 529);
  art.layer(
    focus - 273,
    388,
    546,
    176,
    (brush) => {
      glow(brush, 273, 87, 273, 87, "#fff1b5");
      disc(brush, "#152c46a6", 273, 114, 137, 13);
      rect(brush, "#462630", 264, 69, 18, 45);
    },
    foreground,
    0.72
  );
  const body = art.group(focus - 143, 97, 286, 406, foreground);
  art.layer(
    0,
    0,
    286,
    406,
    (brush) => {
      brush.translate(143, 30);
      for (let index = 0; index < 7; index++) {
        const posY = index * 39;
        const radius = 26 + index * 16;
        const foot = posY + 69 + index * 10;
        shape(
          brush,
          art.hasDepth
            ? ramp(brush, -radius, posY, radius, foot, "#4f9d7a", "#11544d", "#00282d", "#156055")
            : vertical(brush, posY, foot, "#257466", "#063c37", "#022e2c"),
          `M0 ${posY}Q${-radius * 0.47} ${foot - 21} ${-radius} ${foot - 12}Q0 ${foot + 17} ${radius} ${foot - 12}Q${radius * 0.47} ${foot - 21} 0 ${posY}`
        );
        for (let slot = -2; slot <= 2; slot++) {
          const offsetX = slot * radius * 0.28;
          shape(brush, "#a4d9c748", `M${offsetX} ${foot - 42}l${-radius * 0.17} 33l${radius * 0.19} -13l${radius * 0.1} 9Z`);
        }
      }
      const rng = random(163);
      for (let index = 0; index < 75; index++) {
        const posY = 59 + rng() * 298;
        const offsetX = (rng() - 0.5) * posY * 0.48;
        disc(brush, index % 2 ? "#cc2934" : "#fb943b", offsetX, posY, 5);
        disc(brush, "#ffce85", offsetX - 1.7, posY - 2, 1.7);
      }
    },
    body
  );
  for (let index = 0; index < 2; index++) {
    const strand = art.layer(
      28,
      48,
      230,
      320,
      (brush) => {
        for (let step = 0; step < 6; step++) {
          const radius = 17 + step * 16;
          for (let slot = 0; slot <= 12 + step * 4; slot++) {
            const theta = (Math.PI * slot) / (12 + step * 4);
            const offsetX = 115 + radius * Math.cos(theta);
            const posY = 32 + step * 49 + Math.sin(theta) * 20 - 14 * Math.cos(theta);
            if (index === 0 && slot > 0) line(brush, "#fab85c", 1.3, offsetX, posY, offsetX + 6, posY - 1);
            if ((slot + step) % 2 !== index) continue;
            glow(brush, offsetX, posY, 16, 16, "#ffa322de");
            disc(brush, "#fffec2", offsetX, posY, 2.6);
          }
        }
      },
      body,
      0.86
    );
    art.animate(strand, 3.6, [{ opacity: 0.38 }, { opacity: 1 }, { opacity: 0.38 }], 1.8 * index);
  }
  if (art.hasDepth) glints(art, body);
  const star = art.layer(
    77,
    -38,
    132,
    133,
    (brush) => {
      glow(brush, 66, 66, 66, 66, "#ffe079f5");
      shape(brush, "#ffe288", "M66 35L74 58L97 58L78 73L86 96L66 82L46 96L53 73L35 58L58 58Z");
      shape(brush, "#fffade", "M66 35V68L35 58H58ZM66 68L97 58L78 73L86 96ZM66 68L46 96L66 82Z");
    },
    body
  );
  const tilt = (yaw: number) => art.pose(0, 0, 0, 0, yaw, yaw * 0.15);
  art.drift(star, 5.4, tilt(-31), tilt(36), tilt(-31));
  const base = art.pose(0, 0, -9, 1, -8, -0.7);
  body.style.transformOrigin = "50% 100%";
  art.drift(body, 12, base, art.pose(0, 0, 12, -1, 8, 0.7), base);
}

function snowbank(art: Art) {
  const { width, focus } = art;
  for (const side of [-1, 1]) {
    const span = Math.min(423, (side < 0 ? focus : width - focus) * 0.7);
    if (span < 88) continue;
    const trees = art.layer(
      side < 0 ? -86 : width - span + 86,
      198,
      span,
      442,
      (brush) => {
        if (side > 0) {
          brush.translate(span, 0);
          brush.scale(-1, 1);
        }
        const rng = random(side < 0 ? 294 : 731);
        for (let index = 0; index < 6; index++) {
          const posX = span * (0.12 + index * 0.14);
          const height = (6 - index) * 49 + rng() * 94 + 32;
          fir(brush, posX, 423 - index * 8, height, "#06192d", "#456a88");
        }
        const bank = vertical(brush, 366, 445, "#abcce1", "#6294b3", "#486c94");
        shape(brush, bank, `M0 356Q${span * 0.58} 375 ${span} 445H0Z`);
        for (let index = 0; index < 25; index++) {
          const posX = rng() * span;
          disc(brush, "#e5fcff8d", posX, 369 + (75 * posX) / span + rng() * 39, 0.7 + rng() * 1.9);
        }
      },
      art.root,
      0.55
    );
    trees.style.transformOrigin = side < 0 ? "left bottom" : "right bottom";
    const near = art.pose(-side * 36, 8, 41, 0, 4 * side);
    art.drift(trees, 24, near, art.pose(side * 26, 8, -37, 0, -7 * side), near);
  }
}

function frost(art: Art) {
  const rng = random(12);
  for (let index = 0; index < 4; index++) {
    const crystal = art.layer(art.focus - 371 + index * 234, -68, 68, 68, (brush) => {
      brush.translate(34, 34);
      brush.lineCap = "round";
      for (let spoke = 0; spoke < 6; spoke++) {
        brush.rotate(Math.PI / 3);
        line(brush, "#edffffdf", 2.8, 0, 0, 0, -28);
        for (const side of [-1, 1]) {
          line(brush, "#f6ffffe0", 2.4, 0, -16, side * 8, -23);
          line(brush, "#cbecf9c8", 1.8, 0, -10, side * 6, -14);
        }
      }
    });
    art.animate(
      crystal,
      13 + index * 1.3,
      [
        { opacity: 0, transform: art.pose(-83, -63, -670, 31, 12, -41) },
        { opacity: 0.53, transform: art.pose(20, 266, -77, -23, 75, 74), offset: 0.38 },
        { opacity: 0.76, transform: art.pose(-31, 456, 80, 24, 158, 131), offset: 0.65 },
        { opacity: 0, transform: art.pose(82, 820, 310, 4, 254, 268) },
      ],
      rng() * 13
    );
  }
}

function snowfall(art: Art) {
  if (art.hasDepth) {
    snowbank(art);
    frost(art);
  }
  snow(art, false);
  snow(art, true);
}

export function winter(art: Art) {
  village(art, false);
  snowfall(art);
}

export function christmas(art: Art) {
  village(art, true);
  tree(art);
  snowfall(art);
}
