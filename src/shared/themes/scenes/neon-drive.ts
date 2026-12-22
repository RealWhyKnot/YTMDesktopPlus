import {
  DepthBatch,
  TAU,
  clamp,
  drawContrastVeil,
  drawPolygon,
  drawRadialGlow,
  drawSkyGradient,
  drawStarfield,
  hash1,
  makeCamera,
  projectPoint,
  rgba,
  wrap,
} from "./engine3d";
import type { Camera3D, SceneFrame, Vec3 } from "./types";

function roadCurve(depth: number, elapsed: number): number {
  const bend = Math.sin(elapsed * 0.19) * 0.004 + Math.cos(elapsed * 0.085) * 0.0022;
  return bend * depth * depth;
}

function roadSlope(depth: number, elapsed: number): number {
  return Math.sin(elapsed * 0.14 + depth * 0.032) * 0.011 * depth;
}

function drawSynthSun(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, elapsed: number): void {
  drawRadialGlow(ctx, cx, cy, radius * 3.2, rgba(255, 110, 195, 0.28), rgba(20, 14, 36, 0));
  drawRadialGlow(ctx, cx, cy, radius * 1.8, rgba(255, 165, 112, 0.34), rgba(255, 88, 175, 0));

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.clip();

  const sunGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
  sunGrad.addColorStop(0, "#ffe49e");
  sunGrad.addColorStop(0.42, "#ff82cb");
  sunGrad.addColorStop(0.84, "#b2388f");
  sunGrad.addColorStop(1, "#4e1d64");
  ctx.fillStyle = sunGrad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  ctx.fillStyle = rgba(22, 14, 40, 0.88);
  const scanOffset = wrap(elapsed * 4.2, 14);
  for (let band = 0; band < 7; band++) {
    const frac = band / 7;
    const bandY = cy + radius * (0.08 + frac * 0.9) + (scanOffset / 14) * (radius * 0.055);
    const bandH = Math.max(1.5, radius * (0.02 + frac * 0.075));
    ctx.fillRect(cx - radius - 2, bandY, radius * 2 + 4, bandH);
  }
  ctx.restore();
}

function drawHorizonMountains(ctx: CanvasRenderingContext2D, width: number, horizonY: number, elapsed: number): void {
  const drift = elapsed * 12;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 8);
  const steps = 42;
  for (let idx = 0; idx <= steps; idx++) {
    const px = (idx / steps) * width;
    const coord = (idx / steps) * 7.5 + drift * 0.0024;
    const centerGap = Math.min(1, Math.abs(idx / steps - 0.5) * 3.4);
    const peak = (16 + Math.sin(coord * 2.1) * 14 + Math.cos(coord * 4.7) * 9 + hash1(Math.floor(coord * 3)) * 8) * (0.24 + centerGap * 0.95);
    ctx.lineTo(px, horizonY - peak);
  }
  ctx.lineTo(width, horizonY + 8);
  ctx.closePath();

  const mGrad = ctx.createLinearGradient(0, horizonY - 58, 0, horizonY + 8);
  mGrad.addColorStop(0, "#2b1647");
  mGrad.addColorStop(1, "#140d25");
  ctx.fillStyle = mGrad;
  ctx.fill();
  ctx.strokeStyle = rgba(109, 231, 255, 0.34);
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

