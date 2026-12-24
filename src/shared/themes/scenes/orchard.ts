import { HEIGHT, move, type Art } from "./art";
import { flock, ripples } from "./landscape";
import { radial } from "./hardware";
import { disc, glow, line, random, rect, shape, stroke, vertical, type Brush } from "./paint";

function blossom(ctx: Brush, posX: number, posY: number, radius: number, ink: string) {
  radial(ctx, posX, posY, 5, () => disc(ctx, ink, 0, -radius * 0.52, radius * 0.39, radius * 0.55));
  disc(ctx, "#ffb565", posX, posY, radius * 0.23);
}

function petals(art: Art, isRed: boolean) {
  const rng = random(173);
  for (let index = 0; index < (art.hasDepth ? 8 : 5); index++) {
    const posX = index < 3 ? art.focus - 160 + 145 * index : rng() * art.width;
    const flurry = art.layer(
      posX - 85,
      -192,
      170,
      185,
      (brush) => {
        for (let slot = 0; slot < (isRed ? 3 : 6); slot++) {
          brush.save();
          brush.translate(23 + rng() * 129, 20 + rng() * 145);
          brush.rotate(rng() * 6);
          const scale = rng() * 0.54 + 0.6;
          brush.scale(scale, scale);
          if (isRed) {
            shape(brush, slot % 2 ? "#ffaf49" : "#dc4317", "M0 -13L3 -6L9 -9L7 -3L14 -2L5 5L1 4L0 13L-1 4L-6 6L-14 -2L-7 -3L-9 -9L-3 -6Z");
            line(brush, "#ffcb62", 1, 0, -9, 0, 6);
          } else {
            shape(brush, slot % 2 ? "#db5381" : "#ff90b3", "M0 8Q-14 0 -4 -8L0 -5L4 -8Q11 2 0 8");
          }
          brush.restore();
        }
      },
      art.root,
      0.8
    );
    const seconds = 11 + index * 0.7;
    art.animate(
      flurry,
      seconds,
      [
        { transform: art.pose(-14, -110, -67, 28, -27, 0) },
        { transform: art.pose(65, 206, 17, -34, 31, 65) },
        { transform: art.pose(-39, 438, -63, 41, -13, 111) },
        { transform: art.pose(97, 696, 4, -37, 39, 197) },
        { transform: art.pose(62, 1054, 66, 38, -44, 245) },
      ],
      Math.round(seconds * ((index * 0.38 + 0.26) % 1) * 10) / 10
    );
  }
}

function bough(ctx: Brush, posX: number, posY: number, scale: number) {
  const rng = random(502);
  ctx.save();
  ctx.translate(posX, posY);
  ctx.scale(scale, scale);
  for (let index = 0; index < 60; index++) {
    const pointX = rng() * 462;
    disc(ctx, index % 2 ? "#ffb5c9" : "#f598b1", pointX, 181 - pointX * 0.3 + rng() * 70, rng() * 36 + 10);
  }
  shape(ctx, "#512d45", "M-60 391Q42 255 152 189L368 116L168 214Q93 260 0 451Z");
  stroke(ctx, "#512d45", 8, "M23 321Q120 206 117 106M166 198L203 113L272 49M239 164L386 144L436 177M319 137L381 61L431 40");
  for (let index = 0; index < 280; index++) {
    const pointX = rng() * 500;
    const pointY = 151 - pointX * 0.24 + (rng() + rng() - 1) * 191;
    blossom(ctx, pointX, pointY, 3 + rng() * 13, index % 5 === 0 ? "#ce578b" : index % 3 === 0 ? "#fff3f4" : index % 2 ? "#fa88ab" : "#ffced9");
  }
  ctx.restore();
}

