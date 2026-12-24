import { HEIGHT, move, type Art } from "./art";
import { flock } from "./landscape";
import { radial } from "./hardware";
import { disc, glow, line, ramp, random, rect, shape, stroke, vertical, type Brush } from "./paint";

function mill(art: Art) {
  const { focus, hasDepth } = art;
  const tower = art.group(focus - 169, 116, 338, 412, art.subject(74, 555));
  if (hasDepth) art.drift(tower, "track", art.pose(27, 0, 0, 0, -19), art.pose(-32, 3, 23, 0, 12));
  art.layer(
    36,
    89,
    266,
    289,
    (ctx) => {
      const plaster = hasDepth ? ramp(ctx, 46, 0, 198, 0, "#b99462", "#fff5cb", "#f2dfa8", "#a67c59") : "#ffedbc";
      shape(ctx, plaster, "M86 83H181L209 274H55Z");
      shape(ctx, "#902d1b", "M64 89Q77 75 91 44Q128 2 173 42Q184 71 200 89Z");
      rect(ctx, "#54271e", 87, 82, 94, 13);
      for (const posY of [119, 185]) {
        rect(ctx, "#514033", 105, posY, 22, 27);
        rect(ctx, "#efe9c9", 114, posY, 3, 27);
        rect(ctx, "#efe9c9", 105, posY + 12, 22, 2);
      }
      rect(ctx, "#7c3320", 143, 225, 32, 49);
      for (let index = 0; index < 17; index++) rect(ctx, "#713425", 38 + 12 * index, 148, 4, 26);
      rect(ctx, "#793d30", 34, 148, 200, 5);
      rect(ctx, "#54281c", 31, 171, 205, 11);
      for (let index = 0; index < 5; index++) line(ctx, "#552518", 5, 40 + 45 * index, 181, 62 + 34 * index, 199);
    },
    tower
  );
  const blades = art.layer(
    0,
    0,
    338,
    338,
    (brush) => {
      radial(brush, 169, 169, 4, () => {
        rect(brush, "#563329", -5, -159, 10, 159);
        rect(brush, "#fff5c6", 0, -158, 36, 99);
        for (let slot = 0; slot < 10; slot++) rect(brush, "#965434", 0, -159 + slot * 11, 37, 3);
        for (let slot = 0; slot < 3; slot++) rect(brush, "#6c3b29", 11 + slot * 12, -159, 2.8, 102);
      });
      disc(brush, "#723a29", 169, 169, 19);
      disc(brush, "#d27633", 169, 169, 13);
      disc(brush, "#ffe590", 169, 169, 6);
    },
    tower
  );
  if (hasDepth) {
    const face = art.group(0, 0, 338, 338, tower);
    face.style.transform = "translateZ(42px)";
    face.append(blades);
  }
  art.spin(blades, 14.8, 22);
}

function field(ctx: Brush, sceneWidth: number, seed: number) {
  const rng = random(seed);
  for (let index = 0; index < 381; index++) {
    const posX = rng() * sceneWidth;
    const radius = 2 + rng() ** 2 * 12;
    const posY = 50 + rng() * 116 + radius;
    const color = index % 7 === 0 ? "#ff6941" : index % 4 === 0 ? "#ffc242" : "#fffbea";
    stroke(ctx, "#638c35", 2, `M${posX} ${posY + 89}q15 -52 1 -89`);
    radial(ctx, posX, posY, 7, () => disc(ctx, color, 0, radius * 0.52, radius * 0.29, radius * 0.65));
    disc(ctx, "#ffb622", posX, posY, 0.38 * radius);
  }
}

export function spring(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background(0.65);
  rect(ctx, vertical(ctx, 0, 400, "#91dfe1", "#e6f8da", "#ffedb4"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus + 89, 252, 243, 212, "#fff2b7");
  disc(ctx, "#fffce7", focus + 89, 249, 83);
  for (let index = 0; index < 3; index++) {
    const offset = 336 + index * 36;
    const path = `M0 ${offset + 27} Q${focus * 0.79} ${offset - 59 + index * 37} ${focus + 183} ${offset + 20}T${sceneWidth} ${offset - 19}V640H0Z`;
    shape(ctx, ["#76b491", "#a1c867", "#7aa84d"][index] ?? "#7aa84d", path);
  }
  const birds = art.layer(focus - 172, 80, 186, 90, (brush) => flock(brush, "#447871"));
  art.drift(birds, 41, move(-20, 10), move(315, 62, 6), move(-20, 10));
  const cloud = art.layer(focus - 417, 87, 414, 112, (brush) => {
    for (const [posX, posY, radius] of [
      [84, 68, 32],
      [161, 56, 51],
      [217, 71, 26],
      [289, 68, 38],
    ] as const)
      disc(brush, "#fffef1bd", posX, posY, radius * 1.9, radius);
  });
  art.drift(cloud, 43, move(-102, 22), move(333, -9), move(-102, 22));
  const flowers = art.layer(-86, 425, sceneWidth + 176, 219, (brush) => {
    shape(brush, vertical(brush, 46, 198, "#abca54", "#347144"), `M0 36Q${focus + 22} 85 ${sceneWidth + 179} 10V220H0Z`);
    field(brush, sceneWidth + 175, 201);
  });
  art.drift(flowers, 12, art.pose(-12, 0, 0), art.pose(8, 0, 0, 0, 0, 0.6), art.pose(-12, 0, 0));
  mill(art);
  const flight = art.group(focus - 49, 367, 90, 85, art.subject(225, 520));
  for (const side of [-1, 1]) {
    const wing = art.layer(
      side < 0 ? 0 : 45,
      0,
      45,
      85,
      (brush) => {
        if (side < 0) {
          brush.translate(45, 0);
          brush.scale(-1, 1);
        }
        shape(brush, "#4e2834", "M0 41Q12 1 41 12Q48 34 25 43Q48 58 26 72Q5 73 0 41");
        shape(brush, "#ff791d", "M2 40Q15 10 35 16Q39 31 20 41Q35 53 22 64Q8 64 2 40");
        for (let index = 0; index < 4; index++) disc(brush, "#fff2d4", 34 - index * 4, 15 + index * 8, 1.7);
      },
      flight
    );
    wing.style.transformOrigin = side < 0 ? "right center" : "left center";
    const folded = art.hasDepth ? `rotateY(${side * 78}deg)` : "scaleX(.25)";
    art.drift(wing, 0.8, folded, art.hasDepth ? `rotateY(${side * 20}deg)` : "scaleX(1)", folded);
  }
  art.drift(
    flight,
    13.5,
    art.pose(-138, 32, -56, 0, 0, 16),
    art.pose(-20, -58, 61, 0, 0, 23),
    art.pose(151, 31, -34, 0, 0, 8),
    art.pose(-33, 74, -13, 0, 0, -29),
    art.pose(-138, 32, -56, 0, 0, 16)
  );
}