function drawHighway(ctx: CanvasRenderingContext2D, cam: Camera3D, elapsed: number): void {
  const roadHalf = 5.1;
  const maxZ = 96;
  const segments = 34;
  const scrollZ = wrap(elapsed * 22, 6);

  for (let seg = segments - 1; seg >= 0; seg--) {
    const z0 = 1.6 + (seg / segments) * maxZ;
    const z1 = 1.6 + ((seg + 1) / segments) * maxZ;
    const x0 = roadCurve(z0, elapsed);
    const x1 = roadCurve(z1, elapsed);
    const y0 = roadSlope(z0, elapsed);
    const y1 = roadSlope(z1, elapsed);
    const fog = clamp(1 - z0 / maxZ, 0.08, 1);

    const p0L = projectPoint({ x: x0 - roadHalf, y: y0, z: z0 }, cam);
    const p0R = projectPoint({ x: x0 + roadHalf, y: y0, z: z0 }, cam);
    const p1R = projectPoint({ x: x1 + roadHalf, y: y1, z: z1 }, cam);
    const p1L = projectPoint({ x: x1 - roadHalf, y: y1, z: z1 }, cam);
    if (!p0L || !p0R || !p1R || !p1L) continue;

    const shade = Math.floor(14 + (1 - fog) * 20);
    drawPolygon(ctx, [p0L, p0R, p1R, p1L], rgba(shade + 8, shade, shade + 24, 0.96));

    const r0L = projectPoint({ x: x0 - roadHalf - 0.55, y: y0 + 0.16, z: z0 }, cam);
    const r1L = projectPoint({ x: x1 - roadHalf - 0.55, y: y1 + 0.16, z: z1 }, cam);
    const r0R = projectPoint({ x: x0 + roadHalf + 0.55, y: y0 + 0.16, z: z0 }, cam);
    const r1R = projectPoint({ x: x1 + roadHalf + 0.55, y: y1 + 0.16, z: z1 }, cam);
    if (r0L && r1L) {
      drawPolygon(ctx, [r0L, p0L, p1L, r1L], rgba(255, 92, 198, 0.24 * fog));
      ctx.strokeStyle = rgba(255, 134, 209, 0.72 * fog);
      ctx.lineWidth = Math.max(0.7, p0L.scale * 0.06);
      ctx.beginPath();
      ctx.moveTo(p0L.x, p0L.y);
      ctx.lineTo(p1L.x, p1L.y);
      ctx.stroke();
    }
    if (r0R && r1R) {
      drawPolygon(ctx, [p0R, r0R, r1R, p1R], rgba(82, 224, 255, 0.22 * fog));
      ctx.strokeStyle = rgba(109, 231, 255, 0.72 * fog);
      ctx.lineWidth = Math.max(0.7, p0R.scale * 0.06);
      ctx.beginPath();
      ctx.moveTo(p0R.x, p0R.y);
      ctx.lineTo(p1R.x, p1R.y);
      ctx.stroke();
    }

    const wetReflect = projectPoint({ x: x0, y: y0 + 0.01, z: z0 }, cam);
    const wetReflectNext = projectPoint({ x: x1, y: y1 + 0.01, z: z1 }, cam);
    if (wetReflect && wetReflectNext) {
      const stripW = (p0R.x - p0L.x) * 0.18;
      const stripW2 = (p1R.x - p1L.x) * 0.18;
      drawPolygon(
        ctx,
        [
          { x: wetReflect.x - stripW, y: wetReflect.y, z: z0, scale: wetReflect.scale },
          { x: wetReflect.x + stripW, y: wetReflect.y, z: z0, scale: wetReflect.scale },
          { x: wetReflectNext.x + stripW2, y: wetReflectNext.y, z: z1, scale: wetReflectNext.scale },
          { x: wetReflectNext.x - stripW2, y: wetReflectNext.y, z: z1, scale: wetReflectNext.scale },
        ],
        rgba(255, 128, 198, 0.095 * fog)
      );
    }
  }

  for (let dash = 0; dash < 18; dash++) {
    const zA = 2.4 + dash * 5.2 - scrollZ * (5.2 / 6);
    if (zA < 1.8 || zA > maxZ - 4) continue;
    const zB = zA + 2.3;
    const fog = clamp(1 - zA / maxZ, 0.08, 1);
    for (const laneOffset of [-1.7, 1.7]) {
      const aL = projectPoint({ x: roadCurve(zA, elapsed) + laneOffset - 0.07, y: roadSlope(zA, elapsed) + 0.02, z: zA }, cam);
      const aR = projectPoint({ x: roadCurve(zA, elapsed) + laneOffset + 0.07, y: roadSlope(zA, elapsed) + 0.02, z: zA }, cam);
      const bR = projectPoint({ x: roadCurve(zB, elapsed) + laneOffset + 0.07, y: roadSlope(zB, elapsed) + 0.02, z: zB }, cam);
      const bL = projectPoint({ x: roadCurve(zB, elapsed) + laneOffset - 0.07, y: roadSlope(zB, elapsed) + 0.02, z: zB }, cam);
      if (aL && aR && bR && bL) {
        drawPolygon(ctx, [aL, aR, bR, bL], rgba(255, 182, 232, 0.62 * fog));
      }
    }
  }
}

