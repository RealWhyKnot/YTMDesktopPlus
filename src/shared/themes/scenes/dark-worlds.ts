import {
  TAU,
  clamp,
  drawContrastVeil,
  drawPolygon,
  drawRadialGlow,
  drawSkyGradient,
  drawStarfield,
  fbm1d,
  hash1,
  lerp,
  makeCamera,
  projectPoint,
  rgba,
  wrap,
} from "./engine3d";
import type { ProjectedPoint, SceneFrame } from "./types";

export function renderAbyss(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#083040"],
    [0.36, "#052230"],
    [0.74, "#04151d"],
    [1, "#020c12"],
  ]);

  ctx.save();
  for (let ray = 0; ray < 6; ray++) {
    const baseX = width * (0.14 + ray * 0.15) + Math.sin(elapsed * 0.32 + ray * 1.4) * width * 0.04;
    const spread = width * (0.045 + 0.02 * Math.sin(elapsed * 0.48 + ray));
    const grad = ctx.createLinearGradient(baseX, 0, baseX + spread * 1.4, height * 0.85);
    grad.addColorStop(0, rgba(95, 240, 224, 0.13));
    grad.addColorStop(0.6, rgba(71, 234, 210, 0.04));
    grad.addColorStop(1, rgba(4, 21, 29, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - spread * 0.4, 0);
    ctx.lineTo(baseX + spread * 0.5, 0);
    ctx.lineTo(baseX + spread * 2.2, height * 0.88);
    ctx.lineTo(baseX + spread * 0.4, height * 0.88);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const cam = makeCamera(width, height, {
    x: Math.sin(elapsed * 0.18) * 1.4,
    y: 3.1,
    z: 0,
    fov: Math.min(width, height) * 0.9,
    pitch: -0.14,
    cx: width * 0.5,
    cy: height * 0.56,
  });

  const rows = 14;
  const cols = 16;
  const travel = elapsed * 2.4;
  const zStep = 3.2;
  const baseRow = Math.floor(travel / zStep);
  const subZ = travel - baseRow * zStep;

  for (let row = rows - 1; row >= 0; row--) {
    const depth = 3.5 + row * zStep - subZ;
    if (depth < 1.5) continue;
    const worldR = baseRow + row;
    const fog = clamp(1 - depth / (rows * zStep), 0.06, 1);
    const linePts: ProjectedPoint[] = [];
    for (let col = 0; col <= cols; col++) {
      const gx = (col - cols * 0.5) * 2.1;
      const canyon = Math.abs(col - cols * 0.5) * 0.24;
      const elev = (fbm1d(worldR * 0.28 + col * 0.41, 3) - 0.5) * 2.4 + canyon * canyon * 0.45 - 2.4;
      const pt = projectPoint({ x: gx, y: elev, z: depth }, cam);
      if (pt) linePts.push(pt);
    }
    if (linePts.length > 1) {
      ctx.strokeStyle = rgba(71, 234, 210, 0.22 * fog);
      ctx.lineWidth = Math.max(0.7, 1.3 * fog);
      ctx.beginPath();
      const first = linePts[0];
      if (first) ctx.moveTo(first.x, first.y);
      for (let idx = 1; idx < linePts.length; idx++) {
        const pt = linePts[idx];
        if (pt) ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  }

  for (let jelly = 0; jelly < 5; jelly++) {
    const jz = 7 + jelly * 6.5;
    const jx = Math.sin(elapsed * 0.22 + jelly * 2.1) * 5.2 + (jelly - 2) * 2.1;
    const pulse = Math.sin(elapsed * 2.2 + jelly * 1.3);
    const jy = 1.4 + Math.cos(elapsed * 0.45 + jelly * 1.7) * 1.1 + pulse * 0.16;
    const center = projectPoint({ x: jx, y: jy, z: jz }, cam);
    if (!center) continue;
    const radius = center.scale * (0.62 + pulse * 0.08);
    const fog = clamp(1 - jz / 42, 0.22, 1);
    drawRadialGlow(ctx, center.x, center.y, radius * 2.5, rgba(71, 234, 210, 0.26 * fog), rgba(4, 21, 29, 0));

    ctx.fillStyle = rgba(102, 245, 228, 0.3 * fog);
    ctx.strokeStyle = rgba(176, 255, 246, 0.72 * fog);
    ctx.lineWidth = Math.max(1, radius * 0.06);
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, Math.PI, TAU);
    ctx.quadraticCurveTo(center.x, center.y + radius * 0.28, center.x - radius, center.y);
    ctx.fill();
    ctx.stroke();

    for (let tent = -2; tent <= 2; tent++) {
      ctx.strokeStyle = rgba(71, 234, 210, 0.36 * fog);
      ctx.lineWidth = Math.max(0.7, radius * 0.035);
      ctx.beginPath();
      const sx = center.x + tent * radius * 0.28;
      ctx.moveTo(sx, center.y + radius * 0.06);
      for (let seg = 1; seg <= 5; seg++) {
        const sy = center.y + radius * (0.06 + seg * 0.42);
        const wave = Math.sin(elapsed * 3.1 + jelly + seg * 0.9 + tent) * radius * 0.16;
        ctx.lineTo(sx + wave, sy);
      }
      ctx.stroke();
    }
  }

  for (let fish = 0; fish < 9; fish++) {
    const fz = 11 + (fish % 4) * 4.5;
    const fx = wrap(elapsed * 3.2 + fish * 2.1, 24) - 12;
    const fy = -0.3 + Math.sin(elapsed * 1.4 + fish * 0.8) * 0.9;
    const pt = projectPoint({ x: fx, y: fy, z: fz }, cam);
    if (!pt) continue;
    const len = Math.max(4, pt.scale * 0.28);
    ctx.fillStyle = rgba(120, 245, 232, 0.44);
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, len, len * 0.34, 0, 0, TAU);
    ctx.fill();
  }

  const subX = width * 0.78 + Math.sin(elapsed * 0.24) * 32;
  const subY = height * 0.46 + Math.cos(elapsed * 0.38) * 14;
  const beamGrad = ctx.createLinearGradient(subX - 18, subY, subX - width * 0.28, subY + 42);
  beamGrad.addColorStop(0, rgba(142, 255, 238, 0.24));
  beamGrad.addColorStop(1, rgba(71, 234, 210, 0));
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(subX - 16, subY - 3);
  ctx.lineTo(subX - width * 0.28, subY - 46);
  ctx.lineTo(subX - width * 0.28, subY + 56);
  ctx.lineTo(subX - 16, subY + 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(12, 52, 64, 0.82);
  ctx.beginPath();
  ctx.ellipse(subX, subY, 22, 9, 0, 0, TAU);
  ctx.fill();
  ctx.fillRect(subX - 5, subY - 15, 10, 8);
  drawRadialGlow(ctx, subX - 16, subY, 10, rgba(188, 255, 246, 0.72), rgba(71, 234, 210, 0));

  for (let bub = 0; bub < 34; bub++) {
    const bx = hash1(bub * 4.3) * width + Math.sin(elapsed * 0.9 + bub) * 14;
    const by = height - wrap(hash1(bub * 7.1) * height + elapsed * (18 + hash1(bub * 2.9) * 26), height + 40) + 20;
    const br = 1.2 + hash1(bub * 9.7) * 3.2;
    ctx.strokeStyle = rgba(154, 246, 235, 0.36);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, TAU);
    ctx.stroke();
  }

  drawContrastVeil(ctx, width, height, 4, 21, 29, 0.36, 0.24, 0.2);
}

export function renderAurora(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  const horizonY = height * 0.68;

  drawSkyGradient(ctx, width, height, [
    [0, "#070f21"],
    [0.44, "#0d1730"],
    [0.68, "#162848"],
    [1, "#091122"],
  ]);

  drawStarfield(ctx, width, height, 75, elapsed, [226, 250, 255], 0.64, 23, elapsed * 0.8);

  const ribbons = [
    { yBase: 0.24, amp: 0.08, speed: 0.34, c1: [96, 255, 200] as const, c2: [148, 118, 230] as const, heightFrac: 0.24 },
    { yBase: 0.34, amp: 0.06, speed: -0.26, c1: [64, 224, 198] as const, c2: [110, 148, 242] as const, heightFrac: 0.21 },
    { yBase: 0.42, amp: 0.05, speed: 0.21, c1: [144, 255, 207] as const, c2: [176, 128, 240] as const, heightFrac: 0.16 },
  ];

  const cols = 48;
  for (let rIdx = 0; rIdx < ribbons.length; rIdx++) {
    const rb = ribbons[rIdx];
    if (!rb) continue;
    for (let col = 0; col < cols; col++) {
      const frac = col / cols;
      const px = frac * width;
      const colW = width / cols + 1.5;
      const fold = Math.sin(frac * 7.2 + elapsed * rb.speed + rIdx * 1.9) * Math.cos(frac * 3.4 - elapsed * 0.18);
      const yTop = height * (rb.yBase + fold * rb.amp);
      const curtainH = height * rb.heightFrac * (0.72 + 0.45 * Math.sin(frac * 11 + elapsed * 0.55 + rIdx));
      const intensity = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(frac * 9.5 + elapsed * 0.72 + rIdx * 2.1));

      const grad = ctx.createLinearGradient(px, yTop + curtainH, px, yTop - curtainH * 0.35);
      grad.addColorStop(0, rgba(rb.c1[0], rb.c1[1], rb.c1[2], 0));
      grad.addColorStop(0.24, rgba(rb.c1[0], rb.c1[1], rb.c1[2], intensity));
      grad.addColorStop(0.68, rgba(rb.c2[0], rb.c2[1], rb.c2[2], intensity * 0.65));
      grad.addColorStop(1, rgba(rb.c2[0], rb.c2[1], rb.c2[2], 0));
      ctx.fillStyle = grad;
      ctx.fillRect(px, yTop - curtainH * 0.35, colW, curtainH * 1.35);
    }
  }

  for (let layer = 0; layer < 2; layer++) {
    const isFar = layer === 0;
    const parallax = elapsed * (isFar ? 4.5 : 10.5);
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    const steps = 40;
    for (let idx = 0; idx <= steps; idx++) {
      const px = (idx / steps) * width;
      const coord = idx * 0.24 + parallax * 0.014 + layer * 17;
      const ridge = (fbm1d(coord, 3) * (isFar ? 78 : 54) + Math.abs(Math.sin(coord * 1.3)) * (isFar ? 44 : 26)) * (height / 540);
      ctx.lineTo(px, horizonY - ridge);
    }
    ctx.lineTo(width, horizonY);
    ctx.closePath();
    ctx.fillStyle = isFar ? "#121f3a" : "#0b1428";
    ctx.fill();
    ctx.strokeStyle = rgba(144, 255, 207, isFar ? 0.14 : 0.26);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  waterGrad.addColorStop(0, "#10213d");
  waterGrad.addColorStop(0.55, "#0a1428");
  waterGrad.addColorStop(1, "#070d1c");
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  for (let rip = 0; rip < 26; rip++) {
    const ry = horizonY + 6 + (rip / 26) * (height - horizonY - 8);
    const sway = Math.sin(elapsed * 1.1 + rip * 0.7) * 32;
    const rw = width * (0.14 + hash1(rip * 3.1) * 0.34);
    const rx = wrap(hash1(rip * 5.7) * width + sway, width + rw) - rw * 0.5;
    ctx.fillStyle = rgba(144, 255, 207, 0.075 * (1 - rip / 28));
    ctx.fillRect(rx, ry, rw, 1.5);
  }

  drawContrastVeil(ctx, width, height, 11, 17, 37, 0.32, 0.24, 0.26);
}

export function renderDrift(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#0f2035"],
    [0.4, "#243d5a"],
    [0.64, "#57485d"],
    [0.82, "#243548"],
    [1, "#142334"],
  ]);

  drawRadialGlow(ctx, width * 0.66, height * 0.52, width * 0.42, rgba(242, 168, 152, 0.2), rgba(20, 35, 52, 0));

  const cam = makeCamera(width, height, {
    x: Math.sin(elapsed * 0.16) * 2.4,
    y: 4.8 + Math.cos(elapsed * 0.22) * 0.35,
    z: 0,
    fov: Math.min(width, height) * 0.92,
    pitch: -0.14,
    cx: width * 0.5,
    cy: height * 0.52,
  });

  const rows = 15;
  const cols = 22;
  const zStep = 3.8;
  const travel = elapsed * 4.2;
  const baseRow = Math.floor(travel / zStep);
  const subZ = travel - baseRow * zStep;

  for (let row = rows - 1; row >= 0; row--) {
    const depth = 4 + row * zStep - subZ;
    if (depth < 2) continue;
    const worldR = baseRow + row;
    const fog = clamp(1 - depth / (rows * zStep), 0.08, 1);

    const pts: ProjectedPoint[] = [];
    for (let col = 0; col <= cols; col++) {
      const gx = (col - cols * 0.5) * 3.1;
      const ridgeH =
        (fbm1d(worldR * 0.22 + col * 0.31, 3) * 5.8 + Math.sin(col * 0.55 + worldR * 0.18) * 1.8 - 2.2) * (0.55 + Math.abs(col - cols * 0.5) * 0.08);
      const pt = projectPoint({ x: gx, y: ridgeH, z: depth }, cam);
      if (pt) pts.push(pt);
    }
    if (pts.length > 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (first && last) {
        ctx.beginPath();
        ctx.moveTo(first.x, height);
        for (const pt of pts) ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(last.x, height);
        ctx.closePath();
        const shadeR = lerp(56, 20, fog);
        const shadeG = lerp(74, 35, fog);
        const shadeB = lerp(98, 52, fog);
        ctx.fillStyle = rgba(shadeR, shadeG, shadeB, 0.92);
        ctx.fill();
        ctx.strokeStyle = rgba(184, 221, 255, 0.22 * fog);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    if (row % 3 === 1) {
      const mistY = height * (0.48 + (1 - fog) * 0.16);
      const mx = wrap(hash1(worldR * 3.3) * width + elapsed * (8 + row * 1.4), width + 320) - 160;
      drawRadialGlow(ctx, mx, mistY, width * 0.22, rgba(226, 236, 248, 0.09 * fog), rgba(20, 35, 52, 0));
    }
  }

  drawContrastVeil(ctx, width, height, 20, 35, 52, 0.32, 0.26, 0.24);
}

export function renderEmber(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#190c16"],
    [0.44, "#251019"],
    [0.78, "#3e1722"],
    [1, "#2a0f17"],
  ]);

  drawRadialGlow(ctx, width * 0.32, height * 1.04, width * 0.52, rgba(220, 82, 42, 0.34), rgba(37, 16, 25, 0));
  drawRadialGlow(ctx, width * 0.74, height * 1.06, width * 0.56, rgba(255, 134, 72, 0.28), rgba(37, 16, 25, 0));

  const cam = makeCamera(width, height, {
    x: Math.sin(elapsed * 0.2) * 0.9,
    y: 2.2,
    z: 0,
    fov: Math.min(width, height) * 0.92,
    pitch: -0.05,
    cx: width * 0.5,
    cy: height * 0.62,
  });

  for (let col = 10; col >= 0; col--) {
    const depth = 5 + col * 5.2;
    const fog = clamp(1 - depth / 62, 0.1, 1);
    for (const side of [-1, 1] as const) {
      const seed = col * 9.7 + (side > 0 ? 41 : 13);
      const colH = 3.5 + hash1(seed) * 7.5;
      const colW = 1.8 + hash1(seed + 1.3) * 2.2;
      const cx = side * (4.4 + hash1(seed + 2.1) * 5.5);
      const p0 = projectPoint({ x: cx - colW * 0.5, y: -3, z: depth }, cam);
      const p1 = projectPoint({ x: cx + colW * 0.5, y: -3, z: depth }, cam);
      const p2 = projectPoint({ x: cx + colW * 0.42, y: colH - 3, z: depth }, cam);
      const p3 = projectPoint({ x: cx - colW * 0.42, y: colH - 3, z: depth }, cam);
      if (p0 && p1 && p2 && p3) {
        drawPolygon(ctx, [p0, p1, p2, p3], rgba(34, 15, 23, 0.88 * fog), rgba(255, 134, 72, 0.16 * fog), 1);
      }
    }
  }

  for (let idx = 0; idx < 68; idx++) {
    const seed = idx * 5.17;
    const depth = 2.8 + hash1(seed) * 26;
    const speed = 1.6 + hash1(seed + 1.1) * 2.6;
    const rise = wrap(elapsed * speed + hash1(seed + 2.3) * 14, 14) - 4;
    const spiral = elapsed * (0.8 + hash1(seed + 3.4) * 1.2) + seed;
    const px = (hash1(seed + 4.7) - 0.5) * 18 + Math.sin(spiral) * (0.6 + rise * 0.14);
    const pt = projectPoint({ x: px, y: rise, z: depth }, cam);
    if (!pt) continue;
    const fade = clamp(1 - Math.abs(rise - 2.5) / 7.5, 0.08, 1) * clamp(1 - depth / 30, 0.15, 1);
    const rad = Math.max(1.1, pt.scale * (0.045 + hash1(seed + 6.2) * 0.055));
    const isHot = hash1(seed + 7.9) > 0.45;
    drawRadialGlow(ctx, pt.x, pt.y, rad * 3.8, rgba(255, isHot ? 196 : 132, isHot ? 112 : 76, 0.72 * fade), rgba(255, 96, 42, 0));
    ctx.fillStyle = rgba(255, 234, 186, 0.9 * fade);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, rad * 0.55, 0, TAU);
    ctx.fill();
  }

  drawContrastVeil(ctx, width, height, 37, 16, 25, 0.34, 0.24, 0.22);
}

