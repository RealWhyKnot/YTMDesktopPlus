import { HEIGHT, move, type Art } from "./art";
import { disc, glow, line, ramp, random, rect, shape, stars, stroke, vertical, type Brush } from "./paint";

function piano(ctx: Brush) {
  const black = "#170e16";
  const brass = "#df9b52";
  disc(ctx, "#210c168c", 190, 255, 179, 15);
  for (const posX of [53, 194, 306]) {
    shape(ctx, black, `M${posX} 170h21l-6 82h-9Z`);
    line(ctx, brass, 2, posX + 18, 175, posX + 12, 249);
    disc(ctx, brass, posX + 11, 253, 6);
    disc(ctx, black, posX + 11, 253, 3);
  }
  stroke(ctx, black, 9, "M152 168V222H184V170");
  stroke(ctx, brass, 3, "M163 179V221L177 228H156");
  const lid = "M26 24Q96 5 158 18L335 107L307 123L102 42L27 34Z";
  shape(ctx, vertical(ctx, 0, 102, "#160c12", "#451820", "#140b12"), lid);
  stroke(ctx, brass, 2.8, "M26 24Q96 5 158 18L335 107");
  line(ctx, "#150a13", 6, 107, 123, 81, 34);
  line(ctx, brass, 1.6, 110, 123, 84, 35);
  shape(ctx, black, "M32 121L315 112Q351 115 341 147L326 178H29Z");
  shape(ctx, ramp(ctx, 9, 123, 334, 179, "#110c13", "#382029", "#110a0e", "#52212a", "#170d14"), "M34 129L244 124Q309 112 335 117L334 151L37 165Z");
  line(ctx, brass, 2.5, 28, 121, 305, 112);
  rect(ctx, "#0a080e", 22, 150, 198, 30);
  rect(ctx, "#ffe7cb", 26, 155, 191, 15);
  for (let index = 0; index < 35; index++) {
    const posX = 28 + 5.36 * index;
    line(ctx, black, 0.8, posX, 155, posX, 170);
    if (index % 7 !== 2 && index % 7 !== 6) rect(ctx, "#0b080c", posX - 1.7, 155, 3.4, 10);
  }
  shape(ctx, black, "M105 116L98 77L185 78L190 117Z");
  shape(ctx, "#faddaa", "M103 80Q120 73 140 83Q162 74 180 81L185 111Q160 106 146 115Q130 108 108 112Z");
  for (let index = 0; index < 5; index++)
    for (const posX of [110, 151]) line(ctx, "#633136a6", 1.3, posX + index, 86 + index * 4, posX + index + 26, 86 + index * 4);
  rect(ctx, brass, 37, 177, 171, 2);
  line(ctx, brass, 2, 218, 177, 325, 171);
  rect(ctx, black, 0, 211, 80, 13);
  for (const posX of [7, 66]) rect(ctx, black, posX, 222, 6, 34);
}

function curtain(ctx: Brush, isRight: boolean) {
  if (isRight) {
    ctx.translate(470, 0);
    ctx.scale(-1, 1);
  }
  const fabric = "M0 0H461Q442 184 293 391Q278 421 360 640H0Z";
  shape(ctx, "#380716", fabric);
  ctx.save();
  ctx.clip(new Path2D(fabric));
  for (let index = -1; index < 9; index++) {
    const start = index * 64;
    const fold = ramp(ctx, start, 25, start + 59, 42, "#2e0512", "#a02035", "#530b26", "#270819");
    const foldX = start * 0.67;
    shape(
      ctx,
      fold,
      `M${start - 14} 0Q${start - 7} 240 ${foldX} 391Q${foldX - 4} 531 ${start * 0.85} 650h65Q${foldX + 31} 470 ${foldX + 42} 391Q${start + 57} 211 ${start + 70} 0Z`
    );
  }
  rect(ctx, vertical(ctx, 0, 640, "#26041288", "#48061422", "#120418a6"), 0, 0, 466, 640);
  stroke(ctx, "#d9964c", 4, "M450 0Q436 175 285 389Q275 410 351 640");
  for (let step = 0; step < 3; step++) stroke(ctx, step === 1 ? "#eec170" : "#854425", 5, `M151 ${366 + step * 5}Q256 ${426 + step * 5} 302 ${379 + step * 5}`);
  ctx.restore();
  ctx.globalCompositeOperation = "destination-in";
  rect(ctx, ramp(ctx, 0, 0, 146, 0, "#0000", "#000"), 0, 0, 470, 640);
}