function drawPassingCityAndLamps(ctx: CanvasRenderingContext2D, cam: Camera3D, elapsed: number): void {
  const spacing = 8.8;
  const slots = 13;
  const speed = 22;
  const travel = elapsed * speed;
  const baseIndex = Math.floor(travel / spacing);
  const subOffset = travel - baseIndex * spacing;
  const maxZ = slots * spacing;

  for (let slot = slots - 1; slot >= 0; slot--) {
    const worldSlot = baseIndex + slot;
    const depth = 4.2 + slot * spacing - subOffset;
    if (depth < 2.2 || depth > maxZ) continue;
    const fog = clamp(1 - depth / maxZ, 0.05, 1);
    const curveX = roadCurve(depth, elapsed);
    const slopeY = roadSlope(depth, elapsed);

    for (const side of [-1, 1] as const) {
      const seed = worldSlot * 13.7 + (side > 0 ? 71.3 : 19.1);
      const bWidth = 3.2 + hash1(seed) * 4.2;
      const bDepth = 4.6 + hash1(seed + 1.4) * 2.8;
      const bHeight = 6.2 + hash1(seed + 2.9) * 14.5;
      const offsetOut = 7.6 + bWidth * 0.5 + hash1(seed + 4.1) * 4.4;
      const bx = curveX + side * offsetOut;
      const by = slopeY;

      const batch = new DepthBatch();
      const isCyan = hash1(seed + 5.7) > 0.48;
      const accentR = isCyan ? 109 : 255;
      const accentG = isCyan ? 231 : 126;
      const accentB = isCyan ? 255 : 210;

      const frontFill = rgba(26 + fog * 16, 16 + fog * 14, 52 + fog * 28, 0.94);
      const innerFill = rgba(36 + fog * 24, 20 + fog * 18, 68 + fog * 34, 0.95);
      const outerFill = rgba(18 + fog * 10, 12 + fog * 8, 36 + fog * 18, 0.94);
      const trimStroke = rgba(accentR, accentG, accentB, 0.38 * fog);

      batch.addBox(bx, by + bHeight * 0.5, depth, bWidth, bHeight, bDepth, cam, {
        front: frontFill,
        left: side > 0 ? innerFill : outerFill,
        right: side < 0 ? innerFill : outerFill,
        top: rgba(42, 24, 72, 0.85 * fog),
        stroke: trimStroke,
      });
      batch.flush(ctx);

      if (bHeight > 12.5 && depth < 85) {
        const spireBase = projectPoint({ x: bx, y: by + bHeight, z: depth }, cam);
        const spireTip = projectPoint({ x: bx, y: by + bHeight + 3.4, z: depth }, cam);
        if (spireBase && spireTip) {
          ctx.strokeStyle = rgba(182, 168, 224, 0.44 * fog);
          ctx.lineWidth = Math.max(0.8, spireBase.scale * 0.05);
          ctx.beginPath();
          ctx.moveTo(spireBase.x, spireBase.y);
          ctx.lineTo(spireTip.x, spireTip.y);
          ctx.stroke();
          const blink = 0.45 + 0.55 * Math.sin(elapsed * 3.8 + worldSlot);
          drawRadialGlow(ctx, spireTip.x, spireTip.y, Math.max(3, spireTip.scale * 0.42), rgba(255, 92, 148, 0.72 * fog * blink), rgba(255, 92, 148, 0));
        }
      }

      const innerFaceX = bx - side * (bWidth * 0.5 + 0.04);
      const rows = Math.min(9, Math.floor(bHeight / 1.9));
      for (let row = 0; row < rows; row++) {
        if (hash1(seed + row * 3.1) < 0.28) continue;
        const wy = by + 1.4 + row * 1.85;
        const w0 = projectPoint({ x: innerFaceX, y: wy, z: depth - bDepth * 0.36 }, cam);
        const w1 = projectPoint({ x: innerFaceX, y: wy, z: depth + bDepth * 0.36 }, cam);
        if (w0 && w1) {
          ctx.strokeStyle = rgba(accentR, accentG, accentB, (0.35 + 0.35 * hash1(seed + row * 7.7)) * fog);
          ctx.lineWidth = Math.max(0.8, w0.scale * 0.16);
          ctx.beginPath();
          ctx.moveTo(w0.x, w0.y);
          ctx.lineTo(w1.x, w1.y);
          ctx.stroke();
        }
      }

      if (hash1(seed + 9.2) > 0.52 && depth < 75) {
        const signY = by + 3.8 + hash1(seed + 10.1) * Math.min(6.5, bHeight * 0.55);
        const sx = innerFaceX - side * 0.25;
        const s0 = projectPoint({ x: sx, y: signY, z: depth - 1.1 }, cam);
        const s1 = projectPoint({ x: sx, y: signY, z: depth + 1.1 }, cam);
        const s2 = projectPoint({ x: sx, y: signY + 1.5, z: depth + 1.1 }, cam);
        const s3 = projectPoint({ x: sx, y: signY + 1.5, z: depth - 1.1 }, cam);
        if (s0 && s1 && s2 && s3) {
          drawPolygon(
            ctx,
            [s0, s1, s2, s3],
            rgba(accentR, accentG, accentB, 0.24 * fog),
            rgba(accentR, accentG, accentB, 0.72 * fog),
            Math.max(0.8, s0.scale * 0.04)
          );
        }
      }

      const poleX = curveX + side * 5.6;
      const pBase = projectPoint({ x: poleX, y: slopeY, z: depth }, cam);
      const pTop = projectPoint({ x: poleX, y: slopeY + 4.8, z: depth }, cam);
      const pHead = projectPoint({ x: poleX - side * 1.45, y: slopeY + 4.95, z: depth }, cam);
      if (pBase && pTop && pHead) {
        ctx.strokeStyle = rgba(164, 140, 212, 0.45 * fog);
        ctx.lineWidth = Math.max(0.8, pBase.scale * 0.08);
        ctx.beginPath();
        ctx.moveTo(pBase.x, pBase.y);
        ctx.lineTo(pTop.x, pTop.y);
        ctx.lineTo(pHead.x, pHead.y);
        ctx.stroke();

        const lampR = isCyan ? 109 : 255;
        const lampG = isCyan ? 231 : 134;
        const lampB = isCyan ? 255 : 209;
        drawRadialGlow(ctx, pHead.x, pHead.y, Math.max(6, pHead.scale * 1.1), rgba(lampR, lampG, lampB, 0.75 * fog), rgba(lampR, lampG, lampB, 0));
        const roadHit = projectPoint({ x: poleX - side * 1.6, y: slopeY + 0.02, z: depth }, cam);
        if (roadHit) {
          drawRadialGlow(ctx, roadHit.x, roadHit.y, Math.max(5, roadHit.scale * 1.55), rgba(lampR, lampG, lampB, 0.24 * fog), rgba(lampR, lampG, lampB, 0));
        }
      }
    }

    if (worldSlot % 4 === 0 && depth > 6 && depth < 84) {
      const gL = projectPoint({ x: curveX - 5.7, y: slopeY + 5.8, z: depth }, cam);
      const gR = projectPoint({ x: curveX + 5.7, y: slopeY + 5.8, z: depth }, cam);
      const gBaseL = projectPoint({ x: curveX - 5.7, y: slopeY, z: depth }, cam);
      const gBaseR = projectPoint({ x: curveX + 5.7, y: slopeY, z: depth }, cam);
      if (gL && gR && gBaseL && gBaseR) {
        ctx.strokeStyle = rgba(109, 231, 255, 0.45 * fog);
        ctx.lineWidth = Math.max(1, gL.scale * 0.11);
        ctx.beginPath();
        ctx.moveTo(gBaseL.x, gBaseL.y);
        ctx.lineTo(gL.x, gL.y);
        ctx.lineTo(gR.x, gR.y);
        ctx.lineTo(gBaseR.x, gBaseR.y);
        ctx.stroke();
      }
    }
  }
}

