import { TAU, drawContrastVeil, drawRadialGlow, drawSkyGradient, drawStarfield, hash1, lerp, makeCamera, projectPoint, rgba, wrap } from "./engine3d";
import type { SceneFrame } from "./types";

export function renderHalloween(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#140c21"],
    [0.44, "#241436"],
    [0.72, "#42203b"],
    [1, "#190f24"],
  ]);

  drawStarfield(ctx, width, height, 52, elapsed, [246, 214, 186], 0.56, 73, 0);

  const moonX = width * 0.32;
  const moonY = height * 0.4;
  const moonR = Math.min(width, height) * 0.16;
  drawRadialGlow(ctx, moonX, moonY, moonR * 2.5, rgba(255, 152, 72, 0.28), rgba(27, 17, 37, 0));
  ctx.fillStyle = "#e8a55c";
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba(168, 98, 48, 0.25);
  ctx.beginPath();
  ctx.arc(moonX - moonR * 0.28, moonY - moonR * 0.14, moonR * 0.22, 0, TAU);
  ctx.arc(moonX + moonR * 0.24, moonY + moonR * 0.2, moonR * 0.16, 0, TAU);
  ctx.fill();

  const hillY = height * 0.78;
  ctx.fillStyle = "#120a1c";
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.quadraticCurveTo(width * 0.35, hillY - 46, width * 0.68, hillY - 32);
  ctx.quadraticCurveTo(width * 0.88, hillY - 12, width, hillY + 24);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  const mx = width * 0.68;
  const my = hillY - 26;
  ctx.fillStyle = "#0e0817";
  ctx.fillRect(mx - 42, my - 56, 84, 56);
  ctx.fillRect(mx - 16, my - 92, 32, 42);
  ctx.beginPath();
  ctx.moveTo(mx - 24, my - 90);
  ctx.lineTo(mx, my - 124);
  ctx.lineTo(mx + 24, my - 90);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(mx - 50, my - 56);
  ctx.lineTo(mx - 22, my - 78);
  ctx.lineTo(mx + 22, my - 78);
  ctx.lineTo(mx + 50, my - 56);
  ctx.closePath();
  ctx.fill();

  const flicker = 0.76 + 0.24 * Math.sin(elapsed * 5.2) * Math.cos(elapsed * 2.1);
  ctx.fillStyle = rgba(255, 171, 83, 0.85 * flicker);
  ctx.fillRect(mx - 6, my - 80, 12, 16);
  ctx.fillRect(mx - 30, my - 40, 12, 16);
  ctx.fillRect(mx + 18, my - 40, 12, 16);
  drawRadialGlow(ctx, mx, my - 46, 70, rgba(255, 146, 62, 0.22 * flicker), rgba(27, 17, 37, 0));

  for (let bat = 0; bat < 7; bat++) {
    const bx = wrap(hash1(bat * 6.1) * width + elapsed * (28 + bat * 7), width + 100) - 50;
    const by = height * (0.2 + hash1(bat * 3.7) * 0.34) + Math.sin(elapsed * 3.1 + bat * 1.9) * 14;
    const flap = Math.sin(elapsed * 11 + bat * 2.2) * 7;
    const span = 9 + (bat % 3) * 3;
    ctx.strokeStyle = rgba(22, 12, 32, 0.88);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(bx - span, by - flap);
    ctx.quadraticCurveTo(bx - span * 0.45, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + span * 0.45, by - 5, bx + span, by - flap);
    ctx.stroke();
  }

  for (let mist = 0; mist < 5; mist++) {
    const mistX = wrap(hash1(mist * 4.4) * width + elapsed * (11 + mist * 2.4), width + 360) - 180;
    drawRadialGlow(ctx, mistX, height * 0.88, width * 0.24, rgba(186, 138, 224, 0.14), rgba(27, 17, 37, 0));
  }

  drawContrastVeil(ctx, width, height, 27, 17, 37, 0.32, 0.24, 0.24);
}

