import { HEIGHT, move, type Art } from "./art";
import { fir, flock, ridge, ripples } from "./landscape";
import { disc, glow, line, random, rect, shape, stars, stroke, vertical, type Brush } from "./paint";

function curtain(ctx: Brush, sceneWidth: number, phase: number, cold: string, warm: string) {
  const rng = random(887);
  const ice = vertical(ctx, -1, 0.06, warm + "00", warm + "34", cold + "84", cold);
  const fade = vertical(ctx, 0, 25, cold, cold + "00");
  const current = ctx.getTransform();
  for (let index = 0; index < sceneWidth; index += 2) {
    const fraction = index / sceneWidth;
    const fold = 0.5 + 0.5 * Math.sin(phase + fraction * 17 + Math.sin(fraction * 10));
    const posY = 226 + 48 * Math.sin(fraction * 7 + phase) + 26 * fold + 12 * Math.sin(fraction * 35 + phase);
    const high = (65 + 117 * fold) * (0.64 + 0.36 * rng());
    const height = Math.min(posY, high);
    const alpha = Math.min(1, Math.sin(Math.PI * fraction) * 2);
    ctx.globalAlpha = alpha * (0.33 + 0.65 * rng());
    ctx.translate(index, posY);
    ctx.scale(1, height);
    rect(ctx, ice, 0, -1, 2.2, 1);
    ctx.scale(1, 1 / height);
    ctx.globalAlpha *= 0.35;
    rect(ctx, fade, 0, 0, 2.2, 25);
    ctx.setTransform(current);
  }
  ctx.globalAlpha = 1;
}

export function aurora(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.8);
  rect(ctx, vertical(ctx, 0, 450, "#060b26", "#17235c", "#425996", "#9efbea"), 0, 0, sceneWidth, HEIGHT);
  stars(ctx, sceneWidth, 335, 1160);
  glow(ctx, focus, 225, 460, 205, "#00edc251");
  const width = Math.min(sceneWidth + 200, 1180);
  for (let index = 0; index < (hasDepth ? 3 : 2); index++) {
    const band = art.layer(
      focus - width * 0.47 + index * 78,
      Math.min(-24, art.clearance * 0.7 - 249) + 27 * index,
      width,
      344,
      (brush) => curtain(brush, width, index * 1.4, index === 0 ? "#9299ff" : index === 1 ? "#27efca" : "#adffd6", index === 0 ? "#d291ff" : "#6070ff"),
      art.root,
      0.52
    );
    const side = index % 2 ? 1 : -1;
    const startPose = art.pose(-76 * side, 0, -85, 0, -13 * side, -4 * side);
    art.drift(
      band,
      17.2 + index * 4.3,
      startPose,
      art.pose(32 * side, -19, 51, 0, 5 * side, 3 * side),
      art.pose(88 * side, 9, 5, 0, 17 * side, 5 * side),
      startPose
    );
  }
  const sky = art.layer(focus - 86, 39, 230, 130, (brush) => {
    line(brush, vertical(brush, 0, 123, "#cdfdff00", "#d9fffc"), 1.5, 0, 0, 214, 116);
    glow(brush, 215, 116, 13, 13, "#e2feff");
  });
  art.animate(
    sky,
    15,
    [
      { transform: move(-214, -100), opacity: 0 },
      { transform: move(-50, -9), opacity: 1, offset: 0.06 },
      { transform: move(163, 102), opacity: 0, offset: 0.1 },
      { opacity: 0, transform: move(163, 102) },
    ],
    12
  );
  art.layer(0, 264, sceneWidth, 376, (brush) => {
    brush.translate(0, -264);
    ridge(brush, sceneWidth, 423, 110, "#273864", "#446497", 4, "#8dacce");
    ridge(brush, sceneWidth, 440, 87, "#101d40", "#1d3151", 531, "#4d729e");
    rect(brush, vertical(brush, 439, 640, "#377aa1", "#153361", "#06162f"), 0, 439, sceneWidth, 204);
    glow(brush, focus, 460, 314, 184, "#38eeab76");
    ripples(brush, sceneWidth, 440, focus, "#83b4f255", "#83ffde67");
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 0 : sceneWidth;
      const length = side < 0 ? focus * 0.48 : sceneWidth * 0.32;
      shape(brush, "#07152a", `M${edge} 428l${-side * length} 74L${edge} 601Z`);
      const rng = random(72);
      for (let index = 0; index < 38; index++) {
        const fraction = rng();
        fir(brush, edge - side * fraction * length, 480 + fraction * 22, (1 - fraction) * (52 + rng() * 96) + 17, "#09142c", "#253d5d");
      }
    }
  });
  const shimmer = art.layer(focus - 239, 442, 482, 188, (brush) => {
    const rng = random(112);
    for (let index = 0; index < 135; index++) rect(brush, "#85ffe495", rng() * 435, rng() ** 2 * 168, 4 + rng() * 34, 0.7 + rng());
  });
  art.animate(shimmer, 6, [
    { opacity: 0.25, transform: move(-25, 0) },
    { opacity: 0.88, transform: move(18, 6) },
    { opacity: 0.25, transform: move(-25, 0) },
  ]);
}