function drawOncomingTraffic(ctx: CanvasRenderingContext2D, cam: Camera3D, elapsed: number): void {
  for (let idx = 0; idx < 2; idx++) {
    const depth = 90 - wrap(elapsed * 34 + idx * 45, 84);
    if (depth < 7) continue;
    const fog = clamp(1 - depth / 92, 0.08, 1);
    const cx = roadCurve(depth, elapsed) - 3.1;
    const cy = roadSlope(depth, elapsed);

    const batch = new DepthBatch();
    batch.addBox(cx, cy + 0.42, depth + 0.8, 1.65, 0.56, 2.8, cam, {
      front: rgba(24, 15, 42, 0.94 * fog),
      left: rgba(18, 12, 34, 0.9 * fog),
      right: rgba(34, 22, 58, 0.92 * fog),
      top: rgba(44, 28, 72, 0.88 * fog),
      stroke: rgba(109, 231, 255, 0.28 * fog),
    });
    batch.addBox(cx, cy + 0.84, depth + 1.1, 1.24, 0.36, 1.35, cam, {
      front: rgba(18, 22, 48, 0.92 * fog),
      left: rgba(16, 16, 36, 0.88 * fog),
      right: rgba(28, 26, 56, 0.9 * fog),
      top: rgba(48, 30, 78, 0.85 * fog),
      stroke: rgba(255, 177, 112, 0.25 * fog),
    });
    batch.flush(ctx);

    const hlL = projectPoint({ x: cx - 0.56, y: cy + 0.46, z: depth - 0.62 }, cam);
    const hlR = projectPoint({ x: cx + 0.56, y: cy + 0.46, z: depth - 0.62 }, cam);
    if (!hlL || !hlR) continue;
    const rad = Math.max(2.4, hlL.scale * 0.28);
    drawRadialGlow(ctx, hlL.x, hlL.y, rad * 2.4, rgba(255, 232, 186, 0.88 * fog), rgba(255, 177, 112, 0));
    drawRadialGlow(ctx, hlR.x, hlR.y, rad * 2.4, rgba(255, 232, 186, 0.88 * fog), rgba(255, 177, 112, 0));
    ctx.fillStyle = rgba(255, 248, 226, 0.95 * fog);
    ctx.fillRect(hlL.x - rad * 0.6, hlL.y - rad * 0.26, rad * 1.2, rad * 0.52);
    ctx.fillRect(hlR.x - rad * 0.6, hlR.y - rad * 0.26, rad * 1.2, rad * 0.52);
  }
}

