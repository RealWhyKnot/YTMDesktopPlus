import { HEIGHT, move, type Art } from "./art";
import { ripples } from "./landscape";
import { disc, glow, line, ramp, random, rect, shape, stars, stroke, vertical, type Brush } from "./paint";

function spire(ctx: Brush, posX: number, posY: number, width: number, height: number, lean: number) {
  ctx.save();
  ctx.translate(posX, posY);
  ctx.transform(1, 0, lean, 1, 0, 0);
  const radius = width * 0.5;
  rect(ctx, "#180d28", -radius, -height, width, height);
  rect(ctx, "#2f163b", -radius, -height, radius * 0.55, height);
  rect(ctx, "#100d22", -radius - 5, -height, width + 10, 9);
  const tower = `M${-radius - 13} ${-height}Q-12 ${-height - width * 0.44} 0 ${-height - width * 1.61}Q13 ${-height - width * 0.44} ${radius + 13} ${-height}Z`;
  shape(ctx, "#150d23", tower);
  stroke(ctx, "#ee916e82", 1.5, tower);
  line(ctx, "#160d24", 2, 0, -height - width, 0, -height - width * 1.61 - 18);
  disc(ctx, "#200d26", 0, -height - width * 1.61 - 12, 4);
  for (let index = 0; index < height - 48; index += 52) {
    for (const side of [-1, 1]) {
      const offset = radius * 0.45 * side;
      const top = -height + 14 + index;
      const trim = `M${offset - 6} ${top + 26}v-19l6 -8l6 8v19Z`;
      glow(ctx, offset, top + 13, 20, 32, "#ed4a1a87");
      shape(ctx, vertical(ctx, top, top + 24, "#ff741c", "#ffdc5f"), trim);
      rect(ctx, "#602035", offset - 1, top + 5, 2, 22);
      rect(ctx, "#602035", offset - 7, top + 10, 14, 2);
    }
  }
  ctx.restore();
}

function bat(art: Art) {
  const colony = art.layer(-352, 95, 334, 147, (ctx) => {
    const rng = random(543);
    for (let index = 0; index < 17; index++) {
      ctx.save();
      const fraction = rng();
      ctx.translate(41 + fraction * 248, 15 + rng() * 108);
      ctx.rotate(0.5 - fraction);
      ctx.scale(0.16 + 0.22 * fraction, 0.16 + 0.32 * rng());
      shape(
        ctx,
        "#251533",
        "M-64 -21Q-30 -23 -11 0L-5 -9L0 -3L8 -9L11 0Q30 -23 64 -21Q46 -13 45 7Q36 1 29 16Q12 10 0 28Q-9 10 -29 16Q-36 1 -45 7Q-46 -13 -64 -21"
      );
      ctx.restore();
    }
  });
  art.animate(colony, 21, [{ transform: move(0, 146, -9) }, { transform: move(art.width * 0.56, 6, 9) }, { transform: move(art.width + 382, 54, -7) }], 6);
  const body = art.group(art.focus - 80, Math.min(180, art.clearance * 0.28), 160, 65);
  for (const side of [-1, 1]) {
    const wing = art.layer(
      side === 1 ? 78 : 0,
      0,
      82,
      64,
      (ctx) => {
        if (side === -1) {
          ctx.translate(82, 0);
          ctx.scale(-1, 1);
        }
        shape(ctx, vertical(ctx, 0, 60, "#0b0817", "#39142b"), "M0 32Q25 1 38 5Q56 9 81 0Q61 13 63 36Q44 22 36 47Q23 36 0 60Z");
        stroke(ctx, "#dc6d3a80", 1.7, "M0 32Q28 0 38 5Q58 8 81 0M36 5L36 47M36 5L63 36");
      },
      body
    );
    wing.style.transformOrigin = side === 1 ? "0 50%" : "100% 50%";
    const beat = (angle: number) => (art.hasDepth ? `rotateY(${angle * side}deg)` : move(0, 0, angle * side * 0.48));
    art.drift(wing, 0.72, beat(-46), beat(39), beat(-46));
  }
  art.layer(67, 14, 26, 56, (ctx) => shape(ctx, "#0c0817", "M2 1L13 9L24 1Q27 31 13 55Q-1 31 2 1"), body);
  const origin = art.pose(-257, 63, -461, 33, 31, -26);
  art.drift(body, 16, origin, art.pose(128, -91, -60, 14, 15, 17), art.pose(217, 71, -173, 24, -18, 33), art.pose(-42, 123, 308, 27, -26, -19), origin);
}