export function renderChristmas(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#051417"],
    [0.5, "#081e20"],
    [0.82, "#0e2d2d"],
    [1, "#07181a"],
  ]);

  drawStarfield(ctx, width, height, 60, elapsed, [224, 248, 242], 0.62, 89, elapsed * 0.4);

  const starX = width * 0.28;
  const starY = height * 0.26;
  const starPulse = 0.86 + 0.14 * Math.sin(elapsed * 2.4);
  drawRadialGlow(ctx, starX, starY, 92 * starPulse, rgba(255, 206, 121, 0.34), rgba(8, 30, 32, 0));
  ctx.strokeStyle = rgba(255, 226, 162, 0.78 * starPulse);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(starX - 30 * starPulse, starY);
  ctx.lineTo(starX + 30 * starPulse, starY);
  ctx.moveTo(starX, starY - 42 * starPulse);
  ctx.lineTo(starX, starY + 42 * starPulse);
  ctx.stroke();

  const sleighX = wrap(elapsed * 26, width + 180) - 90;
  const sleighY = height * 0.22 + Math.sin(elapsed * 0.7) * 14;
  ctx.fillStyle = rgba(255, 214, 146, 0.42);
  ctx.fillRect(sleighX - 10, sleighY, 16, 5);
  for (let deer = 1; deer <= 3; deer++) {
    ctx.beginPath();
    ctx.arc(sleighX + 10 + deer * 11, sleighY - 2 + Math.sin(elapsed * 5 + deer) * 2, 2.2, 0, TAU);
    ctx.fill();
  }

  const treeCount = 11;
  const lightPalette = [[255, 206, 121] as const, [255, 132, 124] as const, [146, 242, 206] as const];
  for (let tIdx = 0; tIdx < treeCount; tIdx++) {
    const tx = (tIdx / (treeCount - 1)) * width;
    const th = 78 + hash1(tIdx * 4.3) * 96;
    const tw = th * 0.52;
    const ty = height * 0.94;
    ctx.fillStyle = tIdx % 2 === 0 ? "#0c2b28" : "#092120";
    ctx.beginPath();
    ctx.moveTo(tx, ty - th);
    ctx.lineTo(tx - tw * 0.5, ty);
    ctx.lineTo(tx + tw * 0.5, ty);
    ctx.closePath();
    ctx.fill();

    for (let bulb = 0; bulb < 5; bulb++) {
      const frac = 0.22 + (bulb / 5) * 0.68;
      const lx = tx + (hash1(tIdx * 9.1 + bulb * 3.7) - 0.5) * tw * frac * 0.8;
      const ly = ty - th * (1 - frac);
      const col = lightPalette[(tIdx + bulb) % lightPalette.length];
      if (!col) continue;
      const twk = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * (2.2 + (bulb % 3)) + tIdx * 1.7 + bulb));
      drawRadialGlow(ctx, lx, ly, 9, rgba(col[0], col[1], col[2], 0.58 * twk), rgba(col[0], col[1], col[2], 0));
    }
  }

  for (let flake = 0; flake < 56; flake++) {
    const depth = 0.4 + hash1(flake * 2.7) * 1.1;
    const sx = wrap(hash1(flake * 5.9) * width + elapsed * 10 * depth + Math.sin(elapsed * 0.9 + flake) * 14, width);
    const sy = wrap(hash1(flake * 8.3) * height + elapsed * (18 + depth * 22), height);
    ctx.fillStyle = rgba(255, 249, 233, 0.28 + depth * 0.34);
    ctx.beginPath();
    ctx.arc(sx, sy, 1 + depth * 1.4, 0, TAU);
    ctx.fill();
  }

  drawContrastVeil(ctx, width, height, 8, 30, 32, 0.34, 0.24, 0.22);
}