function drawHeroSportsCar(ctx: CanvasRenderingContext2D, cam: Camera3D, elapsed: number): void {
  const carZ = 6.2;
  const laneWave = Math.sin(elapsed * 0.42) * 0.52 + Math.cos(elapsed * 0.21) * 0.24;
  const carX = roadCurve(carZ, elapsed) + 1.1 + laneWave;
  const roadY = roadSlope(carZ, elapsed);
  const bob = Math.sin(elapsed * 14.5) * 0.018 + Math.sin(elapsed * 5.2) * 0.012;
  const carY = roadY + 0.26 + bob;
  const steerYaw = Math.cos(elapsed * 0.42) * 0.065;
  const roll = -Math.cos(elapsed * 0.42) * 0.032;

  const local = (lx: number, ly: number, lz: number): Vec3 => {
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const rx = lx * cr - ly * sr;
    const ry = lx * sr + ly * cr;
    const cy = Math.cos(steerYaw);
    const sy = Math.sin(steerYaw);
    return {
      x: carX + rx * cy + lz * sy,
      y: carY + ry,
      z: carZ - rx * sy + lz * cy,
    };
  };

  for (const beamSide of [-0.65, 0.65]) {
    const bNearL = projectPoint({ x: carX + beamSide - 0.22, y: roadY + 0.04, z: carZ + 1.9 }, cam);
    const bNearR = projectPoint({ x: carX + beamSide + 0.22, y: roadY + 0.04, z: carZ + 1.9 }, cam);
    const farZ = carZ + 16;
    const farCurve = roadCurve(farZ, elapsed) - roadCurve(carZ, elapsed);
    const farY = roadSlope(farZ, elapsed) + 0.04;
    const bFarR = projectPoint({ x: carX + farCurve + beamSide * 2.1 + 1.1, y: farY, z: farZ }, cam);
    const bFarL = projectPoint({ x: carX + farCurve + beamSide * 2.1 - 1.1, y: farY, z: farZ }, cam);
    if (bNearL && bNearR && bFarR && bFarL) {
      const grad = ctx.createLinearGradient(bNearL.x, bNearL.y, bFarL.x, bFarL.y);
      grad.addColorStop(0, rgba(168, 240, 255, 0.26));
      grad.addColorStop(1, rgba(109, 231, 255, 0));
      drawPolygon(ctx, [bNearL, bNearR, bFarR, bFarL], grad);
    }
  }

  const shadowCenter = projectPoint({ x: carX, y: roadY + 0.02, z: carZ + 0.4 }, cam);
  if (shadowCenter) {
    const sw = shadowCenter.scale * 1.48;
    const sh = shadowCenter.scale * 0.36;
    ctx.fillStyle = rgba(6, 3, 14, 0.8);
    ctx.beginPath();
    ctx.ellipse(shadowCenter.x, shadowCenter.y, sw, sh, 0, 0, TAU);
    ctx.fill();
    drawRadialGlow(ctx, shadowCenter.x, shadowCenter.y + sh * 0.2, sw * 1.45, rgba(255, 92, 198, 0.36), rgba(109, 231, 255, 0));
  }

  const batch = new DepthBatch();

  const wheelSpin = elapsed * 18;
  for (const wx of [-0.94, 0.94]) {
    for (const wz of [-0.95, 1.35]) {
      batch.addBox(carX + wx, carY + 0.14, carZ + wz, 0.36, 0.54, 0.64, cam, {
        front: "#0d0919",
        left: "#130d24",
        right: "#130d24",
        top: "#19122e",
        stroke: rgba(109, 231, 255, 0.28 + 0.15 * Math.sin(wheelSpin)),
      });
    }
  }

  const lowerPts = [
    local(-1.04, 0.12, -1.55),
    local(1.04, 0.12, -1.55),
    local(1.08, 0.62, -1.42),
    local(-1.08, 0.62, -1.42),
    local(-0.98, 0.12, 1.85),
    local(0.98, 0.12, 1.85),
    local(0.98, 0.56, 1.72),
    local(-0.98, 0.56, 1.72),
  ];
  const lp = (idx: number): Vec3 => lowerPts[idx] ?? { x: carX, y: carY, z: carZ };

  batch.add3D([lp(0), lp(1), lp(2), lp(3)], cam, "#23123d", rgba(255, 134, 209, 0.58), 1.1);
  batch.add3D([lp(4), lp(0), lp(3), lp(7)], cam, "#1c0f33", rgba(109, 231, 255, 0.38), 1);
  batch.add3D([lp(1), lp(5), lp(6), lp(2)], cam, "#321a56", rgba(255, 134, 209, 0.48), 1);
  batch.add3D([lp(3), lp(2), lp(6), lp(7)], cam, "#3d2268", rgba(109, 231, 255, 0.52), 1);

  const cabin = [
    local(-0.76, 0.62, -0.78),
    local(0.76, 0.62, -0.78),
    local(0.62, 1.06, -0.1),
    local(-0.62, 1.06, -0.1),
    local(-0.62, 1.06, 0.82),
    local(0.62, 1.06, 0.82),
    local(0.76, 0.58, 1.15),
    local(-0.76, 0.58, 1.15),
  ];
  const cp = (idx: number): Vec3 => cabin[idx] ?? { x: carX, y: carY, z: carZ };

  batch.add3D([cp(0), cp(1), cp(2), cp(3)], cam, "#161130", rgba(109, 231, 255, 0.65), 1.1);
  batch.add3D([cp(3), cp(2), cp(5), cp(4)], cam, "#4b2779", rgba(255, 177, 112, 0.55), 1);
  batch.add3D([cp(7), cp(0), cp(3), cp(4)], cam, "#1b143b", rgba(109, 231, 255, 0.42), 1);
  batch.add3D([cp(1), cp(6), cp(5), cp(2)], cam, "#271c52", rgba(255, 134, 209, 0.45), 1);

  const spoiler = [local(-1.06, 0.86, -1.58), local(1.06, 0.86, -1.58), local(1.04, 0.88, -1.26), local(-1.04, 0.88, -1.26)];
  batch.add3D(spoiler, cam, "#341957", rgba(255, 134, 209, 0.76), 1.2, -0.15);

  batch.flush(ctx);

  for (let slat = 0; slat < 4; slat++) {
    const frac = slat / 4;
    const yL = 0.66 + frac * 0.34;
    const zL = -0.82 + frac * 0.58;
    const leftPt = projectPoint(local(-0.62 + frac * 0.08, yL, zL), cam);
    const rightPt = projectPoint(local(0.62 - frac * 0.08, yL, zL), cam);
    if (leftPt && rightPt) {
      ctx.strokeStyle = rgba(109, 231, 255, 0.52);
      ctx.lineWidth = Math.max(0.8, leftPt.scale * 0.034);
      ctx.beginPath();
      ctx.moveTo(leftPt.x, leftPt.y);
      ctx.lineTo(rightPt.x, rightPt.y);
      ctx.stroke();
    }
  }

  const tailL0 = projectPoint(local(-0.94, 0.45, -1.52), cam);
  const tailL1 = projectPoint(local(-0.28, 0.45, -1.52), cam);
  const tailR0 = projectPoint(local(0.28, 0.45, -1.52), cam);
  const tailR1 = projectPoint(local(0.94, 0.45, -1.52), cam);
  const pulse = 0.84 + 0.16 * Math.sin(elapsed * 2.8);

  if (tailL0 && tailL1) {
    ctx.strokeStyle = rgba(255, 64, 152, 0.96 * pulse);
    ctx.lineWidth = Math.max(2.4, tailL0.scale * 0.09);
    ctx.beginPath();
    ctx.moveTo(tailL0.x, tailL0.y);
    ctx.lineTo(tailL1.x, tailL1.y);
    ctx.stroke();
    drawRadialGlow(ctx, (tailL0.x + tailL1.x) * 0.5, tailL0.y, tailL0.scale * 0.82, rgba(255, 72, 165, 0.65 * pulse), rgba(255, 72, 165, 0));
  }
  if (tailR0 && tailR1) {
    ctx.strokeStyle = rgba(255, 64, 152, 0.96 * pulse);
    ctx.lineWidth = Math.max(2.4, tailR0.scale * 0.09);
    ctx.beginPath();
    ctx.moveTo(tailR0.x, tailR0.y);
    ctx.lineTo(tailR1.x, tailR1.y);
    ctx.stroke();
    drawRadialGlow(ctx, (tailR0.x + tailR1.x) * 0.5, tailR0.y, tailR0.scale * 0.82, rgba(255, 72, 165, 0.65 * pulse), rgba(255, 72, 165, 0));
  }

  const plate = projectPoint(local(0, 0.36, -1.53), cam);
  if (plate) {
    const pw = plate.scale * 0.32;
    const ph = plate.scale * 0.11;
    ctx.fillStyle = rgba(109, 231, 255, 0.9);
    ctx.fillRect(plate.x - pw * 0.5, plate.y - ph * 0.5, pw, ph);
    drawRadialGlow(ctx, plate.x, plate.y, pw * 1.4, rgba(109, 231, 255, 0.44), rgba(109, 231, 255, 0));
  }

  for (const ex of [-0.52, 0.52]) {
    const pipe = projectPoint(local(ex, 0.19, -1.54), cam);
    if (pipe) {
      drawRadialGlow(ctx, pipe.x, pipe.y, pipe.scale * 0.16, rgba(255, 168, 96, 0.72 * pulse), rgba(255, 92, 148, 0));
    }
    const refNear = projectPoint({ x: carX + ex * 1.05, y: roadY + 0.01, z: carZ - 1.6 }, cam);
    const refFar = projectPoint({ x: carX + ex * 1.15, y: roadY + 0.01, z: carZ - 3.9 }, cam);
    if (refNear && refFar) {
      const grad = ctx.createLinearGradient(refNear.x, refNear.y, refFar.x, refFar.y);
      grad.addColorStop(0, rgba(255, 72, 165, 0.5 * pulse));
      grad.addColorStop(1, rgba(255, 72, 165, 0));
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, refNear.scale * 0.24);
      ctx.beginPath();
      ctx.moveTo(refNear.x, refNear.y);
      ctx.lineTo(refFar.x, refFar.y);
      ctx.stroke();
    }
  }
}