export function sakura(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background();
  rect(ctx, vertical(ctx, 0, 437, "#f6cade", "#fff6ec", "#febbd6"), 0, 0, sceneWidth, HEIGHT);
  disc(ctx, "#fff6e5", focus + 97, 254, 110);
  shape(ctx, "#d581a85e", `M0 431L${focus + 215} 234l49 -3L${sceneWidth} 454Z`);
  const tower = focus + 171;
  for (let index = 0; index < 4; index++) {
    const height = 237 + index * 49;
    const rise = 48 + index * 17;
    rect(ctx, "#9c4970", tower - rise * 0.55, height, rise * 1.1, 55);
    rect(ctx, "#ffdfcf", tower - rise * 0.39, height, rise * 0.78, 39);
    for (let slot = -2; slot <= 2; slot++) rect(ctx, "#a34864", tower + slot * 13, height, 3, 39);
    shape(
      ctx,
      "#772947",
      `M${tower - rise} ${height}Q${tower - rise * 0.55} ${height + 6} ${tower} ${height - 27}Q${tower + rise * 0.66} ${height + 10} ${tower + rise} ${height - 4}Q${tower + 0.86 * rise} ${height + 17} ${tower} ${height + 14}Q${tower - rise * 0.92} ${height + 17} ${tower - rise} ${height}Z`
    );
  }
  rect(ctx, "#8d3a5d", tower - 2, 172, 4, 46);
  disc(ctx, "#9f3659", tower, 185, 6);
  const rng = random(724);
  for (let index = 0; index < 137; index++) {
    const treeX = rng() * sceneWidth;
    disc(ctx, index % 2 ? "#e789aa" : "#ffaabe", treeX, 420 - rng() * 34, 14 + rng() * 41);
  }
  rect(ctx, vertical(ctx, 427, 640, "#efa8bb", "#f6d2d0", "#85b8cb"), 0, 426, sceneWidth, 214);
  ripples(ctx, sceneWidth, 428, focus, "#fff5dc87", "#fffbdecb");
  const arch = art.layer(
    focus - 429,
    345,
    858,
    237,
    (brush) => {
      brush.translate(84, 0);
      for (const pos of [82, 244, 449, 612]) {
        const fraction = pos / 682;
        const posY = 140 - 313 * fraction * (1 - fraction);
        rect(brush, "#64263d", pos - 6, posY, 14, 177 - posY);
        rect(brush, "#c45564", pos - 4, posY, 5, 177 - posY);
        disc(brush, "#813c56", pos, 178, 14, 3);
        line(brush, "#fff4ec96", 2, pos - 19, 183, pos + 27, 183);
      }
      stroke(brush, "#68223b", 28, "M-10 144Q313 -15 706 144");
      stroke(brush, "#d1394f", 12, "M-10 136Q313 -23 706 136");
      for (let index = 0; index < 19; index++) {
        const fraction = index / 18;
        const dx = fraction * 682;
        const posY = 135 - 313 * fraction * (1 - fraction);
        rect(brush, "#a42640", dx, posY - 32, 6, 45);
        disc(brush, "#6e223d", dx + 3, posY - 34, 5);
      }
      stroke(brush, "#e33740", 7, "M0 113Q336 -44 691 116");
      for (const side of [-1, 1]) {
        brush.save();
        brush.translate(side === -1 ? 0 : 690, 0);
        brush.scale(-side, 1);
        disc(brush, "#af5570", 0, 164, 75, 19);
        disc(brush, "#6e3a5e", -4, 151, 74, 23);
        disc(brush, "#ac607e", 44, 165, 26, 12);
        for (let index = 0; index < 48; index++) blossom(brush, -64 + rng() * 99, 117 + 40 * rng(), 6 + 15 * rng(), index % 2 ? "#f29cb5" : "#fdc8ce");
        brush.restore();
      }
    },
    art.subject(342, 600)
  );
  if (hasDepth) art.drift(arch, "track", art.pose(-9, 0, -9, 0, -11), art.pose(9, 0, 13, 0, 8));
  const tree = art.layer(-52, -70, 647, 575, (brush) => bough(brush, 0, 0, 1.16), art.root, 0.84);
  tree.style.transformOrigin = "left 90%";
  art.drift(tree, 17, art.pose(0, 14, -20, 0, 0, -3), art.pose(0, -5, 16, 0, 3, 2), art.pose(0, 14, -20, 0, 0, -3));
  const birds = art.layer(focus + 13, 153, 134, 55, (brush) => flock(brush, "#a94b69", 0.69));
  art.drift(birds, 28, move(-65, 21, 7), move(193, -18), move(-65, 21, 7));
  petals(art, false);
}

