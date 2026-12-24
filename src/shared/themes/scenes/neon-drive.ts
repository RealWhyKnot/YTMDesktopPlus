import { HEIGHT, move, type Art } from "./art";
import { disc, glow, line, ramp, random, rect, shape, stars, stroke, vertical, type Brush } from "./paint";

function city(ctx: Brush, sceneWidth: number, posX: number, posY: number, hasDepth: boolean) {
  const rng = random(841);
  rect(ctx, vertical(ctx, 0, posY, "#0d0b27", "#302059", "#ae3773", "#ff9c74"), 0, 0, sceneWidth, posY);
  glow(ctx, posX, posY - 97, 470, 350, "#ff5381bc");
  glow(ctx, posX + 525, posY - 85, 400, 330, "#6a40ed9e");
  stars(ctx, sceneWidth, posY * 0.5, 300);
  const sun = Math.min(117, posY * 0.29);
  const sy = posY - sun * 1.36;
  glow(ctx, posX, sy, sun * 1.85, sun * 1.85, "#ffb176ba");
  ctx.save();
  ctx.beginPath();
  ctx.arc(posX, sy, sun, 0, Math.PI * 2);
  ctx.clip();
  const gold = vertical(ctx, sy - sun, sy + sun, "#fffad0", "#ffcb6e", "#ff7482", "#fc37a2");
  rect(ctx, gold, posX - sun, sy - sun, sun * 2, sun * 0.85);
  for (let slotIndex = 0; slotIndex < 11; slotIndex++)
    rect(ctx, gold, posX - sun, sy + sun * (slotIndex * 0.11 - 0.14), sun * 2, sun * (0.101 - slotIndex * 0.008));
  ctx.restore();
  for (let slotIndex = 0; slotIndex < 30; slotIndex++) {
    const pointX = rng() * sceneWidth;
    const pointY = rng() * posY;
    rect(ctx, ramp(ctx, pointX, pointY, pointX + 235, pointY, "#ee8ca400", "#fda3bc42", "#c68fe800"), pointX, pointY, 235, 1 + rng() * 3);
  }
  for (const [index, ink] of ["#7b3a72", "#42215e", "#1a1641", "#100e26"].entries()) {
    for (let pointX = -28; pointX < sceneWidth;) {
      const bw = 9 + Math.round(rng() * (18 + 15 * index));
      const distance = Math.min(1, Math.abs(pointX + bw / 2 - posX) / (310 + 72 * index));
      const top = posY - 12 - Math.round((rng() + 0.3) * (18 + distance * (58 + index * 82)));
      if (index < 2 || Math.abs(posX - pointX - bw / 2) > 82 * (index - 1) + rng() * 60) {
        rect(ctx, ink, pointX, top, bw, posY - top);
        if (rng() > 0.5) rect(ctx, ink, pointX + 3, top - 6, bw * 0.5, 7);
        if (rng() > 0.78) {
          rect(ctx, ink, pointX + 5, top - 31, 1.5, 31);
          disc(ctx, "#ff838b", pointX + 5, top - 31, 1.5);
        }
        const bright = pointX < posX ? "#ff5985" : "#49dbff";
        if (index > 0) {
          if (hasDepth) rect(ctx, bright + "59", pointX < posX ? pointX + bw - 2 : pointX, top, 1.5, posY - top);
          for (let row = top + 5; row < posY; row += 7) {
            if (rng() > 0.73) continue;
            for (let slot = pointX + 3; slot < pointX + bw - 3; slot += 6) {
              if (rng() > 0.64) rect(ctx, rng() > 0.35 ? bright + "75" : "#ffe6a399", slot, row, hasDepth ? 3 : 2, 2);
            }
          }
        }
      }
      pointX += bw + rng() * 4;
    }
  }
  glow(ctx, posX, posY, 190, 86, "#ff53729c");
}