export function renderNeonDrive(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  const horizonY = height * 0.53;

  drawSkyGradient(ctx, width, height, [
    [0, "#0e0a22"],
    [0.34, "#1e1135"],
    [0.54, "#3b1950"],
    [0.72, "#1c1030"],
    [1, "#120c21"],
  ]);

  drawStarfield(ctx, width, height, 65, elapsed, [238, 206, 255], 0.5, 11, -elapsed * 1.8);
  drawSynthSun(ctx, width * 0.49, horizonY - height * 0.08, Math.min(width, height) * 0.16, elapsed);
  drawHorizonMountains(ctx, width, horizonY, elapsed);

  const cam: Camera3D = makeCamera(width, height, {
    x: roadCurve(1.4, elapsed) + Math.sin(elapsed * 0.42) * 0.26,
    y: 2.05 + Math.sin(elapsed * 1.3) * 0.05,
    z: 0,
    fov: Math.min(width, height) * 0.98,
    pitch: -0.055,
    yaw: -Math.sin(elapsed * 0.19) * 0.035,
    roll: -Math.cos(elapsed * 0.42) * 0.012,
    cx: width * 0.5,
    cy: horizonY,
  });

  drawHighway(ctx, cam, elapsed);
  drawPassingCityAndLamps(ctx, cam, elapsed);
  drawOncomingTraffic(ctx, cam, elapsed);
  drawHeroSportsCar(ctx, cam, elapsed);

  drawContrastVeil(ctx, width, height, 20, 14, 36, 0.34, 0.2, 0.16);
}