function locomotive(ctx: Brush) {
  for (let index = 0; index < 5; index++) {
    const posX = index * 119 + 7;
    for (const wheelX of [16, 91]) disc(ctx, "#28161e", posX + wheelX, 62, 9);
    rect(ctx, "#57151a", posX, 26, 116, 36);
    rect(ctx, "#ab3024", posX, 30, 116, 26);
    rect(ctx, "#ffac57", posX, 50, 115, 3);
    for (let slot = 0; slot < 7; slot++) rect(ctx, "#ffe8a2", posX + 5 + slot * 16, 35, 12, 10);
    rect(ctx, "#391826", posX, 21, 116, 7);
  }
  shape(ctx, "#471424", "M602 21H668L693 49V63H602Z");
  rect(ctx, "#eb913b", 611, 27, 44, 14);
  rect(ctx, "#ca4020", 602, 46, 80, 10);
  glow(ctx, 690, 51, 64, 19, "#ffd78ca8");
  disc(ctx, "#fffbb7", 689, 51, 5);
}

export function autumn(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background(0.8);
  rect(ctx, vertical(ctx, 0, 444, "#4c2031", "#cb5434", "#f3a545", "#ffcf76"), 0, 0, sceneWidth, 640);
  disc(ctx, "#ffdda0", focus + 60, 268, 120);
  glow(ctx, focus + 60, 268, 214, 217, "#ffcf769e");
  const rng = random(366);
  for (let slot = 0; slot < 4; slot++) {
    const ink = ["#b94c28", "#943228", "#762424", "#45192a"][slot] ?? "#45192a";
    for (let index = 0; index < sceneWidth + 48; index += 24) {
      const posY = 326 + 35 * slot + 47 * Math.sin(index * 0.012 + slot * 1.72);
      rect(ctx, ink, index, posY, 25, 545 - posY);
      disc(ctx, ink, index, posY, 22 + rng() * 24);
    }
  }
  rect(ctx, vertical(ctx, 451, 640, "#a64a2b", "#802929", "#351023"), 0, 451, sceneWidth, 190);
  ripples(ctx, sceneWidth, 450, focus, "#ee7b374c", "#ffdb74a1");
  const bridge = art.group(0, Math.max(294, HEIGHT - art.clearance * 0.9), sceneWidth, 320);
  art.layer(
    0,
    68,
    sceneWidth,
    251,
    (brush) => {
      rect(brush, "#351526", 0, 4, sceneWidth, 16);
      for (let index = -22; index < sceneWidth + 100; index += 170) {
        shape(brush, "#49202b", `M${index} 17h170V178h-12V95a73 73 0 0 0 -146 0v83h-12Z`);
        stroke(brush, "#682929", 6, `M${index + 8} 159V95a77 77 0 0 1 154 0v64`);
        rect(brush, "#301420", index - 19, 172, 38, 10);
        rect(brush, "#3612218c", index - 14, 183, 28, 52);
      }
    },
    bridge,
    0.82
  );
  const express = art.layer(-764, 1, 763, 71, locomotive, bridge);
  art.animate(express, 18, [{ transform: move(0, 0) }, { transform: move(sceneWidth + 768, 0) }], 2.2);
  if (art.hasDepth) {
    bridge.style.transformOrigin = `${focus}px 164px`;
    art.drift(bridge, "track", art.pose(-29, 0, 159, 0, 8), art.pose(0, 0, 136, 0, -6));
  }
  const canopy = art.layer(
    -95,
    0,
    585,
    640,
    (brush) => {
      const rng = random(134);
      shape(brush, "#321021", "M8 640L110 5L154 -5Q149 179 277 179Q173 203 154 144Q169 422 218 640Z");
      stroke(brush, "#321021", 22, "M127 337Q174 165 466 94M281 153L312 31");
      for (let index = 0; index < 396; index++) {
        const fraction = rng();
        const height = rng() * (253 - 81 * fraction);
        disc(brush, index % 3 ? "#9b221f" : "#bf3421", fraction * 510, height, 4 + rng() * 24);
        disc(brush, index % 3 ? "#e35c1e" : "#ffab3b", fraction * 506, height + 23, 2 + rng() * 7);
      }
    },
    art.root,
    0.82
  );
  art.drift(canopy, 22, art.pose(0, 0, -4), art.pose(-49, -12, 64), art.pose(0, 0, -4));
  petals(art, true);
}