function asphalt(ctx: Brush, sceneWidth: number, posX: number, posY: number, hasDepth: boolean) {
  const rng = random(203);
  const roadHeight = HEIGHT - posY;
  rect(ctx, vertical(ctx, posY, HEIGHT, "#42234d", "#1b1331", "#100e25"), 0, posY, sceneWidth, roadHeight);
  glow(ctx, posX, posY + 4, 135, roadHeight * 1.5, "#ff744784");
  for (const side of [-1, 1]) {
    const tint = side === -1 ? "#ff3ba9" : "#48ceff";
    const edge = posX + side * 680;
    const off = posX + side * 17;
    const outer = side < 0 ? 0 : sceneWidth;
    const reach = (outer - off) / (edge - off);
    shape(ctx, "#110e26", `M${off} ${posY} L${edge} 640 h${side * sceneWidth} V${posY}Z`);
    for (const [height, weight] of [
      [350, 13],
      [412, 3],
      [540, 6],
      [640, 5],
    ] as const) {
      line(ctx, tint + (weight < 4 ? "7d" : "cf"), weight * 0.45, off, posY, outer, posY + ((height - 350) / 290) * roadHeight * reach);
    }
    if (!hasDepth) line(ctx, "#ffc08e99", 2, posX, posY, posX + side * 277, 640);
    if (!hasDepth) {
      for (let slot = 1; slot < 13; slot++) line(ctx, "#c658a969", 1, posX, posY, posX + side * 60 * slot, 640);
      for (let slot = 0; slot < 12; slot++) rect(ctx, "#ff95c32e", 0, posY + Math.pow(1.49, slot) * 3, sceneWidth, 1.4);
    } else {
      for (let slot = 0; slot < 140; slot++) {
        const start = rng() * roadHeight;
        const length = (0.3 + rng()) * 78;
        const ratio = side * (0.48 + 2.8 * rng());
        line(
          ctx,
          ramp(ctx, 0, posY + start, 0, posY + start + length, tint + "00", tint + "28", tint + "00"),
          rng() * 6,
          posX + start * ratio,
          posY + start,
          posX + (start + length) * ratio,
          posY + start + length
        );
      }
      for (let slot = 0; slot < 970; slot++) {
        const fraction = rng();
        const pointY = posY + fraction * roadHeight;
        const pointX = posX + side * (rng() * 615 + 28) * fraction;
        rect(ctx, rng() > 0.38 ? tint + "25" : "#ffa87c29", pointX, pointY, (1 + 21 * fraction) * rng(), 0.4 + rng());
      }
    }
  }
}

function coupe(ctx: Brush) {
  glow(ctx, 198, 149, 184, 27, "#110419");
  disc(ctx, "#0b0716", 200, 144, 147, 14);
  for (const posX of [83, 284]) {
    glow(ctx, posX + 11, 163, 71, 59, "#ff1375a1");
    glow(ctx, posX + 11, 154, 62, 6, "#ff237ca3");
    rect(ctx, "#0d0918", posX, 117, 30, 34);
  }
  shape(
    ctx,
    vertical(ctx, 32, 140, "#c764de", "#512669", "#2c1849", "#0b081d"),
    "M64 83L94 65L118 32Q122 26 153 25L242 25Q258 25 264 32L294 63L331 82L323 136L295 143H90L67 133Z"
  );
  shape(ctx, "#130f26", "M99 67L123 33Q142 29 253 32L287 67Z");
  shape(ctx, ramp(ctx, 102, 33, 286, 62, "#ff3d85", "#5c236e", "#302158", "#54dcfa"), "M105 65L128 35H251L282 65Z");
  for (let slotIndex = 0; slotIndex < 6; slotIndex++) {
    const top = 38 + slotIndex * 5;
    rect(ctx, "#1a1230", 124 - slotIndex * 3.4, top, 132 + slotIndex * 7.6, 3.6);
  }
  shape(ctx, ramp(ctx, 66, 74, 324, 83, "#ff468a", "#57234d", "#2b1b49", "#7165bc", "#62e7fe"), "M64 84L94 65H294L331 82L323 92L70 92Z");
  stroke(ctx, "#ff9cac", 2.6, "M67 87L94 65L120 31Q123 23 184 25");
  stroke(ctx, "#8aeaef", 2.4, "M238 25Q258 25 265 32L295 63L331 82L325 129");
  shape(ctx, "#0d091c", "M67 88L328 88L321 119L72 119Z");
  rect(ctx, "#100b20", 103, 72, 8, 11);
  rect(ctx, "#100b20", 278, 72, 8, 11);
  rect(ctx, "#100b20", 76, 69, 236, 7);
  rect(ctx, "#df86ed", 77, 69, 232, 1.5);
  for (const pointX of [82, 233]) {
    glow(ctx, pointX + 39, 102, 76, 40, "#ff075ac4");
    rect(ctx, "#fc1e65", pointX, 94, 79, 16);
    for (let slotIndex = 0; slotIndex < 4; slotIndex++) {
      rect(ctx, "#ffb898", pointX + 3 + slotIndex * 19, 96, 15, 4);
      rect(ctx, "#ff6585", pointX + 3 + slotIndex * 19, 103, 15, 4);
    }
    glow(ctx, pointX + 40, 98, 123, 2.5, "#ffaf8fbd");
  }
  rect(ctx, "#ede4ef", 177, 103, 36, 15);
  rect(ctx, "#97476a", 182, 108, 26, 4);
  line(ctx, "#b94ba0", 2, 72, 123, 307, 123);
  for (const pointX of [99, 114, 275, 290]) {
    disc(ctx, "#756789", pointX, 136, 7, 5);
    disc(ctx, "#0d0b17", pointX, 136, 5, 3.5);
  }
}

