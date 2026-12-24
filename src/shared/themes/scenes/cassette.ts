import { HEIGHT, type Art } from "./art";
import { radial, ring, round, scaleMarks, screw } from "./hardware";
import { disc, glow, line, rect, shape, stroke, vertical, type Brush } from "./paint";

function reel(ctx: Brush) {
  disc(ctx, "#e6c194", 45, 45, 40);
  ring(ctx, 45, 45, 37, "#fff6ce", 2);
  disc(ctx, "#5d4034", 45, 45, 30);
  disc(ctx, "#1c1617", 45, 45, 25);
  radial(ctx, 45, 45, 6, () => {
    rect(ctx, "#fff5d9", -4, -33, 8, 15);
    rect(ctx, "#b99675", -4, -19, 8, 4);
    disc(ctx, "#7f6556", 0, 34, 2.8);
  });
}

function shell(ctx: Brush, hasDepth: boolean) {
  const steel = vertical(ctx, 10, 320, "#584238", "#291f1b", "#170f12", "#5d4734");
  round(ctx, 1, 1, 516, 320, 19, hasDepth ? steel : "#261b18");
  round(ctx, 6, 5, 506, 310, 16, "#171514");
  round(ctx, 10, 8, 498, 300, 13, hasDepth ? vertical(ctx, 4, 315, "#30211e", "#281c1d", "#1e1719") : "#201916");
  round(ctx, 25, 25, 468, 208, 19, "#edd2a4");
  ctx.save();
  ctx.clip();
  for (const [index, ink] of ["#713124", "#b83a20", "#eb5725", "#ff902f", "#ffc245"].entries()) {
    rect(ctx, ink, 25, 80 + index * 26, 469, 27);
  }
  shape(ctx, "#282021", "M25 26H96L75 76H25Z");
  rect(ctx, "#261c1b", 97, 50, 210, 1.8);
  rect(ctx, "#261c1b", 93, 68, 210, 1.8);
  for (let index = 0; index < 6; index++) shape(ctx, index % 2 === 0 ? "#f26427" : "#211617", `M${327 + 23 * index} 69l19 -37h15l-19 37Z`);
  ctx.restore();
  round(ctx, 66, 89, 386, 122, 58, "#181215");
  round(ctx, 72, 95, 374, 110, 58, "#54362a");
  round(ctx, 75, 98, 368, 103, 58, "#110f13");
  scaleMarks(ctx, 176, 105, 30, 5.5, "#e7cb9d");
  scaleMarks(ctx, 176, 178, 30, 5.5, "#e7cb9d");
  round(ctx, 177, 122, 164, 50, 5, vertical(ctx, 119, 178, "#181416", "#884b24", "#5c351d"));
  rect(ctx, "#110c0b", 243, 122, 1.3, 50);
  shape(ctx, "#392924", "M71 320L94 251Q95 245 104 245H414Q422 245 424 251L447 320Z");
  stroke(ctx, "#836854", 2, "M71 320L94 251Q95 245 104 245H414Q422 245 424 251L447 320");
  for (const posX of [125, 180, 259, 338, 393]) {
    disc(ctx, "#715044", posX, 286, 14);
    disc(ctx, "#09090c", posX, 285, 11);
  }
  for (const posX of [16, 502]) for (const posY of [16, 306]) screw(ctx, posX, posY);
  screw(ctx, 259, 250);
  for (const posX of [26, 451]) for (let index = 0; index < 26; index++) line(ctx, "#7f615152", 1.5, posX, 239 + index * 2.55, posX + 41, 239 + index * 2.55);
}

export function cassette(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.8);
  rect(ctx, vertical(ctx, 0, HEIGHT, "#201712", "#43271f", "#1a1212"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus, 301, 478, 377, "#aa6438b0");
  for (let index = 0; index < 5; index++) {
    const ink = ["#783927", "#a03923", "#d05a25", "#e68a38", "#ffcd72"][index] ?? "#ffb960";
    ctx.globalAlpha = 0.64;
    stroke(
      ctx,
      ink,
      18,
      `M-90 ${446 + index * 21}H${focus - 90} Q${focus + 80} ${442 + index * 21} ${focus + 239} ${272 + index * 21}T${focus + 627} ${86 + index * 21}H${sceneWidth + 100}`
    );
  }
  ctx.globalAlpha = 1;
  const tape = art.group(focus - 259, 191, 518, 322, art.subject(90, 607));
  const start = art.pose(-12, 3, -17, 9, -22, -7);
  art.drift(tape, 25, start, art.pose(18, -18, 14, -10, 15, 4), art.pose(5, 14, -32, 2, 4, 1), start);
  if (hasDepth) {
    const shade = art.layer(-98, 237, 729, 183, (brush) => glow(brush, 365, 93, 354, 87, "#11060bea"), tape, 0.65);
    shade.style.transform = "translateZ(-90px)";
    for (let index = 0; index < 4; index++) {
      const edge = art.layer(-1, -1, 520, 324, (brush) => round(brush, 0, 0, 520, 324, 18, index % 2 ? "#4e3c32" : "#161217"), tape, 0.5);
      edge.style.transform = `translateZ(${-21 + index * 6}px)`;
    }
  }
  art.layer(0, 0, 518, 322, (brush) => shell(brush, hasDepth), tape);
  for (const isLeft of [true, false]) {
    const roll = art.layer(
      isLeft ? 175 : 261,
      121,
      82,
      52,
      (brush) => {
        brush.beginPath();
        brush.roundRect(0, 1, 82, 50, 5);
        brush.clip();
        const center = isLeft ? -40 : 122;
        disc(brush, "#2c1d19", center, 26, 113);
        for (let radius = 54; radius < 112; radius += 3) ring(brush, center, 26, radius, "#9d674743", 1.4);
      },
      tape
    );
    roll.style.transformOrigin = isLeft ? "left center" : "right center";
    art.animate(roll, "track", [{ transform: isLeft ? "scaleX(1)" : "scaleX(.18)" }, { transform: isLeft ? "scaleX(.18)" : "scaleX(1)" }]);
    const hub = art.layer((isLeft ? 128 : 390) - 45, 105, 90, 90, reel, tape);
    art.spin(hub, isLeft ? 3.2 : 2.6, isLeft ? 12 : -15);
  }
  const window = art.layer(
    174,
    120,
    170,
    54,
    (brush) => {
      stroke(brush, "#ffdda75a", 2, "M4 48V4H165");
      shape(brush, "#fff4de25", "M25 3H66L40 50H0ZM83 3H95L68 50H56Z");
    },
    tape
  );
  if (hasDepth) window.style.transform = "translateZ(3px)";
  const track = art.layer(
    36,
    214,
    437,
    8,
    (brush) => {
      for (let index = 0; index < 47; index++) rect(brush, index % 5 === 0 ? "#ffe8a8" : "#c66835", 1 + index * 9, 1, 7, 5);
    },
    tape
  );
  track.style.transformOrigin = "left";
  art.animate(track, "track", [{ transform: "scaleX(.02)" }, { transform: "scaleX(1)" }]);
}
