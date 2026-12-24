import { HEIGHT, type Art } from "./art";
import { metal, radial, ring, round, spindle } from "./hardware";
import { disc, glow, line, ramp, random, rect, shape, stroke, vertical, type Brush } from "./paint";

function vinyl(ctx: Brush, posX: number, posY: number, radius: number, accent: string) {
  const shine = metal(ctx, posX, posY, ["#14151b", "#565960", "#191920", "#090a0c", "#151519", "#090a11", "#414447", "#17171a", "#0a0b0e", "#14151b"]);
  disc(ctx, shine, posX, posY, radius);
  ring(ctx, posX, posY, radius - 2, "#888a9266", 2);
  for (let index = radius * 0.39; index < radius - 5; index += 3) {
    ring(ctx, posX, posY, index, "#01010788", 1.2);
    if (Math.round(index) % 43 < 3) ring(ctx, posX, posY, index + 1, "#f4ece33a", 1);
  }
  ring(ctx, posX, posY, radius * 0.373, "#0009", 7);
  disc(ctx, accent, posX, posY, radius * 0.32);
  ring(ctx, posX, posY, radius * 0.29, "#15141969", 1.4);
  ring(ctx, posX, posY, radius * 0.16, "#ffffff4a", 1.1);
}

export function graphite(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.72);
  rect(ctx, ramp(ctx, 0, 0, sceneWidth, HEIGHT, "#080a0e", "#292930", "#101116"), 0, 0, sceneWidth, HEIGHT);
  const rng = random(68);
  for (let slot = 0; slot < 490; slot++) {
    const offsetY = rng() * HEIGHT;
    line(ctx, "#92949b19", 0.5, 0, offsetY, sceneWidth, offsetY);
  }
  glow(ctx, focus - 101, 245, 442, 388, "#bbb5a775");
  const deck = art.group(focus - 235, 125, 470, 470, art.subject(31, 645));
  const lean = art.pose(2, 0, -28, 42, 6, -10);
  art.drift(deck, 30, lean, art.pose(-11, 4, 41, 30, -7, -3), lean);
  art.layer(
    -104,
    -129,
    700,
    670,
    (brush) => {
      round(brush, 20, 20, 656, 611, 32, "#0d0f12");
      round(brush, 21, 12, 654, 604, 31, ramp(brush, 14, 1, 662, 417, "#515257", "#16161b", "#37383a"));
      round(brush, 26, 17, 644, 594, 27, "#222329");
      round(brush, 512, 47, 110, 22, 8, "#121217");
      for (let index = 0; index < 9; index++) rect(brush, index === 0 ? "#e58c54" : "#797774", 521 + index * 11, 53, 5, 8);
      spindle(brush, 582, 530, 30);
      disc(brush, "#0e1014", 339, 371, 245);
      disc(brush, vertical(brush, 60, 600, "#cdd2d8", "#999ea7", "#eeeeef", "#303335"), 339, 364, 243);
    },
    deck
  );
  const platter = art.layer(
    -10,
    -10,
    490,
    490,
    (brush) => {
      vinyl(brush, 245, 245, 232, "#bfbdb6");
      radial(brush, 245, 245, 152, (index) => rect(brush, index % 4 ? "#121318" : "#f3f0ec", -1.8, -241, 3.6, 7));
      shape(brush, "#34353a", "M182 226 Q201 172 268 180L261 209Q218 193 182 226");
      for (let index = 0; index < 6; index++) rect(brush, "#302c2c", 210, 278 + index * 4, 70 - index * 5, 1.6);
      spindle(brush, 245, 245, 9);
    },
    deck
  );
  art.spin(platter, 3.6, 37);
  const pivot = art.layer(
    274,
    -45,
    218,
    415,
    (brush) => {
      spindle(brush, 158, 77, 38);
      spindle(brush, 158, 77, 26);
      const chrome = ramp(brush, 25, 0, 175, 13, "#9b9fa6", "#ebebed", "#64676e", "#eef0ef");
      const arm = "M171 26L110 260Q109 267 101 273L42 312";
      stroke(brush, "#101014", 19, arm);
      stroke(brush, chrome, 12, arm);
      stroke(brush, "#fafafc", 2, arm);
      shape(brush, "#181a21", "M5 323L47 283L68 306L26 344Z");
      line(brush, "#c6bdb6", 4, 18, 324, 45, 302);
      line(brush, "#e76939", 4, 16, 333, 28, 345);
      round(brush, 149, 15, 50, 34, 8, "#14151a");
      rect(brush, "#a9acae", 155, 15, 3, 34);
    },
    deck
  );
  pivot.style.transformOrigin = "158px 77px";
  const swing = (degrees: number) => (hasDepth ? `translateZ(19px) rotate(${degrees}deg)` : `rotate(${degrees}deg)`);
  art.animate(pivot, "track", [{ transform: swing(-20) }, { transform: swing(8) }]);
}

