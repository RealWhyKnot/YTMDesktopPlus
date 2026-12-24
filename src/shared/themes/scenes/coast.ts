import { HEIGHT, move, type Art } from "./art";
import { flock, ripples } from "./landscape";
import { disc, glow, line, ramp, random, rect, shape, stroke, vertical, type Brush } from "./paint";

function harbor(art: Art, posY: number, isSummer: boolean) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background(0.85);
  rect(ctx, vertical(ctx, 0, posY, isSummer ? "#6ccef1" : "#8ccedc", "#ffecb2", "#fff3ca"), 0, 0, sceneWidth, HEIGHT);
  const sun = focus + (isSummer ? 149 : -66);
  glow(ctx, sun, posY - 122, 273, 240, "#ffdb70dc");
  disc(ctx, "#fffeec", sun, posY - 119, 87);
  const rng = random(597);
  for (let index = 0; index < 31; index++) {
    const base = rng() * posY;
    const pointX = rng() * sceneWidth;
    rect(ctx, ramp(ctx, pointX, base, pointX + 239, base, "#fffef400", "#fffef4ab", "#fffef400"), pointX, base, 239, rng() * 3 + 0.6);
  }
  for (const [side, color] of [
    [-1, "#629795"],
    [1, "#64989e"],
  ] as const) {
    ctx.save();
    if (side === 1) {
      ctx.translate(sceneWidth, 0);
      ctx.scale(-1, 1);
    }
    const size = side === -1 ? focus : sceneWidth - focus;
    const length = size * 0.77;
    const height = isSummer ? 82 : 123;
    ctx.translate(0, posY);
    ctx.scale(length / 344, height / 122);
    shape(ctx, color, "M0 -121Q51 -114 76 -92Q121 -113 165 -71Q204 -87 257 -33Q303 -25 344 1H0Z");
    shape(ctx, "#346d69", "M0 -85Q66 -71 110 -46T308 2H0Z");
    for (let index = 0; index < 46; index++) {
      const dx = rng() * 235;
      const dh = (1 - dx / 256) * rng() * 75 + 9;
      const ink = index % 3 ? "#fae1b2" : "#fff7d7";
      rect(ctx, ink, dx, -dh, 26, dh);
      shape(ctx, "#e6764a", `M${dx - 2} ${-dh}l14 -10l16 10Z`);
      rect(ctx, "#5c716e", dx + 5, -dh + 5, 4, 7);
      rect(ctx, "#5c716e", dx + 14, -dh + 5, 4, 7);
    }
    ctx.restore();
  }
  rect(ctx, vertical(ctx, posY, 640, "#199cb4", "#12a2b8", "#52c9c1", "#0a727f"), 0, posY, sceneWidth, HEIGHT - posY);
  glow(ctx, sun, posY + 2, 193, 278, "#fff5ab91");
  ripples(ctx, sceneWidth, posY, sun, "#bdffff75", "#fff6cbcd");
  const birds = art.layer(focus - 155, 145, 180, 70, (brush) => flock(brush, "#274f58"));
  art.drift(birds, 27, move(-31, 70, 7), move(240, -14, -11), move(-31, 70, 7));
  const reflection = art.layer(sun - 121, posY, 247, HEIGHT - posY, (brush) => {
    for (let index = 0; index < 94; index++) {
      const distance = rng() ** 2;
      rect(brush, "#fffadcbe", 108 + (rng() - 0.5) * (50 + 136 * distance), distance * (HEIGHT - posY - 3), 12 + distance * 18, 1.3 + distance * 2);
    }
  });
  art.animate(reflection, 4.6, [
    { transform: move(7, 0), opacity: 1 },
    { transform: move(-8, 6), opacity: 0.33 },
    { transform: move(7, 0), opacity: 1 },
  ]);
}

function hull(ctx: Brush) {
  shape(ctx, "#16565f", "M15 246L296 243Q263 279 224 279L51 277Z");
  shape(ctx, "#fcf3c7", "M6 241Q176 256 307 234L299 245Q176 269 17 253Z");
  line(ctx, "#c74223", 7, 43, 262, 261, 262);
  rect(ctx, "#184958", 114, 12, 5, 233);
  stroke(ctx, "#21576b", 1.8, "M15 246L116 10L294 240M73 247L114 48L227 244");
  rect(ctx, "#fff8df", 92, 230, 87, 15);
  for (let index = 0; index < 4; index++) rect(ctx, "#2c5055", 99 + index * 19, 234, 11, 8);
}

