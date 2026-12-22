import {
  DepthBatch,
  TAU,
  clamp,
  drawContrastVeil,
  drawRadialGlow,
  drawSkyGradient,
  hash1,
  lerp,
  makeCamera,
  projectPoint,
  rgba,
  rotatePoint,
  wrap,
} from "./engine3d";
import type { ProjectedPoint, SceneFrame } from "./types";

export function renderCassette(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed, progress } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#1d1611"],
    [0.52, "#1b1612"],
    [1, "#2a1912"],
  ]);

  ctx.save();
  ctx.translate(width * 0.5, height * 0.56);
  ctx.rotate(-0.18);
  const stripeColors = [rgba(255, 192, 97, 0.1), rgba(242, 118, 56, 0.09), rgba(255, 162, 68, 0.07)];
  for (let idx = 0; idx < stripeColors.length; idx++) {
    ctx.fillStyle = stripeColors[idx] ?? "transparent";
    ctx.fillRect(-width, -52 + idx * 24, width * 2, 14);
  }
  ctx.restore();

  const deckW = Math.min(width * 0.72, 640);
  const deckH = deckW * 0.44;
  const cx = width * 0.52;
  const cy = height * 0.56;

  ctx.strokeStyle = rgba(255, 192, 97, 0.24);
  ctx.fillStyle = rgba(36, 26, 19, 0.62);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx - deckW * 0.5, cy - deckH * 0.5, deckW, deckH, 14);
  ctx.fill();
  ctx.stroke();

  const leftX = cx - deckW * 0.23;
  const rightX = cx + deckW * 0.23;
  const reelY = cy - deckH * 0.04;
  const hubR = deckH * 0.14;
  const leftTapeR = lerp(deckH * 0.37, deckH * 0.19, clamp(progress, 0, 1));
  const rightTapeR = lerp(deckH * 0.19, deckH * 0.37, clamp(progress, 0, 1));

  ctx.strokeStyle = rgba(164, 112, 74, 0.35);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, reelY + leftTapeR);
  ctx.lineTo(cx - deckW * 0.16, cy + deckH * 0.36);
  ctx.lineTo(cx + deckW * 0.16, cy + deckH * 0.36);
  ctx.lineTo(rightX, reelY + rightTapeR);
  ctx.stroke();

  const drawReel = (rx: number, tapeR: number, spinDir: number) => {
    ctx.fillStyle = rgba(26, 18, 13, 0.9);
    ctx.beginPath();
    ctx.arc(rx, reelY, tapeR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(255, 192, 97, 0.22);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (let ring = hubR + 6; ring < tapeR - 3; ring += 7) {
      ctx.strokeStyle = rgba(255, 178, 92, 0.08);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(rx, reelY, ring, 0, TAU);
      ctx.stroke();
    }

    ctx.fillStyle = "#2b2017";
    ctx.beginPath();
    ctx.arc(rx, reelY, hubR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(255, 192, 97, 0.56);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const angle = elapsed * 2.1 * spinDir;
    for (let tooth = 0; tooth < 6; tooth++) {
      const spoke = angle + (tooth / 6) * TAU;
      ctx.strokeStyle = rgba(255, 214, 146, 0.72);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(rx + Math.cos(spoke) * (hubR * 0.48), reelY + Math.sin(spoke) * (hubR * 0.48));
      ctx.lineTo(rx + Math.cos(spoke) * (hubR * 0.95), reelY + Math.sin(spoke) * (hubR * 0.95));
      ctx.stroke();
    }
  };

  drawReel(leftX, leftTapeR, -1);
  drawReel(rightX, rightTapeR, -1.15);

  const vuY = cy + deckH * 0.3;
  for (let meter = 0; meter < 2; meter++) {
    const mx = cx + (meter === 0 ? -deckW * 0.11 : deckW * 0.11);
    const level = 0.5 + 0.38 * Math.sin(elapsed * (3.6 + meter * 1.1) + meter) * Math.cos(elapsed * 1.7 + meter * 2.2);
    const needleA = lerp(-Math.PI * 0.78, -Math.PI * 0.22, clamp(level, 0, 1));
    ctx.strokeStyle = rgba(255, 192, 97, 0.32);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mx, vuY + 12, 26, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();
    ctx.strokeStyle = rgba(255, 148, 72, 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx, vuY + 12);
    ctx.lineTo(mx + Math.cos(needleA) * 24, vuY + 12 + Math.sin(needleA) * 24);
    ctx.stroke();
  }

  drawRadialGlow(ctx, cx, cy - deckH * 0.55, deckW * 0.55, rgba(255, 192, 97, 0.14), rgba(27, 22, 18, 0));
  drawContrastVeil(ctx, width, height, 27, 22, 18, 0.38, 0.28, 0.24);
}

export function renderCathode(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#05100c"],
    [0.5, "#081912"],
    [1, "#040c09"],
  ]);

  ctx.strokeStyle = rgba(108, 255, 151, 0.075);
  ctx.lineWidth = 1;
  const grid = 56;
  for (let gx = 0; gx < width; gx += grid) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += grid) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  const cam = makeCamera(width, height, {
    x: 0,
    y: 2.6,
    z: 0,
    fov: Math.min(width, height) * 0.9,
    pitch: -0.11,
    cx: width * 0.5,
    cy: height * 0.58,
  });

  const rows = 14;
  const cols = 16;
  const zStep = 3.2;
  const travel = elapsed * 5.8;
  const baseRow = Math.floor(travel / zStep);
  const subZ = travel - baseRow * zStep;

  for (let row = rows - 1; row >= 0; row--) {
    const depth = 3.2 + row * zStep - subZ;
    if (depth < 1.6) continue;
    const worldR = baseRow + row;
    const fog = clamp(1 - depth / (rows * zStep), 0.08, 1);
    const pts: ProjectedPoint[] = [];
    for (let col = 0; col <= cols; col++) {
      const gx = (col - cols * 0.5) * 2.1;
      const valley = Math.abs(col - cols * 0.5) * 0.34;
      const elev = Math.sin(worldR * 0.45 + col * 0.65) * 0.75 + valley * valley * 0.38 - 2.1;
      const pt = projectPoint({ x: gx, y: elev, z: depth }, cam);
      if (pt) pts.push(pt);
    }
    if (pts.length > 1) {
      ctx.strokeStyle = rgba(108, 255, 151, 0.28 * fog);
      ctx.lineWidth = Math.max(0.7, 1.3 * fog);
      ctx.beginPath();
      const first = pts[0];
      if (first) ctx.moveTo(first.x, first.y);
      for (let idx = 1; idx < pts.length; idx++) {
        const pt = pts[idx];
        if (pt) ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  }

  const waveY = height * 0.44;
  const samples = 96;
  ctx.strokeStyle = rgba(108, 255, 151, 0.64);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let idx = 0; idx <= samples; idx++) {
    const frac = idx / samples;
    const px = frac * width;
    const amp = Math.sin(frac * Math.PI) * height * 0.13;
    const py = waveY + Math.sin(frac * TAU * 3 + elapsed * 3.4) * amp * 0.65 + Math.cos(frac * TAU * 5 - elapsed * 2.1) * amp * 0.35;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  const scanX = wrap(elapsed * width * 0.16, width + 180) - 90;
  const scanGrad = ctx.createLinearGradient(scanX - 90, 0, scanX + 20, 0);
  scanGrad.addColorStop(0, rgba(108, 255, 151, 0));
  scanGrad.addColorStop(0.82, rgba(108, 255, 151, 0.16));
  scanGrad.addColorStop(1, rgba(108, 255, 151, 0));
  ctx.fillStyle = scanGrad;
  ctx.fillRect(scanX - 90, 0, 110, height);

  drawContrastVeil(ctx, width, height, 7, 17, 14, 0.36, 0.22, 0.24);
}

export function renderGraphite(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#141618"],
    [0.5, "#1c1f22"],
    [1, "#131517"],
  ]);

  const cam = makeCamera(width, height, {
    x: 0,
    y: 0.4,
    z: -11,
    fov: Math.min(width, height) * 0.96,
    cx: width * 0.54,
    cy: height * 0.54,
  });

  const batch = new DepthBatch();
  const count = 13;
  for (let idx = 0; idx < count; idx++) {
    const posX = (idx - (count - 1) * 0.5) * 1.15;
    const twist = Math.sin(elapsed * 0.72 + idx * 0.48) * 0.62;
    const sheen = 0.5 + 0.5 * Math.cos(twist * 1.6 - 0.5);
    const fLum = Math.round(30 + sheen * 28);
    const sLum = Math.round(20 + (1 - sheen) * 24);
    batch.addBox(
      posX,
      Math.sin(elapsed * 0.5 + idx * 0.6) * 0.28,
      Math.cos(elapsed * 0.4 + idx * 0.5) * 0.6,
      0.62,
      6.4,
      0.92,
      cam,
      {
        front: rgba(fLum, fLum + 2, fLum + 4, 0.94),
        left: rgba(sLum, sLum + 2, sLum + 4, 0.94),
        right: rgba(sLum + 10, sLum + 12, sLum + 15, 0.94),
        top: rgba(fLum + 14, fLum + 16, fLum + 18, 0.94),
        stroke: rgba(232, 238, 240, 0.14 + sheen * 0.2),
      },
      { x: 0.12, y: twist, z: -0.18 }
    );
  }
  batch.flush(ctx);

  const sweepX = wrap(elapsed * width * 0.14, width * 1.6) - width * 0.3;
  const sweepGrad = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 180, height);
  sweepGrad.addColorStop(0, rgba(232, 238, 240, 0));
  sweepGrad.addColorStop(0.5, rgba(232, 238, 240, 0.085));
  sweepGrad.addColorStop(1, rgba(232, 238, 240, 0));
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(0, 0, width, height);

  drawContrastVeil(ctx, width, height, 22, 23, 24, 0.36, 0.24, 0.24);
}