function traffic(art: Art, posX: number, posY: number) {
  const roadScale = (HEIGHT - posY) / 255;
  for (let slotIndex = 0; slotIndex < 4; slotIndex++) {
    const marker = art.layer(
      posX - 310,
      posY + 170 * roadScale,
      620,
      95 * roadScale,
      (ctx) => {
        ctx.scale(1, roadScale);
        shape(ctx, "#ffe6ccaf", "M7 94L113 0H123L24 94ZM613 94L507 0H497L596 94Z");
      },
      art.root,
      0.62
    );
    marker.style.transformOrigin = `310px ${-170 * roadScale}px`;
    const project = (depth: number) => `perspective(190px) translateZ(${depth}px)`;
    art.animate(
      marker,
      4,
      [{ transform: project(-1400), opacity: 0 }, { transform: project(-1025), opacity: 1, offset: 0.25 }, { transform: project(100) }],
      slotIndex
    );
  }
  for (let slotIndex = 0; slotIndex < 3; slotIndex++) {
    for (const side of [-1, 1]) {
      const height = 335 + 189 * roadScale;
      const offset = side * 540 - 148;
      const light = art.layer(
        posX + offset,
        posY - 335,
        296,
        height,
        (ctx) => {
          const pole = 148 + side * 94;
          const head = 148 - side * 53;
          const ink = side < 0 ? "#ff9560" : "#7ff5fa";
          line(ctx, "#151125", 13, pole, height, pole, 77);
          line(ctx, "#151125", 9, pole, 80, head, 67);
          line(ctx, ink, 2, pole - side * 5, height, pole - side * 5, 80);
          line(ctx, ink, 1.5, pole, 84, head, 71);
          glow(ctx, head, 77, 95, 74, ink + "ad");
          glow(ctx, head, 77, 47, 20, ink);
          line(ctx, "#fff5c0", 6, head - side * 16, 76, head + side * 16, 79);
          glow(ctx, pole, height, 51, 41, ink + "ad");
        },
        art.root,
        0.53
      );
      light.style.transformOrigin = `${-offset}px 335px`;
      art.animate(
        light,
        7.5,
        [
          { transform: "perspective(420px) translateZ(-2820px)", opacity: 0 },
          { transform: "perspective(420px) translateZ(-2362.5px)", opacity: 1, offset: 0.15 },
          { transform: "perspective(420px) translateZ(47px)", opacity: 1, offset: 0.94 },
          { transform: "perspective(420px) translateZ(230px)", opacity: 0 },
        ],
        slotIndex * 2.5
      );
    }
  }
  const car = art.group(posX - 200, HEIGHT - 212, 400, 220);
  art.layer(0, 0, 400, 220, coupe, car);
  const lip = art.layer(
    76,
    64,
    236,
    16,
    (ctx) => {
      rect(ctx, ramp(ctx, 0, 0, 236, 0, "#ff80be", "#421635", "#7545cb", "#70d4fb"), 0, 0, 236, 16);
      rect(ctx, "#efc3ff", 0, 0, 236, 2);
    },
    car
  );
  lip.style.transform = "translateZ(13px) rotateX(72deg)";
  const lamps = art.layer(
    64,
    81,
    270,
    38,
    (ctx) => {
      for (const side of [58, 209]) {
        glow(ctx, side, 20, 56, 19, "#ff14658c");
        line(ctx, "#ffe2be", 2, side - 30, 16, side + 30, 16);
      }
    },
    car
  );
  lamps.style.transform = "translateZ(7px)";
  art.animate(lamps, 14.7, [{ opacity: 0.1 }, { opacity: 0.8, offset: 0.23 }, { opacity: 1, offset: 0.27 }, { opacity: 0.15, offset: 0.32 }, { opacity: 0.1 }]);
  car.style.transformOrigin = "50% 100%";
  const turn = (dx: number, depth: number, yaw: number) => art.pose(dx * roadScale, 0, depth, 0, yaw, yaw / 35) + ` scale(${roadScale})`;
  art.drift(car, 14.7, turn(-28, 0, 0), turn(34, 30, 5), turn(31, -100, -3), turn(-9, -30, -5), turn(-28, 0, 0));
}