function sails(art: Art, boat: HTMLElement) {
  const { hasDepth } = art;
  art.layer(0, 0, 308, 285, hull, boat);
  const jib = art.layer(
    28,
    48,
    82,
    182,
    (ctx) => {
      ctx.translate(-28, -48);
      shape(ctx, hasDepth ? ramp(ctx, 26, 89, 105, 171, "#ffcb51", "#fff7cf", "#ffd368") : "#fff9dd", "M104 52Q60 161 32 219Q65 206 106 224Z");
    },
    boat
  );
  const main = art.layer(
    118,
    10,
    157,
    216,
    (ctx) => {
      ctx.translate(-118, -10);
      const sail = "M125 14Q230 109 264 222Q190 205 125 216Z";
      shape(ctx, hasDepth ? ramp(ctx, 123, 0, 240, 0, "#bd321f", "#ff8240", "#e94927") : "#f26029", sail);
      ctx.save();
      ctx.clip(new Path2D(sail));
      for (let slot = 0; slot < 4; slot++)
        stroke(ctx, slot === 0 ? "#ffe7a8" : "#ffb05a", slot === 0 ? 22 : 3, `M100 ${161 - slot * 30}Q196 ${137 - slot * 30} 265 ${170 - slot * 30}`);
      ctx.restore();
      rect(ctx, "#135768", 118, 217, 151, 5);
    },
    boat
  );
  const flag = art.layer(53, 8, 63, 22, (ctx) => shape(ctx, "#d3472a", "M63 0L2 11L21 13L9 20L63 18Z"), boat);
  flag.style.transformOrigin = "right center";
  art.drift(flag, 2.4, move(0, 0, -6), move(0, 0, 9), move(0, 0, -6));
  if (!hasDepth) return;
  main.style.transformOrigin = "left bottom";
  jib.style.transformOrigin = "right bottom";
  art.drift(main, 8.6, "rotateY(-14deg)", "rotateY(-46deg)", "rotateY(-14deg)");
  art.drift(jib, 7.1, "rotateY(33deg)", "rotateY(4deg)", "rotateY(33deg)");
}

export function summer(art: Art) {
  const { width: sceneWidth, focus } = art;
  harbor(art, 419, true);
  const vessel = art.group(focus - 154, 211, 308, 285, art.subject(141, 565));
  const wake = art.layer(
    -75,
    247,
    468,
    121,
    (brush) => {
      const rng = random(363);
      for (let index = 0; index < 112; index++) {
        const posY = rng() * 107;
        const px = 39 + rng() * 369;
        rect(brush, posY > 55 ? "#fff9cbba" : index % 3 ? "#135569b3" : "#f96c33db", px, posY, 4 + rng() * 33, 1 + rng() * 2.6);
      }
    },
    vessel
  );
  art.drift(wake, 4, move(-9, 9), move(10, 3), move(-9, 9));
  const boat = art.group(0, 0, 308, 285, vessel);
  sails(art, boat);
  boat.style.transformOrigin = "50% 90%";
  art.drift(boat, 5.6, art.pose(0, 4, 0, 1, 0, -3), art.pose(0, -5, 4, -4, 5, 4), art.pose(0, 4, 0, 1, 0, -3));
  art.drift(vessel, "track", art.pose(-90, -32, -187, 0, -20), art.pose(12, -4, 33, 0, 4), art.pose(131, -26, -123, 0, 29));
  for (let step = 0; step < 2; step++) {
    const surf = art.layer(-250, Math.max(517, HEIGHT - art.clearance * 0.44) + step * 73, sceneWidth + 255, 112, (brush) => {
      for (let index = 0; index < sceneWidth + 266; index += 120) {
        const rng = random(step + 711);
        shape(brush, step === 0 ? "#0e849497" : "#0862759e", `M${index} 61q83 0 108 -24q-16 16 12 24v36h-120Z`);
        stroke(brush, "#b8fffdaa", 2, `M${index} 61q83 0 108 -24q-16 16 12 24`);
        for (let slot = 0; slot < 14; slot++) rect(brush, "#effff872", index + rng() * 116, 47 + rng() * 54, rng() * 12, 1.6);
      }
    });
    art.animate(surf, 4.8 + step * 2, [{ transform: move(120, 0) }, { transform: move(0, 0) }]);
  }
}

