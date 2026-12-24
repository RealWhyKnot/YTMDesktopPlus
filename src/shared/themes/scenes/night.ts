import { HEIGHT, move, type Art } from "./art";
import { ridge, fir } from "./landscape";
import { disc, glow, line, ramp, random, rect, shape, stars, stroke, vertical, type Brush } from "./paint";

function planet(ctx: Brush, hasDepth: boolean) {
  const rng = random(911);
  glow(ctx, 198, 198, 193, 193, "#2065cc");
  disc(ctx, "#b3e9ff", 198, 198, 156);
  const sphere = ctx.createRadialGradient(107, 70, 2, 240, 263, 240);
  sphere.addColorStop(0, "#aeebff");
  sphere.addColorStop(0.18, "#288acc");
  sphere.addColorStop(0.43, "#0b305c");
  sphere.addColorStop(0.73, "#030718");
  sphere.addColorStop(1, "#010311");
  disc(ctx, sphere, 198, 198, 154);
  if (hasDepth) {
    ctx.save();
    ctx.clip();
    for (let index = 0; index < 96; index++) {
      const posY = 36 + rng() * 340;
      const ink = rng() > 0.44 ? "#a6f8fe1f" : "#0d153743";
      ctx.beginPath();
      ctx.moveTo(8, posY + 24);
      ctx.quadraticCurveTo(198, posY + 63, 390, posY - 89);
      ctx.lineWidth = rng() * 6;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    for (let index = 0; index < 1800; index++) {
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * 149;
      const size = rng() * 2.48;
      rect(ctx, "#cefcff37", 198 + radius * Math.cos(angle), 198 + radius * Math.sin(angle), size, size);
    }
    ctx.restore();
  }
  const terminator = ctx.createRadialGradient(269, 290, 42, 230, 234, 192);
  terminator.addColorStop(0, "#000007");
  terminator.addColorStop(0.77, "#010311f2");
  terminator.addColorStop(1, "#00162a00");
  disc(ctx, terminator, 198, 198, 155);
  glow(ctx, 102, 77, 99, 48, "#78d1ff66");
}

export function pitch(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background();
  const posY = 353;
  rect(ctx, "#01030b", 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus, art.clearance === HEIGHT ? posY : HEIGHT - art.clearance * 0.5, 542, 329, "#17337b87");
  stars(ctx, sceneWidth, HEIGHT, Math.round(sceneWidth * 0.93));
  const starscape = art.layer(focus - 312, posY - 301, 624, 602, (brush) => stars(brush, 624, 602, 178, "#91ddff"), art.root, 0.62);
  art.drift(starscape, "track", move(-117, 44, 5), move(18, 2), move(93, -67, -15));
  const world = art.group(focus - 198, posY - 198, 396, 396, art.subject(95, 598));
  const initial = art.pose(-12, 14, -43, 0, 0, -6);
  art.drift(world, 41, initial, art.pose(17, -10, 28, -3, 7, 6), initial);
  const rim = art.layer(
    -215,
    -48,
    580,
    441,
    (brush) => {
      glow(brush, 288, 222, 284, 212, "#2a80cfbb");
      glow(brush, 288, 222, 89, 89, "#cdfaff");
      glow(brush, 288, 222, 286, 4, "#d4f6ff");
      glow(brush, 288, 222, 74, 19, "#fff");
    },
    world,
    0.41
  );
  art.drift(rim, 24, move(-43, -40), move(8, -111), move(99, -141), move(-43, -40));
  if (hasDepth) {
    const ring = art.layer(
      -124,
      -124,
      644,
      644,
      (brush) => {
        const rng = random(498);
        const ice = ramp(brush, 60, 110, 540, 560, "#abf6fa", "#477dc1", "#fdf1c8", "#487fc5");
        for (let index = 0; index < 133; index++) {
          const radius = 191 + rng() * 126;
          if (radius > 244 && radius < 255) continue;
          brush.globalAlpha = rng() * 0.47;
          brush.strokeStyle = ice;
          brush.lineWidth = 0.4 + rng() * 1.7;
          brush.beginPath();
          brush.arc(322, 322, radius, 0, Math.PI * 2);
          brush.stroke();
        }
        brush.globalAlpha = 1;
        for (let index = 0; index < 345; index++) {
          const theta = rng() * Math.PI * 2;
          const radius = 268 + rng() * 52;
          disc(brush, "#fff8ddbb", 322 + radius * Math.cos(theta), 322 + radius * Math.sin(theta), rng() * 2.1);
        }
      },
      world
    );
    const tilt = (theta: number) => `rotateZ(-21deg) rotateX(${theta}deg)`;
    art.drift(ring, 36, tilt(66), tilt(77), tilt(66));
    const satellite = art.layer(
      174,
      174,
      48,
      48,
      (brush) => {
        const moon = brush.createRadialGradient(13, 8, 0, 22, 18, 29);
        moon.addColorStop(0, "#e6f9ff");
        moon.addColorStop(0.39, "#508cbc");
        moon.addColorStop(0.72, "#0e1b38");
        moon.addColorStop(1, "#000011");
        disc(brush, moon, 24, 24, 22);
      },
      world
    );
    const orbit = (degrees: number) => `rotateZ(-21deg) rotateX(71deg) rotateZ(${degrees}deg) translateX(247px) rotateZ(${-degrees}deg) rotateX(-71deg)`;
    art.animate(satellite, 19, [{ transform: orbit(0) }, { transform: orbit(360) }], 2.1);
  }
  art.layer(0, 0, 396, 396, (brush) => planet(brush, hasDepth), world);
  if (!hasDepth) {
    const eclipse = art.layer(46, 46, 304, 304, (brush) => disc(brush, vertical(brush, 0, 304, "#000612", "#01010a"), 152, 152, 152), world);
    art.drift(eclipse, 30, move(-62, 12), move(2, 0), move(68, -19), move(2, 0), move(-62, 12));
  }
}

function lantern(ctx: Brush, hasDepth: boolean) {
  glow(ctx, 60, 75, 60, 86, "#ff651e72");
  const paper = ramp(ctx, 34, 0, 86, 0, "#be3216", "#ff8635", "#ffe699", "#f07923", "#a42b1d");
  shape(ctx, hasDepth ? paper : "#ff9b45", "M35 50Q60 40 85 50L78 112L62 119L42 112Z");
  shape(ctx, vertical(ctx, 44, 113, "#ee3524ba", "#ffae34a1", "#ffe7a5"), "M35 50Q60 40 85 50L78 112L62 119L42 112Z");
  stroke(ctx, "#d74a2185", 1, "M35 51L48 55L53 115M48 55L72 55L84 51M72 55L69 115");
  disc(ctx, "#933a1a", 60, 113, 18, 5);
  glow(ctx, 60, 108, 36, 42, "#ffd978");
  disc(ctx, "#fff5c3", 60, 109, 4, 10);
  line(ctx, "#9a461e", 1.4, 43, 112, 77, 112);
}

export function ember(art: Art) {
  const { width: sceneWidth, focus, hasDepth } = art;
  const ctx = art.background();
  const rng = random(672);
  rect(ctx, vertical(ctx, 0, 559, "#160f24", "#38152c", "#a63628", "#ffa347"), 0, 0, sceneWidth, HEIGHT);
  glow(ctx, focus, 460, 421, 272, "#ff752d9d");
  stars(ctx, sceneWidth, 422, 357, "#ffc296");
  ridge(ctx, sceneWidth, 591, 120, "#6e292e", "#9a3628", 824);
  ridge(ctx, sceneWidth, 650, 125, "#311325", "#551627", 97);
  for (let index = 0; index < 100; index++) {
    const fraction = rng();
    fir(ctx, fraction * sceneWidth, 653, 33 + 168 * Math.abs(fraction - focus / sceneWidth) * rng(), "#1b0e1e");
  }
  for (let index = 0; index < 130; index++) {
    const pointY = 434 - 400 * rng() ** 1.7;
    const lightX = focus + (rng() + rng() - 1) * (865 - pointY);
    const size = 1 + 4 * rng();
    glow(ctx, lightX, pointY, 4 * size, 6 * size, "#ffc3506b");
    rect(ctx, "#ffd691ca", lightX, pointY, size * 0.82, size * 1.32);
  }
  const count = hasDepth ? 9 : 6;
  for (let index = 0; index < count; index++) {
    const offset = (index % 2 ? 1 : -1) * (14 + index * 29);
    const lamp = art.layer(focus - 60 + offset, 520, 120, 172, (brush) => lantern(brush, hasDepth));
    const size = index === 0 ? 1.32 : index === 1 ? 1.1 : index === 2 ? 0.95 : 0.39 + rng() * 0.41;
    const drift = (dx: number, dy: number, depth: number, yaw: number, roll: number) => art.pose(dx, dy, depth, 0, yaw, roll) + ` scale(${size})`;
    const seconds = index < 3 ? 15 : 15 + index * 1.7;
    art.animate(
      lamp,
      seconds,
      [
        { transform: drift(-32, -30, -145, 41, 8), opacity: 0 },
        { transform: drift(0, -141, -61, -5, -4), opacity: 1, offset: 0.19 },
        { transform: drift(24, -355, 21, -28, -9), opacity: 1, offset: 0.56 },
        { transform: drift(-41, -614, 73, 21, 4), opacity: 1, offset: 0.83 },
        { transform: drift(-75, -816, 137, 7, 10), opacity: 0 },
      ],
      Math.round(seconds * ((0.39 + index * (index < 3 ? 1 / 3 : 0.384)) % 1) * 10) / 10
    );
  }
  const sparks = art.layer(focus - 250, 0, 495, 264, (brush) => {
    for (let index = 0; index < 57; index++) {
      const dx = rng() * 468,
        dy = rng() * 222;
      line(brush, "#ffc05da3", 1.8, dx, dy, dx + 3, dy + 5);
      glow(brush, dx, dy, 11, 9, "#ff9b349e");
    }
  });
  art.animate(sparks, 6, [{ transform: move(-49, 650) }, { transform: move(62, -312, 10) }], 2.4);
}