export function renderVelvet(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#1c0d17"],
    [0.5, "#26111e"],
    [1, "#180b14"],
  ]);

  const folds = 26;
  const colW = width / folds + 1.5;
  for (let idx = 0; idx < folds; idx++) {
    const frac = idx / folds;
    const px = frac * width;
    const billow = Math.sin(frac * TAU * 2.5 + elapsed * 0.55) * 0.5 + Math.cos(frac * TAU * 4 - elapsed * 0.35) * 0.5;
    const ridge = 0.5 + 0.5 * billow;
    const red = lerp(31, 96, ridge);
    const green = lerp(12, 34, ridge);
    const blue = lerp(23, 55, ridge);

    const grad = ctx.createLinearGradient(px, 0, px + colW * 1.3, height);
    grad.addColorStop(0, rgba(red * 0.8, green * 0.8, blue * 0.8, 0.96));
    grad.addColorStop(0.45, rgba(red, green, blue, 0.96));
    grad.addColorStop(1, rgba(red * 0.65, green * 0.65, blue * 0.65, 0.96));
    ctx.fillStyle = grad;
    ctx.fillRect(px, 0, colW, height);
  }

  for (let beam = 0; beam < 3; beam++) {
    const beamX = width * (0.28 + beam * 0.24) + Math.sin(elapsed * 0.36 + beam * 1.8) * width * 0.08;
    const grad = ctx.createLinearGradient(beamX, 0, beamX + width * 0.12, height);
    grad.addColorStop(0, rgba(247, 198, 113, 0.16));
    grad.addColorStop(0.65, rgba(247, 198, 113, 0.04));
    grad.addColorStop(1, rgba(31, 16, 26, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(beamX - 24, 0);
    ctx.lineTo(beamX + 36, 0);
    ctx.lineTo(beamX + width * 0.18, height);
    ctx.lineTo(beamX - width * 0.02, height);
    ctx.closePath();
    ctx.fill();
  }

  for (let mote = 0; mote < 32; mote++) {
    const dx = wrap(hash1(mote * 5.3) * width + Math.sin(elapsed * 0.4 + mote) * 28, width);
    const dy = wrap(hash1(mote * 8.1) * height - elapsed * (6 + hash1(mote * 2.1) * 9), height);
    const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsed * 1.8 + mote * 2.7));
    drawRadialGlow(ctx, dx, dy, 4 + hash1(mote * 3.7) * 5, rgba(255, 214, 134, 0.45 * twinkle), rgba(255, 214, 134, 0));
  }

  drawContrastVeil(ctx, width, height, 31, 16, 26, 0.34, 0.24, 0.24);
}