export function millennium(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.75);
  rect(ctx, ramp(ctx, 0, 0, sceneWidth, HEIGHT, "#eeecfe", "#b2d8ee", "#c7cce9", "#fbf7ff"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus, 343, 472, 320, "#fff");
  for (let index = 0; index < 17; index++) {
    stroke(ctx, "#ffffff7c", 1.7, `M0 ${375 + index * 18}Q${focus + 220} ${555 + index * 7} ${sceneWidth} ${15 + index * 25}`);
  }
  const display = art.subject(47, 610);
  const shade = art.layer(focus - 332, 490, 665, 120, (brush) => glow(brush, 330, 60, 321, 57, "#32529170"), display);
  art.drift(shade, 16, "scale(.89)", "scale(.67)", "scale(.89)");
  const caseGroup = art.group(focus - 207, 133, 414, 414, display);
  const tilt = art.pose(-11, 5, -57, 26, -34, -12);
  art.drift(caseGroup, 16, tilt, art.pose(12, -28, 36, -21, 22, 11), art.pose(-20, -21, 12, 15, 38, 4), tilt);
  if (hasDepth) {
    const caseBack = art.layer(
      -39,
      -24,
      484,
      462,
      (brush) => {
        round(brush, 1, 1, 482, 460, 15, "#56719e91");
        round(brush, 5, 5, 473, 450, 11, ramp(brush, 0, 0, 471, 450, "#fafbff", "#e6f8fbab", "#89a5c859", "#cdeffb"));
        for (let index = 0; index < 9; index++) rect(brush, "#243d7452", 9 + 3 * index, 12, 1.25, 432);
        for (const posY of [27, 400]) {
          round(brush, 425, posY, 44, 22, 6, "#6c87ae91");
          round(brush, 49, posY, 36, 22, 6, "#56719645");
        }
      },
      caseGroup
    );
    caseBack.style.transform = "translateZ(-26px)";
  }
  const discFace = art.layer(
    -5,
    -5,
    424,
    424,
    (brush) => {
      const palette = [
        "#355671",
        "#9fbeca",
        "#ffb2d8",
        "#fff0bb",
        "#b8ffc9",
        "#7be5f9",
        "#9877f3",
        "#f2bdef",
        "#fff",
        "#bdcce3",
        "#7a90b3",
        "#f7fbff",
        "#abb7ca",
        "#edc7ff",
        "#a8efee",
        "#ffffa3",
        "#ecacc3",
        "#b5baf3",
        "#f8fdfe",
        "#89a7bf",
        "#faffff",
        "#355671",
      ];
      disc(brush, metal(brush, 212, 212, palette), 212, 212, 207);
      for (let radius = 66; radius < 204; radius += 2.7) ring(brush, 212, 212, radius, "#44669e23", 0.8);
      ring(brush, 212, 212, 207, "#fefbff", 3);
      ring(brush, 212, 212, 203, "#35447799", 1);
      ring(brush, 212, 212, 67, "#fff5", 12);
      ring(brush, 212, 212, 61, "#7585a6", 1.6);
      ring(brush, 212, 212, 54, "#f7f6fead", 12);
      ring(brush, 212, 212, 42, "#86a9c2", 3);
      disc(brush, "#e1f4fbce", 212, 212, 39);
      ring(brush, 212, 212, 28, "#7286aa", 2);
      brush.globalCompositeOperation = "destination-out";
      disc(brush, "#000", 212, 212, 27);
    },
    caseGroup
  );
  art.spin(discFace, 28, -28);
  for (let index = 0; index < 3; index++) {
    const flash = art.layer(
      index === 0 ? focus - 267 : focus + 97 + index * 27,
      167 + index * 143,
      89,
      89,
      (brush) => {
        shape(brush, "#fff", "M45 0Q48 41 89 45Q48 47 45 89Q42 47 0 45Q42 42 45 0");
        glow(brush, 45, 45, 39, 39, "#ffffffd6");
      },
      display
    );
    art.animate(
      flash,
      5.4 + index,
      [
        { opacity: 0, transform: "scale(.12)" },
        { opacity: 1, transform: "scale(.76)", offset: 0.22 },
        { opacity: 0, transform: "scale(.14)", offset: 0.46 },
        { opacity: 0, transform: "scale(.12)" },
      ],
      index * 2.2
    );
  }
}

export function placard(art: Art) {
  const { width: sceneWidth, focus } = art;
  const ctx = art.background();
  rect(ctx, "#efe3c7", 0, 0, sceneWidth, HEIGHT);
  const ink = "#1c1a19";
  for (let index = 0; index < 21; index++) {
    stroke(
      ctx,
      ink,
      2.5,
      `M-41 ${134 + index * 10}H${focus}Q${focus + 188} ${134 + index * 10} ${focus + 295} ${340 + index * 10}T${sceneWidth + 32} ${386 + index * 10}`
    );
  }
  const display = art.subject(70, 620);
  const record = art.layer(
    focus - 232,
    114,
    466,
    466,
    (brush) => {
      vinyl(brush, 233, 233, 228, "#ffb72e");
      disc(brush, ink, 233, 233, 12);
      rect(brush, "#e43c15", 179, 205, 26, 19);
    },
    display
  );
  art.spin(record, 4.8);
  const sleeve = art.group(focus - 163, 151, 386, 386, display);
  const initial = art.pose(-78, 39, 0, 0, -19, 5);
  art.drift(sleeve, 17.4, initial, art.pose(-27, -21, 2, -7, 16, -11), art.pose(98, 6, 23, 3, 19, -18), initial);
  art.layer(
    0,
    0,
    386,
    386,
    (brush) => {
      rect(brush, "#f4461b", 0, 0, 386, 386);
      for (let index = 0; index < 9; index++) ring(brush, 175, 229, 69 + index * 23, index % 3 === 0 ? ink : "#ffeab9", 11);
      rect(brush, ink, 0, 0, 386, 57);
      for (let index = 0; index < 10; index++) rect(brush, index === 9 ? "#f64821" : "#f3d991", 21 + index * 35, 17, 29, 22);
    },
    sleeve
  );
  const inner = art.layer(
    102,
    156,
    146,
    146,
    (brush) => {
      disc(brush, ink, 73, 73, 72);
      radial(brush, 73, 73, 14, () => shape(brush, "#ffeabc", "M0 -68L13 -45L9 -20L-2 -30Z"));
      disc(brush, "#f24c27", 73, 73, 16);
    },
    sleeve
  );
  art.spin(inner, -16);
}
