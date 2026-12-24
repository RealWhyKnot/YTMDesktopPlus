import { HEIGHT, move, type Art } from "./art";
import { disc, glow, line, ramp, random, rect, shape, stroke, vertical, type Brush } from "./paint";

function wing(ctx: Brush, isLeft: boolean, hasDetail: boolean) {
  if (isLeft) {
    ctx.translate(236, 0);
    ctx.scale(-1, 1);
  }
  const outline = "M0 32Q32 48 71 48Q177 50 232 0Q199 97 99 124Q24 144 1 179Z";
  const tint = ramp(ctx, 18, 22, 170, 141, "#042435", "#063d53", "#138da0", "#76fff1");
  shape(ctx, hasDetail ? tint : "#075466", outline);
  ctx.save();
  ctx.clip(new Path2D(outline));
  const rng = random(702);
  for (let index = 0; index < 38; index++) {
    const fraction = index / 38;
    const posX = 30 + fraction * 204;
    stroke(ctx, "#46eada4b", 1.2, `M2 ${55 + fraction * 116}Q${posX * 0.55} ${115 + fraction * 52} ${posX} ${56 - fraction * 45}`);
    disc(ctx, "#81fff495", posX, 63 + Math.sin(fraction * 5) * 17, rng() * 2.5 + 0.4);
  }
  stroke(ctx, "#cfffff", 6, "M0 32Q32 48 71 48Q177 50 232 0");
  stroke(ctx, "#41fff4", 3, "M226 15Q199 97 99 124Q24 144 1 179");
  glow(ctx, 156, 74, 78, 16, "#4ff8f547");
  ctx.restore();
}

function manta(art: Art, posX: number, posY: number, scale: number, phase: number) {
  const body = art.group(posX - 236, posY - 110, 472, 220, phase === 0 ? art.subject(131, 575) : art.root);
  const pose = (dx: number, dy: number, depth: number, angle: number) => art.pose(dx, dy, depth, -27, angle * 0.45, angle) + ` scale(${scale})`;
  const start = pose(-48, 24, -87, -12);
  art.drift(body, 23 + phase, start, pose(63, -31, 31, 14), pose(108, -73, -121, 2), pose(-5, -39, 0, -17), start);
  for (const side of [-1, 1]) {
    const fin = art.layer(side === -1 ? 0 : 236, 0, 236, 183, (brush) => wing(brush, side === -1, art.hasDepth), body);
    fin.style.transformOrigin = side === -1 ? "right center" : "left center";
    const lift = (degrees: number) => (art.hasDepth ? `rotateY(${degrees * side}deg)` : `rotate(${(degrees * side) / 5}deg)`);
    art.drift(fin, 5.4 + phase, lift(-31), lift(4), lift(30), lift(-31));
  }
  const tail = art.layer(
    215,
    142,
    119,
    177,
    (brush) => {
      stroke(brush, vertical(brush, 0, 174, "#053749", "#53dacf"), 3, "M21 0Q16 63 53 87Q121 126 89 171Q109 125 53 93Q13 66 21 0");
    },
    body
  );
  tail.style.transformOrigin = "21px 0";
  art.drift(tail, 7.6 + phase, move(0, 0, -13), move(0, 0, 21), move(0, 0, -13));
  art.layer(
    167,
    -17,
    138,
    208,
    (brush) => {
      shape(
        brush,
        vertical(brush, 34, 173, "#118397", "#052e49", "#03192e"),
        "M36 18Q20 43 39 54Q68 34 96 54Q113 43 103 18Q125 31 115 61Q130 100 80 165L68 197L55 164Q7 112 25 59Q18 34 36 18Z"
      );
      stroke(brush, "#a3fff9", 3, "M36 18Q20 43 39 54Q68 34 96 54Q113 43 103 18");
      shape(brush, "#4ee8df44", "M40 71L63 88L49 126ZM98 71L75 88L89 126Z");
      for (const index of [32, 105]) {
        glow(brush, index, 65, 29, 18, "#73fff385");
        disc(brush, "#d3fffb", index, 65, 3.5, 2);
      }
      stroke(brush, "#6ef4fa69", 1.5, "M68 57L68 174");
      for (let index = 0; index < 7; index++) {
        disc(brush, "#4de0dc", 59, 59 + index * 10, 1.6);
        disc(brush, "#4de0dc", 77, 59 + index * 10, 1.6);
      }
    },
    body
  );
}