export function velvet(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.6);
  rect(ctx, vertical(ctx, 0, HEIGHT, "#180e1c", "#350f24", "#601c2c", "#260d17"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus, 382, 392, 284, "#eb73458c");
  rect(ctx, vertical(ctx, 486, 640, "#481a21", "#30131c", "#160a17"), 0, 486, sceneWidth, 154);
  for (let index = -12; index <= 16; index++) line(ctx, "#ffad6b32", 1, focus + 38 * index, 487, focus + 79 * index, 640);
  glow(ctx, focus, Math.max(525, HEIGHT - art.clearance * 0.13), 333, Math.min(81, art.clearance * 0.32), "#ffb35a84");
  rect(ctx, ramp(ctx, focus - 532, 0, focus + 532, 0, "#150715", "#15071500", "#15071500", "#15071500", "#150715"), 0, 0, sceneWidth, 640);
  const randomLight = random(723);
  for (let index = 0; index < 2; index++) {
    const beam = art.layer(
      focus - 227,
      -73,
      452,
      648,
      (brush) => {
        const light = vertical(brush, 0, 640, "#fff1bebd", "#ffb66234", "#f7a25312");
        shape(brush, light, "M211 8H242L436 599Q230 670 13 599Z");
        for (let slot = 0; slot < 57; slot++) disc(brush, "#ffe1ae91", 196 + randomLight() * 85, 72 + randomLight() * 509, 0.4 + randomLight());
        glow(brush, 220, 598, 221, 47, "#ffad5d5e");
      },
      art.root,
      0.48
    );
    const sign = index ? -1 : 1;
    beam.style.transformOrigin = "50% 0";
    const first = art.pose(144 * sign, 0, 0, 0, 0, sign * 12);
    art.drift(beam, 12.3 + 4 * index, first, art.pose(144 * sign, 0, 14, 2, 0, sign * 31), art.pose(144 * sign, 0, -30, 1, 0, sign * 7), first);
  }
  const instrument = art.group(focus - 181, 255, 365, 276, art.subject(243, 553));
  art.layer(0, 0, 365, 276, piano, instrument);
  if (hasDepth) art.drift(instrument, "track", art.pose(-8, 0, 0, 0, -19), art.pose(7, 0, 16, 0, 12));
  const sheet = art.layer(
    142,
    72,
    47,
    45,
    (brush) => {
      shape(brush, ramp(brush, 0, 0, 47, 40, "#d09b58", "#fff4d1"), "M0 10Q18 2 40 8L44 39Q20 34 4 43Z");
      for (let row = 0; row < 5; row++) line(brush, "#833c2ba1", 1.15, 6 + row, 15 + row * 4, 34 + row, 14 + row * 4);
    },
    instrument
  );
  sheet.style.transformOrigin = "0 95%";
  const turn = (angle: number) => (hasDepth ? `perspective(143px) translateZ(2px) rotateY(${angle}deg)` : `scaleX(${Math.cos((angle * Math.PI) / 180)})`);
  art.animate(sheet, 19.6, [
    { transform: turn(0), opacity: 1 },
    { transform: turn(0), opacity: 1, offset: 0.35, easing: "ease-in-out" },
    { transform: turn(-175), opacity: 1, offset: 0.425 },
    { transform: turn(-175), opacity: 0, offset: 0.45 },
    { transform: turn(0), opacity: 0, offset: 0.94 },
    { transform: turn(0), opacity: 1 },
  ]);
  for (const side of [-1, 1]) {
    const drape = art.layer(side === 1 ? focus + 37 : focus - 507, 0, 470, 640, (brush) => curtain(brush, side === 1), art.root, 0.68);
    const opened = art.pose(168 * side, 0, 0, 0, side * 6);
    const closed = art.pose(-32 * side, 0, 0, 0, 0);
    art.animate(drape, "track", [
      { transform: closed, easing: "ease-out" },
      { transform: opened, offset: 0.12 },
      { transform: art.pose(189 * side, 0, 28, 0, side * 8), offset: 0.87, easing: "ease-in-out" },
      { transform: closed },
    ]);
  }
  const dust = art.layer(focus - 187, 72, 400, 336, (brush) => stars(brush, 391, 313, 117, "#ffcd85"));
  art.drift(dust, 23, move(-50, -40), move(45, 98, -13), move(-50, -40));
}