function jack(ctx: Brush, posX: number, posY: number, size: number) {
  ctx.save();
  ctx.translate(posX, posY);
  ctx.scale(size, size);
  glow(ctx, 0, 0, 89, 72, "#ff66107e");
  shape(ctx, "#211126", "M-6 -29Q-9 -56 11 -58L16 -48Q2 -46 5 -34");
  for (const index of [-2, 2, -1, 1, 0])
    disc(ctx, ramp(ctx, index * 17 - 24, -29, index * 17 + 12, 28, "#ff903d", "#c43710", "#71122f"), index * 17, 0, 19, 39 - Math.abs(index) * 3);
  shape(ctx, "#ffeb65", "M-32 -24L-10 -7L-32 -4ZM32 -24L10 -7L32 -4ZM-36 3L-18 11L-13 8L-6 16L4 12L10 16L18 8L23 10L36 3Q5 42 -36 3");
  ctx.restore();
}

function grove(art: Art) {
  for (const side of [-1, 1]) {
    const width = Math.min(382, (side < 0 ? art.focus : art.width - art.focus) * 0.81);
    if (width < 98) continue;
    const boughs = art.layer(
      side === -1 ? -63 : art.width - width + 63,
      70,
      width,
      591,
      (brush) => {
        if (side === 1) {
          brush.translate(width, 0);
          brush.scale(-1, 1);
        }
        brush.scale(width / 382, 1);
        const ink = vertical(brush, 0, 585, "#1b0d27", "#080818");
        const tree =
          "M0 585Q170 544 118 399L91 304L97 206L34 151L0 143V95L62 128L104 176L125 103L210 56L230 0L223 63L155 118L136 195L177 147L255 136L336 59L272 147L189 168L138 246L151 338L177 284L274 248L315 186L288 259L199 307Q169 388 185 448Q200 519 382 585Z";
        shape(brush, ink, tree);
        stroke(brush, "#fd703d78", 2, tree);
        shape(
          brush,
          ink,
          "M46 133L65 61L76 129ZM150 118L126 45L74 17L132 39L171 105ZM214 67L309 22L223 51ZM286 113L300 28L300 103ZM321 86L381 71L326 78ZM215 157L277 191L315 165L277 198L200 161ZM251 263L351 283L379 259L352 276L282 254Z"
        );
        for (const offset of [132, 148]) {
          glow(brush, offset, 245, 14, 11, "#ff59246b");
          disc(brush, "#ffcf5f", offset, 245, 4.6, 2.2);
        }
      },
      art.root,
      0.72
    );
    boughs.style.transformOrigin = side < 0 ? "0 100%" : "100% 100%";
    const start = art.pose(-23 * side, 0, 44, 1, -4 * side);
    art.drift(boughs, 27, start, art.pose(24 * side, 4, -28, -1, 8 * side), start);
  }
}

export function halloween(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background();
  rect(ctx, vertical(ctx, 0, 500, "#140e30", "#602553", "#cf4756", "#f4854a"), 0, 0, sceneWidth, HEIGHT);
  stars(ctx, sceneWidth, 251, 245);
  const moon = Math.min(226, art.clearance * 0.57);
  glow(ctx, focus - 24, moon, 399, 336, "#ffab5fb8");
  disc(ctx, vertical(ctx, 0, moon * 1.8, "#fff3b3", "#ffa134"), focus - 24, moon, Math.min(157, moon * 0.86));
  const rng = random(17);
  for (let slot = 0; slot < 4; slot++) {
    const posY = 361 + slot * 33;
    for (let row = -41; row < sceneWidth + 68; row += 54) disc(ctx, slot < 2 ? "#662449" : "#391336", row, posY + rng() * 53, 67, 25 + rng() * 73);
  }
  const hill = vertical(ctx, 397, 644, "#211029", "#09091d");
  rect(ctx, hill, 0, 460, sceneWidth, 183);
  disc(ctx, hill, focus, 509, 382, 113);
  const size = Math.min(1, art.clearance / 588);
  ctx.save();
  ctx.translate(focus * (1 - size), HEIGHT * (1 - size));
  ctx.scale(size, size);
  spire(ctx, focus - 69, 415, 61, 155, -0.083);
  spire(ctx, focus + 87, 414, 57, 126, 0.067);
  spire(ctx, focus + 12, 409, 82, 198, 0.035);
  ctx.save();
  ctx.translate(focus, 414);
  shape(ctx, "#170e22", "M-36 0V-54L7 -100L53 -54V0Z");
  shape(ctx, vertical(ctx, -53, 0, "#fd5216", "#ffcf5d"), "M-14 0V-31Q7 -79 29 -31V0Z");
  shape(ctx, vertical(ctx, 0, 231, "#ff9c5a", "#a42c30", "#3e1231"), "M-14 0H29C94 77 -127 115 110 226H-154C-189 103 62 67 -14 0");
  glow(ctx, 8, -4, 77, 49, "#ffbb44c9");
  jack(ctx, -173, 106, 0.76);
  jack(ctx, 93, 112, 0.93);
  jack(ctx, -236, 150, 1.32);
  ctx.restore();
  ctx.restore();
  const fog = art.layer(
    focus - 510,
    HEIGHT - 315 * size,
    948,
    202,
    (brush) => {
      for (let index = 0; index < 26; index++) glow(brush, rng() * 724 + 112, rng() * 71 + 74, 109, 17 + rng() * 33, "#fc927029");
    },
    art.root,
    0.62
  );
  art.drift(fog, 18, move(-164, -35), move(117, 17), move(-164, -35));
  if (art.hasDepth) {
    const flames = art.layer(
      focus - 339 * size,
      HEIGHT - 200 * size,
      513 * size,
      182 * size,
      (brush) => {
        brush.scale(size, size);
        glow(brush, 166, 80, 52, 46, "#ff8c2ca0");
        glow(brush, 432, 86, 60, 48, "#ff671ba0");
        glow(brush, 103, 124, 88, 58, "#ff671b99");
      },
      art.root,
      0.66
    );
    art.animate(flames, 3.6, [{ opacity: 0.45 }, { opacity: 1 }, { opacity: 0.6 }, { opacity: 0.85 }, { opacity: 0.35 }, { opacity: 0.52 }, { opacity: 0.45 }]);
    grove(art);
  }
  bat(art);
}