function leaves(ctx: Brush, seed: number) {
  const rng = random(seed);
  for (let index = 0; index < 14; index++) {
    const posY = 325 - index * 19;
    ctx.save();
    ctx.translate(112, posY);
    ctx.rotate(index % 2 ? -1.27 + 0.54 * rng() : 0.66 + 0.6 * rng());
    const radius = 50 + rng() * 46;
    const green = index % 3 ? "#276a47" : "#578e4b";
    shape(ctx, ramp(ctx, 0, 0, -18, -radius, "#144539", green, "#9ebf59"), `M0 0Q-76 ${-radius * 0.52} 0 ${-radius}Q61 ${-radius * 0.32} 0 0`);
    line(ctx, "#c8db6388", 1.5, 0, 0, 0, -radius);
    ctx.restore();
  }
  stroke(ctx, "#435633", 4, "M105 357Q92 205 112 61");
  for (const [posX, posY] of [
    [136, 114],
    [60, 154],
    [125, 255],
  ] as const) {
    disc(ctx, ramp(ctx, posX - 16, posY - 24, posX + 12, posY + 28, "#fff690", "#fdb229", "#be541c"), posX, posY, 24, 28);
    disc(ctx, "#fffda89c", posX - 6, posY - 12, 5, 8);
  }
}

export function daylight(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  harbor(art, 381, false);
  art.layer(0, 0, sceneWidth, HEIGHT, (brush) => {
    rect(brush, ramp(brush, 0, 0, sceneWidth, 0, "#e8cca3", "#fefbea", "#fff6d5"), 0, 0, sceneWidth, HEIGHT);
    brush.globalCompositeOperation = "destination-out";
    for (let index = Math.floor(-focus / 416); index <= Math.ceil((sceneWidth - focus) / 416); index++) {
      brush.beginPath();
      brush.roundRect(focus - 188 + 416 * index, 62, 376, 590, [188, 188, 0, 0]);
      brush.fill();
      if (hasDepth) {
        brush.globalCompositeOperation = "source-over";
        brush.strokeStyle = ramp(brush, focus - 188 + 416 * index, 80, focus + 188 + 416 * index, 390, "#c8914e9e", "#efcc91", "#fffde3");
        brush.lineWidth = 17;
        brush.stroke();
        brush.globalCompositeOperation = "destination-out";
      }
    }
    brush.globalCompositeOperation = "source-over";
    rect(brush, "#fffbe8", 0, 548, sceneWidth, 92);
    rect(brush, "#d8bf99", 0, 546, sceneWidth, 6);
    rect(brush, vertical(brush, 565, 640, "#fff1cc", "#d5b58d"), 0, 565, sceneWidth, 75);
  });
  const plant = art.group(focus - (art.clearance === HEIGHT ? 237 : 142), 116, 220, 471, art.subject(75, 610));
  const citrus = art.layer(0, 0, 224, 380, (brush) => leaves(brush, 81), plant);
  citrus.style.transformOrigin = "50% 100%";
  art.drift(citrus, 11, art.pose(0, 0, 0, 0, -9, -5), art.pose(0, 0, 0, 0, 8, 4), art.pose(0, 0, 0, 0, -9, -5));
  art.layer(
    14,
    347,
    203,
    130,
    (brush) => {
      glow(brush, 99, 111, 98, 17, "#74481b9c");
      shape(brush, hasDepth ? ramp(brush, 28, 0, 166, 0, "#ad4320", "#ec8454", "#ffb267") : "#e2834e", "M26 6H175L154 109Q102 125 47 109Z");
      rect(brush, "#d45c37", 21, 6, 160, 20);
      rect(brush, "#ffb274", 21, 5, 160, 4);
    },
    plant
  );
  if (hasDepth) art.drift(plant, "track", art.pose(-47, 0, -16, 0, 0), art.pose(35, 0, 43, 0, 18));
  const breeze = art.layer(
    focus - 116,
    83,
    548,
    546,
    (brush) => {
      for (let index = 0; index < 5; index++)
        shape(
          brush,
          "#feffe73b",
          `M${375 + index * 34} 1Q${338 + index * 31} 258 ${212 + index * 25} 485L${36 + index * 29} 537Q${261 + index * 32} 227 ${327 + index * 34} 1Z`
        );
    },
    art.root,
    0.55
  );
  breeze.style.transformOrigin = "75% top";
  art.drift(breeze, 14, move(-25, 0, 2), move(44, 0, -11), move(-25, 0, 2));
}