export function renderNewYear(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  const horizonY = height * 0.72;
  drawSkyGradient(ctx, width, height, [
    [0, "#0b0f24"],
    [0.52, "#131938"],
    [0.74, "#252046"],
    [1, "#0d1228"],
  ]);

  drawStarfield(ctx, width, height, 65, elapsed, [255, 240, 212], 0.68, 107, 0);

  const fwColors = [[253, 216, 152] as const, [250, 153, 162] as const, [184, 213, 255] as const, [255, 234, 178] as const];
  const cam = makeCamera(width, height, {
    x: 0,
    y: 0,
    z: -12,
    fov: Math.min(width, height) * 0.88,
    cx: width * 0.5,
    cy: height * 0.38,
  });

  for (let burst = 0; burst < 7; burst++) {
    const period = 3.8 + burst * 0.55;
    const phase = wrap(elapsed + burst * 0.92, period);
    const cycle = Math.floor((elapsed + burst * 0.92) / period);
    const col = fwColors[(cycle + burst) % fwColors.length];
    if (!col) continue;
    const fx = (hash1(cycle * 7.3 + burst * 3.1) - 0.5) * 12;
    const fy = 0.5 + hash1(cycle * 4.1 + burst * 9.7) * 3.8;
    const fz = 1 + hash1(cycle * 2.9 + burst * 5.3) * 4.5;

    if (phase < 0.72) {
      const riseT = phase / 0.72;
      const ry = lerp(-4.5, fy, 1 - (1 - riseT) * (1 - riseT));
      const pHead = projectPoint({ x: fx, y: ry, z: fz }, cam);
      const pTail = projectPoint({ x: fx, y: ry - 1.2, z: fz }, cam);
      if (pHead && pTail) {
        ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.82);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pTail.x, pTail.y);
        ctx.lineTo(pHead.x, pHead.y);
        ctx.stroke();
      }
    } else if (phase < 3.4) {
      const burstT = (phase - 0.72) / 2.68;
      const alpha = Math.pow(1 - burstT, 1.35);
      const radius = burstT * (3.6 + hash1(cycle + burst) * 1.6);
      const gravity = burstT * burstT * 1.7;
      const centerPt = projectPoint({ x: fx, y: fy - gravity * 0.3, z: fz }, cam);
      if (centerPt && burstT < 0.45) {
        drawRadialGlow(ctx, centerPt.x, centerPt.y, 72 * (1 - burstT * 1.9), rgba(col[0], col[1], col[2], 0.52 * alpha), rgba(col[0], col[1], col[2], 0));
      }

      const sparks = 28;
      for (let spk = 0; spk < sparks; spk++) {
        const theta = hash1(spk * 3.7 + burst * 11 + cycle) * TAU;
        const phi = Math.acos(2 * hash1(spk * 7.1 + burst * 5 + cycle) - 1);
        const sx = fx + Math.sin(phi) * Math.cos(theta) * radius;
        const sy = fy + Math.cos(phi) * radius - gravity;
        const sz = fz + Math.sin(phi) * Math.sin(theta) * radius;
        const pt = projectPoint({ x: sx, y: sy, z: sz }, cam);
        const tailPt = projectPoint(
          {
            x: fx + Math.sin(phi) * Math.cos(theta) * radius * 0.76,
            y: fy + Math.cos(phi) * radius * 0.76 - gravity * 0.76,
            z: fz + Math.sin(phi) * Math.sin(theta) * radius * 0.76,
          },
          cam
        );
        if (!pt) continue;
        if (tailPt) {
          ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.44 * alpha);
          ctx.lineWidth = Math.max(0.8, pt.scale * 0.032);
          ctx.beginPath();
          ctx.moveTo(tailPt.x, tailPt.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
        }
        ctx.fillStyle = rgba(col[0], col[1], col[2], 0.9 * alpha);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1.1, pt.scale * 0.06 * alpha + 0.9), 0, TAU);
        ctx.fill();
      }
    }
  }

  const towers = 28;
  const tw = width / towers;
  for (let idx = 0; idx < towers; idx++) {
    const bh = 28 + hash1(idx * 6.3) * 84;
    const bx = idx * tw;
    ctx.fillStyle = "#0b1024";
    ctx.fillRect(bx, horizonY - bh, tw + 1, bh);
    if (hash1(idx * 9.1) > 0.35) {
      ctx.fillStyle = rgba(253, 216, 152, 0.24);
      for (let wy = horizonY - bh + 8; wy < horizonY - 8; wy += 12) {
        ctx.fillRect(bx + 4, wy, Math.max(2, tw - 9), 3);
      }
    }
  }

  const water = ctx.createLinearGradient(0, horizonY, 0, height);
  water.addColorStop(0, "#151a3a");
  water.addColorStop(1, "#0a0e20");
  ctx.fillStyle = water;
  ctx.fillRect(0, horizonY, width, height - horizonY);
  for (let rip = 0; rip < 22; rip++) {
    const ry = horizonY + 6 + (rip / 22) * (height - horizonY - 8);
    const rw = width * (0.08 + hash1(rip * 5.2) * 0.22);
    const rx = wrap(hash1(rip * 8.9) * width + Math.sin(elapsed * 1.4 + rip) * 18, width);
    ctx.fillStyle = rgba(253, 216, 152, 0.11 * (1 - rip / 24));
    ctx.fillRect(rx, ry, rw, 1.5);
  }

  drawContrastVeil(ctx, width, height, 16, 21, 46, 0.34, 0.24, 0.24);
}