export function renderVitrine(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#101a22"],
    [0.54, "#12212c"],
    [1, "#0d161e"],
  ]);

  const cam = makeCamera(width, height, {
    x: 0,
    y: 0.2,
    z: -11,
    fov: Math.min(width, height) * 0.94,
    cx: width * 0.52,
    cy: height * 0.52,
  });

  const batch = new DepthBatch();
  const prisms = [
    { x: -3.4, y: 0.4, z: 1.5, s: 1.7, sp: 0.34 },
    { x: 0.4, y: -0.3, z: -0.6, s: 2.3, sp: -0.26 },
    { x: 3.9, y: 0.7, z: 2.2, s: 1.5, sp: 0.41 },
    { x: -1.6, y: -1.8, z: 3.1, s: 1.3, sp: -0.38 },
  ];

  for (let idx = 0; idx < prisms.length; idx++) {
    const prism = prisms[idx];
    if (!prism) continue;
    const ry = elapsed * prism.sp + idx * 1.1;
    const rx = 0.35 + Math.sin(elapsed * 0.32 + idx) * 0.28;
    const bob = Math.sin(elapsed * 0.58 + idx * 1.7) * 0.35;
    batch.addBox(
      prism.x,
      prism.y + bob,
      prism.z,
      prism.s,
      prism.s * 1.65,
      prism.s * 0.72,
      cam,
      {
        front: rgba(34, 72, 86, 0.42),
        back: rgba(24, 52, 68, 0.34),
        left: rgba(102, 232, 255, 0.16),
        right: rgba(155, 134, 244, 0.18),
        top: rgba(164, 245, 255, 0.24),
        stroke: rgba(153, 236, 255, 0.52),
      },
      { x: rx, y: ry, z: 0.18 }
    );

    const beamPt = projectPoint(rotatePoint({ x: prism.s * 0.6, y: 0, z: 0 }, rx, ry, 0), {
      ...cam,
      x: cam.x - prism.x,
      y: cam.y - (prism.y + bob),
      z: cam.z - prism.z,
    });
    if (beamPt) {
      drawRadialGlow(ctx, beamPt.x, beamPt.y, 46, rgba(124, 244, 232, 0.18), rgba(153, 128, 245, 0));
    }
  }
  batch.flush(ctx);

  const specX = wrap(elapsed * width * 0.12, width * 1.5) - width * 0.25;
  const spec = ctx.createLinearGradient(specX - 110, 0, specX + 110, height);
  spec.addColorStop(0, rgba(153, 236, 255, 0));
  spec.addColorStop(0.42, rgba(100, 252, 227, 0.1));
  spec.addColorStop(0.5, rgba(119, 218, 255, 0.14));
  spec.addColorStop(0.58, rgba(153, 120, 236, 0.11));
  spec.addColorStop(1, rgba(153, 120, 236, 0));
  ctx.fillStyle = spec;
  ctx.fillRect(0, 0, width, height);

  drawContrastVeil(ctx, width, height, 17, 27, 35, 0.34, 0.22, 0.22);
}