function cabin(art: Art, parent: HTMLElement) {
  const gondola = art.group(-66, 4, 132, 157, parent);
  gondola.style.transformOrigin = "50% 0";
  art.layer(
    0,
    0,
    132,
    157,
    (ctx) => {
      stroke(ctx, "#172234", 6, "M73 0H66V32L49 65");
      rect(ctx, "#263149", 28, 54, 76, 11);
      shape(ctx, "#14253c", "M14 65H118L126 127L116 149Q66 160 16 149L6 127Z");
      shape(ctx, vertical(ctx, 111, 152, "#ff7849", "#cb342b", "#84253a"), "M6 118H126V128L115 148Q66 157 17 148L6 128Z");
      rect(ctx, "#ffa983", 16, 66, 100, 4);
      for (let index = 0; index < 3; index++) {
        rect(ctx, vertical(ctx, 74, 115, "#50829b", "#fce1b8"), 19 + index * 33, 74, 28, 39);
        shape(ctx, "#ffffff45", `M${29 + index * 33} 74h14l-19 34h-4V91Z`);
        if (index !== 1) {
          disc(ctx, "#192f46", 32 + index * 33, 98, 6);
          disc(ctx, "#15233a", 32 + index * 33, 112, 10, 9);
        }
      }
      rect(ctx, "#ffe6ba", 9, 128, 114, 3);
      rect(ctx, "#253449", 45, 138, 42, 3);
    },
    gondola
  );
  if (art.hasDepth) {
    const side = art.layer(
      116,
      67,
      62,
      80,
      (ctx) => {
        rect(ctx, "#192640", 0, 0, 62, 80);
        rect(ctx, "#963333", 0, 51, 62, 29);
        rect(ctx, "#417294", 8, 8, 46, 35);
      },
      gondola
    );
    side.style.transformOrigin = "left";
    side.style.transform = "rotateY(84deg)";
  }
  const startPose = art.pose(0, 0, 0, 0, -23, -2);
  art.drift(gondola, 4.8, startPose, art.pose(0, 0, 0, 0, -18, 3), startPose);
}

export function drift(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background();
  rect(ctx, vertical(ctx, 0, 415, "#102e50", "#558ba2", "#f2b59c", "#ffebc6"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus + 67, 262, 310, 220, "#ffc290");
  disc(ctx, "#fff1cb", focus + 67, 260, 72);
  ridge(ctx, sceneWidth, 465, 212, "#47667f", "#d4938f", 719, "#ffdbb7");
  ridge(ctx, sceneWidth, 538, 233, "#2a4360", "#778fab", 95, "#b7d1d6");
  rect(ctx, vertical(ctx, 327, 548, "#638eaf00", "#88b7c87d"), 0, 325, sceneWidth, 238);
  ridge(ctx, sceneWidth, 651, 236, "#0b223c", "#314863", 224, "#628e9f");
  const rng = random(119);
  for (let index = 0; index < 109; index++) {
    const fraction = rng();
    fir(ctx, sceneWidth * fraction, 644, 45 + 155 * (0.5 + 0.5 * Math.cos(fraction * 7)) * rng(), "#0a2035", art.hasDepth ? "#416581" : undefined);
  }
  const mist = art.layer(focus - 375, 357, 812, 145, (brush) => {
    for (let index = 0; index < 46; index++) glow(brush, 110 + rng() * 590, 54 + rng() * 47, 103, 39, "#e7dfd633");
  });
  art.drift(mist, 31, move(-163, 0), move(145, 20), move(-163, 0));
  const birds = art.layer(focus + 51, Math.min(178, art.clearance * 0.5), 178, 70, (brush) => flock(brush, "#162439"));
  art.drift(birds, "track", move(-67, 57, -3), move(80, -64, 3), move(374, 0, 10));
  const size = Math.min(1, art.clearance / 259);
  const slope = 0.18 * size;
  const start = Math.min(154, art.clearance * 0.19) - focus * slope;
  line(ctx, "#132640", 3, 0, start, sceneWidth, start + slope * sceneWidth);
  line(ctx, "#16243c", 1, 0, start - 6, sceneWidth, start + slope * sceneWidth - 6);
  const car = art.group(focus, start + slope * focus, 0, 0);
  const rig = art.group(0, 0, 0, 0, car);
  rig.style.transform = `scale(${size})`;
  cabin(art, rig);
  const travel = Math.min(focus * 0.52, 223);
  art.drift(car, 29.6, move(-travel, -travel * slope), move(travel, travel * slope), move(-travel, -travel * slope));
  if (art.hasDepth) {
    const near = art.layer(-80, 412, sceneWidth + 160, 228, (brush) => {
      for (let index = 0; index < 44; index++) {
        const fraction = rng();
        const height = (0.56 + 0.44 * Math.cos(fraction * 6.28)) * (70 + rng() * 153);
        fir(brush, fraction * (sceneWidth + 160), 232, height, "#081728", "#203851");
      }
    });
    art.drift(near, 31, art.pose(-68, 0, 0), art.pose(71, 0, -8), art.pose(-68, 0, 0));
  }
}
