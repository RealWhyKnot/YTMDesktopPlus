import { HEIGHT, move, type Art } from "./art";
import { metal, radial, ring, round, scaleMarks, spindle } from "./hardware";
import { disc, glow, line, ramp, rect, shape, vertical, type Brush } from "./paint";

function gear(ctx: Brush, teeth: number, pitch: number, hasDepth: boolean, color: string) {
  const step = (Math.PI * 2) / teeth;
  const radius = teeth * pitch;
  const center = radius + 16;
  ctx.translate(center, center);
  const steel = hasDepth ? metal(ctx, 0, 0, ["#03295a", "#3974a5", "#144d8f", "#042e6e", "#1d6fb4", "#03295a"]) : color;
  ctx.beginPath();
  for (let index = 0; index < teeth; index++) {
    for (const [fraction, degrees] of [
      [-0.5, -7],
      [-0.3, -7],
      [-0.17, 7],
      [0.17, 7],
      [0.3, -7],
    ] as const) {
      const theta = (index + fraction) * step;
      ctx.lineTo((radius + degrees) * Math.cos(theta), (radius + degrees) * Math.sin(theta));
    }
  }
  ctx.closePath();
  ctx.fillStyle = steel;
  ctx.fill();
  ring(ctx, 0, 0, radius - 12, "#92d6ff", 1.7);
  ctx.globalCompositeOperation = "destination-out";
  disc(ctx, "#000", 0, 0, radius - 21);
  ctx.globalCompositeOperation = "source-over";
  radial(ctx, 0, 0, 6, () => {
    shape(ctx, steel, `M-6 0L-14 ${-radius + 19}H14L6 0Z`);
    line(ctx, "#88c7ef", 1, -4, -12, -10, -radius + 24);
    disc(ctx, "#c1e5f5", 0, -radius + 19, 3);
  });
  disc(ctx, steel, 0, 0, 31);
  ring(ctx, 0, 0, 30, "#a0e2fe", 2);
  ring(ctx, 0, 0, 22, "#7dc6ee", 1);
  disc(ctx, "#e1f2fc", 0, 0, 12);
  if (hasDepth) spindle(ctx, 0, 0, 13);
}

export function blueprint(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background();
  const blue = "#105098";
  rect(ctx, ramp(ctx, 0, 0, sceneWidth, HEIGHT, "#f3faff", "#cee5ff", "#fbfbff"), 0, 0, sceneWidth, HEIGHT);
  for (let index = 0; index < sceneWidth; index += 20) line(ctx, index % 100 ? "#3066ae21" : "#2b6bac44", 1, index, 0, index, 640);
  for (let index = 0; index < HEIGHT; index += 20) line(ctx, index % 100 ? "#3066ae21" : "#2b6bac44", 1, 0, index, sceneWidth, index);
  const machine = art.group(focus - 245, 146, 490, 421, art.subject(95, 627));
  const start = art.pose(-14, -2, -12, 11, 32, -8);
  art.drift(machine, 27, start, art.pose(13, -8, 22, -17, -24, 6), start);
  art.layer(
    -111,
    -40,
    697,
    533,
    (brush) => {
      const ink = "#1c619593";
      ring(brush, 326, 256, 209, ink, 1.25);
      ring(brush, 326, 256, 217, ink);
      radial(brush, 326, 256, 96, (index) => line(brush, blue, 1.7, 0, -217, 0, index % 8 ? -212 : -199));
      brush.setLineDash([5, 4]);
      line(brush, ink, 1, 29, 256, 679, 256);
      line(brush, ink, 1, 326, 0, 326, 528);
      brush.setLineDash([]);
      line(brush, ink, 1, 101, 35, 101, 498);
      line(brush, ink, 1, 552, 35, 552, 498);
      line(brush, ink, 1, 74, 486, 589, 486);
      for (const pointX of [101, 552]) line(brush, blue, 3, pointX - 6, 493, pointX + 6, 479);
      scaleMarks(brush, 112, 489, 81, 5.25, blue);
    },
    machine
  );
  const gearAt = (cx: number, cy: number, teeth: number, direction: number, angle: number) => {
    const radius = teeth * 5 + 16;
    const group = art.group(cx - radius, cy - radius, radius * 2, radius * 2, machine);
    if (hasDepth) {
      const edge = art.layer(0, 0, radius * 2, radius * 2, (brush) => gear(brush, teeth, 5, false, "#032859"), group);
      edge.style.transform = "translateZ(-8px)";
    }
    art.layer(0, 0, radius * 2, radius * 2, (brush) => gear(brush, teeth, 5, hasDepth, blue), group);
    art.spin(group, teeth * 0.7 * direction, angle);
  };
  gearAt(215, 216, 28, 1, 0);
  gearAt(425, 216, 14, -1, 180 / 14);
  gearAt(74, 357, 12, -1, 15);
}