function burst(art: Art, posX: number, posY: number, size: number, ink: string, delay: number) {
  const rng = random(Math.round(size * 7));
  const distance = Math.min(1, art.clearance / 394);
  posY *= distance;
  size *= distance;
  const trail = art.layer(posX - 16, posY, 32, 132, (ctx) => {
    shape(ctx, vertical(ctx, 0, 114, ink, ink + "00"), "M14 0H18L16 129Z");
    glow(ctx, 16, 13, 16, 13, ink);
    disc(ctx, "#fff7ec", 16, 11, 3);
  });
  const period = 7.7;
  art.animate(
    trail,
    period,
    [
      { transform: move(8, 390 - posY), opacity: 0, easing: "cubic-bezier(.18,.54,.57,.93)" },
      { opacity: 1, offset: 0.019 },
      { transform: move(0, -10), opacity: 1, offset: 0.127 },
      { opacity: 0, offset: 0.14 },
      { opacity: 0, transform: move(0, -10) },
    ],
    delay
  );
  const shell = art.layer(
    posX - size,
    posY - size,
    size * 2,
    size * 2,
    (ctx) => {
      ctx.translate(size, size);
      glow(ctx, 0, 0, size, size, ink + "43");
      const trailInk = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      trailInk.addColorStop(0, ink + "00");
      trailInk.addColorStop(0.53, ink + "2a");
      trailInk.addColorStop(1, ink + "d9");
      ctx.strokeStyle = trailInk;
      ctx.lineWidth = 1.3;
      for (let index = 0; index < 110; index++) {
        const radius = (0.37 + 0.56 * rng() ** 0.38) * size;
        const theta = index * 2.4;
        const offsetX = radius * Math.cos(theta);
        const offsetY = radius * Math.sin(theta);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(offsetX * 0.5, offsetY * 0.5 - radius * 0.12, offsetX, offsetY);
        ctx.stroke();
        disc(ctx, ink, offsetX, offsetY, rng() * 1.9 + 0.65);
        disc(ctx, "#fff9e9", offsetX, offsetY, 1);
        if (index % 3 === 0) glow(ctx, offsetX, offsetY, 9, 9, ink + "d7");
        for (let slot = 0; slot < 4; slot++) {
          const fraction = 0.6 + rng() * 0.37;
          disc(ctx, ink, offsetX * fraction, offsetY * fraction - radius * 0.24 * fraction * (1 - fraction), rng() + 0.28);
        }
      }
    },
    art.root,
    0.9
  );
  if (art.hasDepth && size >= 97) {
    const sparks = art.layer(posX - size * 0.65, posY - size * 0.65, size * 1.3, size * 1.3, (brush) => {
      const rng = random(321);
      const middle = size * 0.65;
      for (let index = 0; index < 52; index++) {
        const theta = 2.4 * index;
        const length = middle * (0.35 + 0.55 * rng());
        const dx = middle + Math.cos(theta) * length;
        const dy = middle + Math.sin(theta) * length;
        glow(brush, dx, dy, 7, 7, ink);
        disc(brush, "#fffdec", dx, dy, 1.9);
      }
    });
    const flare = (angle: number, depth: number, drop: number, scale: number) => art.pose(0, drop, depth, angle, 0, angle * -0.7) + ` scale(${scale})`;
    art.animate(
      sparks,
      period,
      [
        { transform: flare(55, -137, 0, 0.02), opacity: 0 },
        { transform: flare(55, -137, 0, 0.02), opacity: 0, offset: 0.22 },
        { transform: flare(23, 8, 1, 0.37), opacity: 1, offset: 0.24, easing: "ease-out" },
        { transform: flare(6, 131, 25, 0.85), opacity: 0.87, offset: 0.34 },
        { transform: flare(-22, 248, 93, 1.32), opacity: 0, offset: 0.51 },
        { transform: flare(-22, 248, 93, 1.32), opacity: 0 },
      ],
      delay
    );
  }
  const expand = (spread: number, fall: number) => art.pose(0, fall, 0, 0, art.hasDepth ? 37 * (1 - spread) : 0, 12 * spread) + ` scale(${spread})`;
  art.animate(
    shell,
    period,
    [
      { opacity: 0, transform: expand(0.01, 0) },
      { opacity: 0, transform: expand(0.01, 0), offset: 0.12 },
      { opacity: 1, transform: expand(0.16, 0), offset: 0.146, easing: "ease-out" },
      { opacity: 0.92, transform: expand(0.81, 9), offset: 0.29 },
      { opacity: 0.73, transform: expand(0.96, 29), offset: 0.4 },
      { opacity: 0, transform: expand(1.08, 90), offset: 0.58 },
      { opacity: 0, transform: expand(1.08, 90) },
    ],
    delay
  );
  const water = art.layer(
    posX - size,
    441,
    size * 2,
    199,
    (ctx) => {
      glow(ctx, size, 42, size * 0.86, 132, ink + "4d");
      for (let index = 0; index < 170; index++) {
        const dx = size * (1 + (rng() + rng() - 1) * 0.72);
        const dy = rng() * 194;
        rect(ctx, ink + "af", dx, dy, rng() * 19 + 4, rng() * 1.9);
      }
    },
    art.root,
    0.75
  );
  art.animate(
    water,
    period,
    [
      { opacity: 0 },
      { opacity: 0, offset: 0.118 },
      { opacity: 1, offset: 0.165 },
      { opacity: 0.6, offset: 0.27 },
      { opacity: 0, offset: 0.51 },
      { opacity: 0 },
    ],
    delay
  );
}