function arcade(art: Art, posY: number) {
  const size = (HEIGHT - posY) / 255;
  const car = art.layer(
    art.focus - 200,
    posY + 148 * size - 153,
    400,
    363,
    (brush) => {
      for (const side of [-1, 1]) {
        const posX = 200 + side * 86;
        const beam = vertical(brush, 140, 327, "#ff76bdca", "#ff139779", "#fe0c9700");
        shape(brush, beam, `M${posX - 13} 140h26l${side * 94 + 18} 193h-62Z`);
        line(brush, vertical(brush, 143, 315, "#ffc2e2", "#f778be00"), 3, posX, 143, posX + side * 93, 333);
      }
      coupe(brush);
    },
    art.root,
    0.28
  );
  car.style.transformOrigin = "200px 153px";
  car.style.imageRendering = "pixelated";
  const lane = (dx: number, dy: number, scale: number) => move(dx * size, dy * size) + ` scale(${scale * size})`;
  art.drift(car, 18, lane(-21, 0, 0.71), lane(84, -19, 0.6), lane(71, 7, 0.75), lane(-54, 21, 0.81), lane(-21, 0, 0.71));
}

export function neonDrive(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background();
  const posY = HEIGHT - Math.min(255, art.clearance * 0.98);
  city(ctx, sceneWidth, focus, posY, art.hasDepth);
  asphalt(ctx, sceneWidth, focus, posY, art.hasDepth);
  const train = art.layer(-685, posY - 59, 685, 37, (brush) => {
    shape(brush, "#19102c", "M0 9H633L666 22L656 27H0Z");
    rect(brush, "#fc467b", 0, 22, 644, 2);
    for (let slotIndex = 0; slotIndex < 51; slotIndex++) rect(brush, slotIndex % 5 ? "#ffca92" : "#e487ac", slotIndex * 12 + 9, 12, 8, 6);
    glow(brush, 660, 22, 23, 13, "#fc8875");
    disc(brush, "#fff8cf", 662, 22, 3);
  });
  art.animate(train, 18, [{ transform: move(0, 0) }, { transform: move(sceneWidth + 700, 0) }], 3);
  rect(ctx, "#1b0e2f", 0, posY - 32, sceneWidth, 5);
  rect(ctx, "#da629855", 0, posY - 33, sceneWidth, 1);
  for (let slotIndex = 0; slotIndex < sceneWidth; slotIndex += 96) rect(ctx, "#281432", slotIndex, posY - 27, 6, 27);
  const streak = art.layer(0, 35, 242, 80, (brush) => {
    line(brush, ramp(brush, 0, 0, 221, 75, "#66caff00", "#ffe0ce"), 1.7, 0, 0, 221, 75);
    glow(brush, 219, 75, 22, 4, "#ffd2de");
  });
  art.animate(streak, 12.3, [
    { transform: move(focus - 300, 0), opacity: 0 },
    { transform: move(focus - 170, 44), opacity: 1, offset: 0.05 },
    { transform: move(focus + 135, 148), opacity: 0, offset: 0.17 },
    { transform: move(focus + 135, 148), opacity: 0 },
  ]);
  const afterglow = art.layer(focus - 297, posY - 331, 600, 343, (brush) => glow(brush, 297, 197, 296, 143, "#ff596f73"), art.root, 0.47);
  art.animate(afterglow, "track", [
    { opacity: 0.24, transform: move(-29, -52) },
    { opacity: 1, transform: move(28, 30) },
    { opacity: 0.08, transform: move(49, 99) },
  ]);
  if (art.hasDepth) traffic(art, focus, posY);
  else {
    const lane = art.layer(focus - 395, posY + 119, 790, 104, (brush) => {
      brush.translate(-75, -119);
      for (const side of [-1, 1]) {
        line(brush, side < 0 ? "#ff4ab9" : "#71ecee", 6, 470 + side * 210, 122, 470 + side * 378, 218);
        line(brush, "#fff3e2", 2, 470 + side * 215, 122, 470 + side * 390, 218);
      }
    });
    lane.style.transformOrigin = "50% -119px";
    art.animate(lane, 1.95, [
      { transform: "scale(.07)", opacity: 0 },
      { transform: "scale(.55)", opacity: 1, offset: 0.65 },
      { transform: "scale(2.5)", opacity: 0 },
    ]);
    arcade(art, posY);
  }
}