export function renderPitch(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  drawStarfield(ctx, width, height, 85, elapsed, [186, 228, 255], 0.85, 41, -elapsed * 1.4);

  const planetR = Math.max(width, height) * 1.12;
  const planetX = width * 0.56;
  const planetY = height * 0.88 + planetR * 0.88;

  drawRadialGlow(ctx, planetX, planetY - planetR * 0.98, width * 0.48, rgba(72, 186, 255, 0.2), rgba(0, 0, 0, 0));

  ctx.save();
  ctx.beginPath();
  ctx.arc(planetX, planetY, planetR, Math.PI * 1.18, Math.PI * 1.82);
  ctx.strokeStyle = rgba(133, 219, 255, 0.62);
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(planetX, planetY, planetR - 2, 0, TAU);
  ctx.fillStyle = "#01060b";
  ctx.fill();
  ctx.restore();

  const cam = makeCamera(width, height, {
    x: 0,
    y: 0,
    z: -10,
    fov: Math.min(width, height) * 0.85,
    cx: width * 0.66,
    cy: height * 0.46,
  });

  const ringRadius = 3.2;
  const tiltX = 0.42;
  const rotY = elapsed * 0.24;
  const segs = 36;
  const ringPts: ProjectedPoint[] = [];
  for (let idx = 0; idx <= segs; idx++) {
    const angle = (idx / segs) * TAU;
    const rx = Math.cos(angle) * ringRadius;
    const rz = Math.sin(angle) * ringRadius;
    const x1 = rx * Math.cos(rotY) + rz * Math.sin(rotY);
    const z1 = -rx * Math.sin(rotY) + rz * Math.cos(rotY);
    const y2 = -z1 * Math.sin(tiltX);
    const z2 = z1 * Math.cos(tiltX);
    const pt = projectPoint({ x: x1, y: y2, z: z2 }, cam);
    if (pt) ringPts.push(pt);
  }

  if (ringPts.length > 2) {
    ctx.strokeStyle = rgba(133, 219, 255, 0.32);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const first = ringPts[0];
    if (first) ctx.moveTo(first.x, first.y);
    for (let idx = 1; idx < ringPts.length; idx++) {
      const pt = ringPts[idx];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    const beaconIdx = Math.floor(wrap(elapsed * 4.5, segs));
    const beacon = ringPts[beaconIdx];
    if (beacon) {
      drawRadialGlow(ctx, beacon.x, beacon.y, 22, rgba(168, 234, 255, 0.84), rgba(133, 219, 255, 0));
      ctx.strokeStyle = rgba(186, 236, 255, 0.74);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(beacon.x - 14, beacon.y - 4);
      ctx.lineTo(beacon.x + 14, beacon.y + 4);
      ctx.stroke();
      ctx.fillStyle = "#b8ecff";
      ctx.fillRect(beacon.x - 3, beacon.y - 3, 6, 6);
    }
  }

  for (let cluster = 0; cluster < 18; cluster++) {
    const cx = width * (0.28 + hash1(cluster * 3.7) * 0.56);
    const cy = height * (0.86 + hash1(cluster * 6.1) * 0.11);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 0.9 + cluster);
    drawRadialGlow(ctx, cx, cy, 4 + hash1(cluster * 8.3) * 5, rgba(133, 219, 255, 0.22 * pulse), rgba(0, 0, 0, 0));
  }

  drawContrastVeil(ctx, width, height, 0, 0, 0, 0.34, 0.16, 0.12);
}