function scope(ctx: Brush, sceneWidth: number, height: number, hasDepth: boolean) {
  round(ctx, 1, 1, sceneWidth - 2, height - 2, 61, hasDepth ? vertical(ctx, 1, height, "#627867", "#17251c", "#0a1010") : "#091812");
  round(ctx, 7, 7, sceneWidth - 14, height - 14, 55, "#182b24");
  round(ctx, 19, 19, sceneWidth - 38, height - 38, 50, "#000d0a");
  round(ctx, 26, 26, sceneWidth - 52, height - 52, 48, vertical(ctx, 0, height, "#102d23", "#13402e", "#051d16"));
  for (let posX = 54; posX < sceneWidth - 32; posX += 41) line(ctx, "#a0fbae38", 1, posX, 35, posX, height - 35);
  for (let posY = 49; posY < height - 39; posY += 39) line(ctx, "#a0fbae38", 1, 36, posY, sceneWidth - 36, posY);
  line(ctx, "#6bc78c", 1.2, 36, height / 2, sceneWidth - 36, height / 2);
  line(ctx, "#6bc78c", 1.2, sceneWidth / 2, 35, sceneWidth / 2, height - 36);
  for (let index = 0; index < 119; index++) rect(ctx, "#83d79595", 38 + index * 4.3, height / 2 - 2, 1, 4);
  glow(ctx, 265, 202, 214, 142, "#42ee8629");
}

export function cathode(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.26);
  rect(ctx, vertical(ctx, 0, HEIGHT, "#060b0c", "#132a22", "#07100d"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus, 318, 545, 399, "#1f583f");
  const tube = art.group(focus - 292, 150, 584, 410, art.subject(110, 590));
  if (hasDepth) {
    const start = art.pose(-7, 0, -34, 5, -19, -2);
    art.drift(tube, 28, start, art.pose(9, 7, 0, -3, 12, 0), start);
    const side = art.layer(
      549,
      35,
      113,
      342,
      (brush) => {
        rect(brush, ramp(brush, 0, 0, 113, 0, "#293c2e", "#06100b"), 0, 0, 113, 342);
        for (let index = 0; index < 15; index++) rect(brush, "#0d170f", 37, 69 + index * 10, 53, 4);
      },
      tube
    );
    side.style.transformOrigin = "left";
    side.style.transform = "rotateY(74deg)";
  }
  art.layer(0, 0, 584, 410, (brush) => scope(brush, 584, 410, hasDepth), tube, 0.84);
  const screen = art.group(32, 32, 520, 346, tube);
  screen.style.overflow = "hidden";
  screen.style.borderRadius = "45px";
  for (const index of [0, 1]) {
    const top = index ? 100 : 32;
    const wave = art.layer(
      0,
      6 + top,
      1040,
      index ? 156 : 192,
      (brush) => {
        const trace = new Path2D();
        for (let slot = 0; slot <= 1040; slot += 2) {
          const theta = (slot * Math.PI * 2) / 520;
          const posY =
            167 + (index === 0 ? 72 : 51) * (Math.sin(theta * 3) + 0.53 * Math.sin(theta * 7) + 0.19 * Math.cos(theta * 19)) * Math.sin(theta + index);
          trace.lineTo(slot, posY - top);
        }
        for (const [width, ink] of [
          [24, "#48fb7720"],
          [12, "#41ff683b"],
          [6, "#57ff93a8"],
          [2, "#e4ffcf"],
        ] as const) {
          brush.strokeStyle = ink;
          brush.lineWidth = width;
          brush.stroke(trace);
        }
      },
      screen,
      index ? 0.54 : 0.85
    );
    wave.style.opacity = index ? "0.29" : "1";
    art.animate(wave, index ? 4.6 : 7.2, [{ transform: move(-520, 0) }, { transform: move(0, 0) }]);
  }
  const scan = art.layer(
    -192,
    1,
    191,
    344,
    (brush) => {
      rect(brush, ramp(brush, 0, 0, 190, 0, "#6effa400", "#a9ffca2e"), 0, 0, 190, 344);
      rect(brush, "#bbffbf80", 189, 0, 2, 344);
    },
    screen,
    0.56
  );
  art.animate(scan, 3.7, [{ transform: move(0, 0) }, { transform: move(714, 0) }]);
  art.layer(
    0,
    0,
    520,
    346,
    (brush) => {
      for (let index = 0; index < 173; index++) rect(brush, "#04190755", 0, index * 2, 520, 0.58);
      shape(brush, "#a2f3bd11", "M-27 95Q190 8 556 13V-43H0Z");
    },
    screen
  );
}