export function newYear(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background();
  const rng = random(520);
  rect(ctx, vertical(ctx, 0, 447, "#040820", "#161544", "#4a3573", "#eb6095"), 0, 0, sceneWidth, HEIGHT);
  stars(ctx, sceneWidth, 356, 569);
  for (const [index, ink] of ["#532960", "#2a194b", "#0b0e2a"].entries()) {
    for (let slot = -7; slot < sceneWidth;) {
      const width = 10 + rng() * 33;
      const top = 433 - (25 + rng() ** 2 * 99) * (1.24 - index * 0.28);
      rect(ctx, ink, slot, top, width, 442 - top);
      if (rng() < 0.42) rect(ctx, ink, slot + width * 0.4, top - 18, width * 0.26, 21);
      if (top < 343) {
        rect(ctx, ink, slot + width * 0.5, top - 41, 2, 41);
        disc(ctx, "#ff547e", slot + width * 0.5, top - 42, 1.6);
      }
      for (let yy = top + 4; yy < 428; yy += 7) {
        for (let xx = slot + 3; xx < slot + width - 1; xx += 6) if (rng() > 0.48) rect(ctx, rng() < 0.67 ? "#8bafff8c" : "#ffa984bf", xx, yy, 2.7, 3);
      }
      slot += width + rng() * 5;
    }
  }
  rect(ctx, vertical(ctx, 439, 640, "#432654", "#141635", "#0c0d26"), 0, 439, sceneWidth, 203);
  for (let slot = 0; slot < sceneWidth; slot += 18) {
    glow(ctx, slot, 434, 18, 14, "#ff903b9c");
    disc(ctx, "#ffedb5", slot, 435, 2);
  }
  ripples(ctx, sceneWidth, 444, focus, "#b781fe5e", "#f7a47889");
  burst(art, focus - 164, 211, 95, "#ff8fa9", 2.72);
  burst(art, focus + 206, 179, 145, "#7298ff", 0.54);
  burst(art, focus, 184, 175, "#ffcb71", 1.97);
  burst(art, focus + 97, 217, 115, "#e799ff", 5.64);
  burst(art, focus - 128, 160, 108, "#71f8ff", 4.06);
}