export function abyss(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background();
  const rng = random(17);
  rect(ctx, vertical(ctx, 0, 600, "#218e95", "#034356", "#012338", "#020f22"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus + 112, -6, 488, 391, "#91fff9c9");
  for (let index = 0; index < 245; index++) {
    const fraction = rng() ** 3;
    rect(ctx, "#cbfffc41", rng() * sceneWidth, 42 * fraction, rng() * 126, 1 + rng() * 1.7);
  }
  for (let index = 0; index < 380; index++) {
    const fraction = rng() * 0.7 + 0.15;
    disc(ctx, "#a0f6f968", rng() * sceneWidth, fraction * HEIGHT, rng() * 1.4 + 0.25);
  }
  const rays = art.layer(
    focus - 476,
    -87,
    898,
    687,
    (brush) => {
      for (let index = 0; index < 42; index++) {
        const dx = rng() * 362;
        shape(brush, vertical(brush, 0, 640, "#c0fff926", "#a8fffc00"), `M${330 + dx} 0L${dx * 2} 673H${dx * 2 + 36 + rng() * 144}L${349 + dx} 0Z`);
      }
    },
    art.root,
    0.6
  );
  rays.style.transformOrigin = "58% 0";
  art.drift(rays, 16.5, move(0, 0, -8), move(25, 0, 11), move(0, 0, -8));
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : sceneWidth;
    for (let degrees = 0; degrees < 95; degrees++) {
      const dx = rng() * (side === -1 ? focus * 0.83 : sceneWidth * 0.41);
      const height = 42 + 235 * rng() * (1 - dx / (sceneWidth * 0.56));
      const reach = (rng() - 0.35) * height * 0.43;
      const path = `M${edge - side * dx} 650q-14 ${-height * 0.4} ${reach * 0.3} ${-height * 0.6}q${reach * 0.7} ${-height * 0.3} ${reach} ${-height * 0.4}q8 ${height * 0.13} ${-reach * 0.9} ${height * 0.47}q${-reach * 0.4} ${height * 0.2} ${-reach * 0.4 + 12} ${height * 0.53}`;
      shape(ctx, degrees < 49 ? "#052639" : "#031528", path);
    }
  }
  const school = art.layer(-438, 269, 433, 198, (brush) => {
    for (let index = 0; index < 68; index++) {
      const fraction = rng();
      brush.save();
      brush.translate(fraction * 396, 89 + (rng() - 0.5) * (201 - 168 * fraction) + 24 * Math.sin(fraction * 6.28));
      const scale = 0.28 + rng() * 0.67;
      brush.scale(scale, scale);
      shape(brush, "#022335ae", "M0 2L8 7Q21 -4 35 7Q22 15 8 9L0 13Q4 8 0 2");
      line(brush, "#6dd6d582", 1.3, 13, 5, 25, 4);
      brush.restore();
    }
  });
  art.animate(school, 39, [{ transform: move(0, 0) }, { transform: move(sceneWidth / 2 + 250, 59, 7) }, { transform: move(sceneWidth + 450, -85, -12) }], 8);
  if (hasDepth) manta(art, focus + 185, Math.min(167, art.clearance * 0.44), 0.36, 1.6);
  manta(art, focus, 350, 1, 0);
  const drift = art.layer(focus - 293, 0, 540, 292, (brush) => {
    for (let index = 0; index < 35; index++) {
      const pointX = rng() * 534;
      const pointY = rng() * 284;
      disc(brush, "#8cfff25e", pointX, pointY, 1.9);
      if (index % 5 === 0) glow(brush, pointX, pointY, 7, 7, "#82fbee9c");
    }
  });
  art.animate(drift, 12.3, [{ transform: move(0, 656) }, { transform: move(76, -310) }], 6);
}