export function vitrine(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background(0.65);
  rect(ctx, ramp(ctx, 0, 0, sceneWidth, HEIGHT, "#06131e", "#1c3345", "#0c1325"), 0, 0, sceneWidth, 640);
  glow(ctx, focus - 35, 274, 371, 297, "#39d4cc48");
  glow(ctx, focus + 114, 442, 347, 201, "#8792ff4f");
  for (let index = 0; index < 5; index++) {
    const ink = ["#fd87c1", "#88a2ff", "#59e7fa", "#a2ffc7", "#ffe9aa"][index] ?? "#a2ffc7";
    line(ctx, ink + "58", 5, 0, 486, focus + sceneWidth, 126 + index * 38);
  }
  const crystal = art.group(focus - 187, 154, 374, 374, art.subject(78, 618));
  const first = art.pose(-17, -6, -64, 43, 23, -8);
  art.drift(crystal, 24, first, art.pose(9, 28, 28, 60, -19, 8), first);
  const stack = art.group(0, 0, 374, 374, crystal);
  const count = hasDepth ? 13 : 8;
  for (let index = 0; index < count; index++) {
    const fraction = index / (count - 1);
    const width = 267 - 82 * Math.abs(fraction - 0.5);
    const plate = art.layer(
      187 - width / 2,
      187 - width / 2,
      width,
      width,
      (brush) => {
        const gradient = ramp(brush, 0, 0, width, width, "#dbfcffbd", "#2de4d756", "#2a3b664a", "#4f4dff49", "#fa73bf85", "#c6fcffdf");
        round(brush, 1, 1, width - 2, width - 2, 11, gradient);
        brush.strokeStyle = ramp(brush, 0, 0, width, width, "#e9ffff", "#23cce0", "#efe5fc", "#fe74e2");
        brush.lineWidth = 2;
        brush.stroke();
        line(brush, "#c2fffcb5", 3, 7, 5, width - 11, 5);
        line(brush, "#e8caff65", 3, width - 6, 11, width - 6, width - 11);
        shape(brush, "#f4faff21", `M9 1H${width - 8}L1 ${width - 8}V11Z`);
      },
      stack
    );
    const angle = index * 10 + fraction * 32;
    if (hasDepth) plate.style.transform = `translateZ(${(fraction - 0.5) * 314}px) rotateZ(${angle}deg)`;
    else {
      const turn = (degrees: number) => `translateY(${(fraction - 0.5) * 208}px) rotate(${degrees}deg)`;
      art.animate(plate, 23.4, [{ transform: turn(angle) }, { transform: turn(angle + 360) }]);
    }
  }
  if (hasDepth) art.spin(stack, 23.4);
}
