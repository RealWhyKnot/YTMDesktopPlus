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
  makeCamera,
  projectPoint,
  rgba,
  rotatePoint,
  wrap,
} from "./engine3d";
import type { ProjectedPoint, SceneFrame, Vec3 } from "./types";

export function renderWinter(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  const horizonY = height * 0.72;
  drawSkyGradient(ctx, width, height, [
    [0, "#091428"],
    [0.52, "#10213d"],
    [0.78, "#1b3358"],
    [1, "#0c192e"],
  ]);

  drawStarfield(ctx, width, height, 60, elapsed, [215, 240, 255], 0.65, 51, elapsed * 0.5);
  drawRadialGlow(ctx, width * 0.74, height * 0.24, Math.min(width, height) * 0.24, rgba(168, 224, 255, 0.28), rgba(12, 25, 46, 0));

  for (let layer = 0; layer < 2; layer++) {
    const isFar = layer === 0;
    const shift = elapsed * (isFar ? 3.5 : 8.5);
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let idx = 0; idx <= 32; idx++) {
      const px = (idx / 32) * width;
      const coord = idx * 0.28 + shift * 0.015 + layer * 13;
      const peak = (fbm1d(coord, 3) * (isFar ? 96 : 58) + 28) * (height / 540);
      ctx.lineTo(px, horizonY - peak + layer * 22);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = isFar ? "#172d4f" : "#112340";
    ctx.fill();
    ctx.strokeStyle = rgba(190, 232, 255, isFar ? 0.16 : 0.28);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  for (let pine = 0; pine < 12; pine++) {
    const tx = wrap(hash1(pine * 4.7) * width - elapsed * 14, width + 80) - 40;
    const th = 42 + hash1(pine * 7.3) * 56;
    const baseY = horizonY + 34 + (pine % 3) * 14;
    ctx.fillStyle = "#0a172b";
    ctx.beginPath();
    ctx.moveTo(tx, baseY - th);
    ctx.lineTo(tx - th * 0.34, baseY);
    ctx.lineTo(tx + th * 0.34, baseY);
    ctx.closePath();
    ctx.fill();
  }

  const cabinX = width * 0.64;
  const cabinY = horizonY + 18;
  ctx.fillStyle = "#0c182c";
  ctx.fillRect(cabinX - 24, cabinY - 22, 48, 22);
  ctx.beginPath();
  ctx.moveTo(cabinX - 30, cabinY - 22);
  ctx.lineTo(cabinX, cabinY - 40);
  ctx.lineTo(cabinX + 30, cabinY - 22);
  ctx.closePath();
  ctx.fill();
  const winGlow = 0.8 + 0.2 * Math.sin(elapsed * 2.1);
  ctx.fillStyle = rgba(251, 221, 160, 0.86 * winGlow);
  ctx.fillRect(cabinX - 12, cabinY - 14, 9, 9);
  ctx.fillRect(cabinX + 4, cabinY - 14, 9, 9);
  drawRadialGlow(ctx, cabinX, cabinY - 10, 44, rgba(251, 221, 160, 0.26 * winGlow), rgba(251, 221, 160, 0));

  for (let flake = 0; flake < 64; flake++) {
    const depth = 0.4 + hash1(flake * 3.1) * 1.1;
    const sx = wrap(hash1(flake * 6.7) * width + elapsed * 16 * depth + Math.sin(elapsed * 1.1 + flake) * 16, width);
    const sy = wrap(hash1(flake * 9.3) * height + elapsed * (22 + depth * 28), height);
    ctx.fillStyle = rgba(226, 245, 255, 0.28 + depth * 0.35);
    ctx.beginPath();
    ctx.arc(sx, sy, 1 + depth * 1.6, 0, TAU);
    ctx.fill();
  }

  drawContrastVeil(ctx, width, height, 12, 25, 46, 0.34, 0.24, 0.22);
}

export function renderSpring(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#e5f6ea"],
    [0.52, "#eef9ed"],
    [1, "#d8efd7"],
  ]);

  drawRadialGlow(ctx, width * 0.24, height * 0.22, width * 0.38, rgba(255, 225, 124, 0.48), rgba(238, 249, 237, 0));

  for (let cloud = 0; cloud < 4; cloud++) {
    const cx = wrap(hash1(cloud * 5.7) * width + elapsed * (7 + cloud * 2.5), width + 240) - 120;
    const cy = height * (0.16 + cloud * 0.065);
    const cw = 72 + cloud * 18;
    ctx.fillStyle = rgba(255, 255, 255, 0.56);
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, cw * 0.34, 0, 0, TAU);
    ctx.ellipse(cx - cw * 0.42, cy + 4, cw * 0.55, cw * 0.26, 0, 0, TAU);
    ctx.ellipse(cx + cw * 0.44, cy + 5, cw * 0.5, cw * 0.24, 0, 0, TAU);
    ctx.fill();
  }

  const hillColors = [rgba(164, 214, 178, 0.62), rgba(146, 204, 158, 0.58), rgba(126, 192, 146, 0.5)];
  for (let hill = 0; hill < 3; hill++) {
    const yBase = height * (0.68 + hill * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let idx = 0; idx <= 28; idx++) {
      const px = (idx / 28) * width;
      const wave = Math.sin(idx * 0.28 + hill * 1.9 + elapsed * (0.08 + hill * 0.04)) * (26 - hill * 5);
      ctx.lineTo(px, yBase + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = hillColors[hill] ?? rgba(146, 204, 158, 0.5);
    ctx.fill();
  }

  const millX = width * 0.74;
  const millY = height * 0.7;
  ctx.fillStyle = rgba(14, 104, 73, 0.24);
  ctx.beginPath();
  ctx.moveTo(millX - 10, millY);
  ctx.lineTo(millX - 5, millY - 46);
  ctx.lineTo(millX + 5, millY - 46);
  ctx.lineTo(millX + 10, millY);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(millX, millY - 42);
  ctx.rotate(elapsed * 0.52);
  ctx.strokeStyle = rgba(14, 104, 73, 0.34);
  ctx.lineWidth = 2.4;
  for (let blade = 0; blade < 4; blade++) {
    ctx.rotate(Math.PI * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -34);
    ctx.stroke();
    ctx.fillStyle = rgba(14, 104, 73, 0.16);
    ctx.fillRect(2, -32, 8, 22);
  }
  ctx.restore();

  for (let seed = 0; seed < 32; seed++) {
    const sx = wrap(hash1(seed * 3.9) * width + elapsed * (14 + hash1(seed * 2.1) * 14), width);
    const sy = wrap(hash1(seed * 7.3) * height - elapsed * 6 + Math.sin(elapsed * 1.4 + seed) * 18, height);
    ctx.fillStyle = rgba(255, 255, 255, 0.78);
    ctx.beginPath();
    ctx.arc(sx, sy, 1.8 + hash1(seed * 8.4) * 1.5, 0, TAU);
    ctx.fill();
  }

  drawContrastVeil(ctx, width, height, 238, 249, 237, 0.4, 0.34, 0.28);
}

export function renderSummer(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  const horizonY = height * 0.6;
  drawSkyGradient(ctx, width, height, [
    [0, "#fff8e4"],
    [0.44, "#fff1cf"],
    [0.6, "#ffe4b5"],
    [1, "#f7e3c3"],
  ]);

  const sunX = width * 0.32;
  const sunY = horizonY - height * 0.14;
  drawRadialGlow(ctx, sunX, sunY, Math.min(width, height) * 0.34, rgba(255, 198, 72, 0.42), rgba(255, 243, 218, 0));

  const seaGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  seaGrad.addColorStop(0, rgba(96, 182, 184, 0.32));
  seaGrad.addColorStop(0.5, rgba(64, 152, 162, 0.24));
  seaGrad.addColorStop(1, rgba(255, 236, 198, 0.38));
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  const cam = makeCamera(width, height, {
    x: 0,
    y: 2.2,
    z: 0,
    fov: Math.min(width, height) * 0.9,
    pitch: -0.09,
    cx: width * 0.5,
    cy: horizonY,
  });

  const scroll = wrap(elapsed * 2.4, 2.5);
  for (let row = 1; row < 14; row++) {
    const depth = row * 2.5 - scroll + 2.2;
    if (depth < 1.5) continue;
    const pts: ProjectedPoint[] = [];
    for (let col = -10; col <= 10; col++) {
      const gx = col * 1.9;
      const wy = Math.sin(gx * 0.55 + elapsed * 1.6 + row * 0.7) * 0.18 - 1.5;
      const pt = projectPoint({ x: gx, y: wy, z: depth }, cam);
      if (pt) pts.push(pt);
    }
    if (pts.length > 1) {
      ctx.strokeStyle = rgba(3, 96, 92, 0.16 * (1 - depth / 38));
      ctx.lineWidth = 1.2;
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

  for (let glint = 0; glint < 18; glint++) {
    const gy = horizonY + 8 + (glint / 18) * (height - horizonY - 12);
    const gw = 26 + glint * 8 + Math.sin(elapsed * 2.4 + glint) * 14;
    const gx = sunX + Math.sin(elapsed * 1.3 + glint * 0.8) * 12;
    ctx.fillStyle = rgba(255, 250, 224, 0.52 * (1 - glint / 22));
    ctx.fillRect(gx - gw * 0.5, gy, gw, 2.2);
  }

  for (let boat = 0; boat < 2; boat++) {
    const bx = wrap(width * (0.64 + boat * 0.2) - elapsed * (8 + boat * 4), width + 120) - 60;
    const by = horizonY + 12 + boat * 24;
    const scale = 0.8 + boat * 0.35;
    ctx.fillStyle = rgba(155, 53, 30, 0.28);
    ctx.beginPath();
    ctx.moveTo(bx, by - 28 * scale);
    ctx.lineTo(bx + 16 * scale, by - 4 * scale);
    ctx.lineTo(bx, by - 4 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(18, 47, 57, 0.26);
    ctx.beginPath();
    ctx.moveTo(bx - 12 * scale, by - 3 * scale);
    ctx.lineTo(bx + 18 * scale, by - 3 * scale);
    ctx.lineTo(bx + 12 * scale, by + 3 * scale);
    ctx.lineTo(bx - 8 * scale, by + 3 * scale);
    ctx.closePath();
    ctx.fill();
  }

  drawContrastVeil(ctx, width, height, 255, 243, 218, 0.42, 0.34, 0.28);
}

export function renderAutumn(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#24161a"],
    [0.44, "#3b211f"],
    [0.74, "#2d1a1a"],
    [1, "#1e1215"],
  ]);

  drawRadialGlow(ctx, width * 0.36, height * 0.44, width * 0.44, rgba(255, 168, 86, 0.26), rgba(36, 23, 25, 0));

  const cam = makeCamera(width, height, {
    x: Math.sin(elapsed * 0.2) * 0.6,
    y: 2.0,
    z: 0,
    fov: Math.min(width, height) * 0.9,
    pitch: -0.05,
    cx: width * 0.5,
    cy: height * 0.58,
  });

  const spacing = 6;
  const travel = elapsed * 4.5;
  const baseIdx = Math.floor(travel / spacing);
  const sub = travel - baseIdx * spacing;

  for (let idx = 9; idx >= 0; idx--) {
    const depth = 4 + idx * spacing - sub;
    if (depth < 2) continue;
    const fog = clamp(1 - depth / 62, 0.08, 1);
    for (const side of [-1, 1] as const) {
      const tx = side * (4.4 + hash1((baseIdx + idx) * 7.1 + side) * 2.4);
      const basePt = projectPoint({ x: tx, y: -1.8, z: depth }, cam);
      const forkPt = projectPoint({ x: tx, y: 2.8, z: depth }, cam);
      const archPt = projectPoint({ x: tx - side * 2.6, y: 5.4, z: depth }, cam);
      const outPt = projectPoint({ x: tx + side * 1.4, y: 5.2, z: depth }, cam);
      if (basePt && forkPt && archPt && outPt) {
        ctx.strokeStyle = rgba(52, 26, 24, 0.88 * fog);
        ctx.lineWidth = Math.max(2, basePt.scale * 0.34);
        ctx.beginPath();
        ctx.moveTo(basePt.x, basePt.y);
        ctx.lineTo(forkPt.x, forkPt.y);
        ctx.stroke();
        ctx.lineWidth = Math.max(1.2, basePt.scale * 0.18);
        ctx.beginPath();
        ctx.moveTo(forkPt.x, forkPt.y);
        ctx.lineTo(archPt.x, archPt.y);
        ctx.moveTo(forkPt.x, forkPt.y);
        ctx.lineTo(outPt.x, outPt.y);
        ctx.stroke();
        drawRadialGlow(ctx, archPt.x, archPt.y, basePt.scale * 3.1, rgba(224, 114, 52, 0.34 * fog), rgba(36, 23, 25, 0));
        drawRadialGlow(ctx, outPt.x, outPt.y, basePt.scale * 2.4, rgba(255, 178, 86, 0.24 * fog), rgba(36, 23, 25, 0));
      }
    }
  }

  for (let leaf = 0; leaf < 44; leaf++) {
    const seed = leaf * 5.83;
    const depth = 2.2 + hash1(seed) * 18;
    const px = wrap(hash1(seed + 1.2) * 26 - 13 + elapsed * (1.2 + hash1(seed + 2.3) * 1.4), 26) - 13;
    const py = 8 - wrap(hash1(seed + 3.4) * 16 + elapsed * (0.9 + hash1(seed + 4.5) * 1.1), 16);
    const rx = elapsed * (1.4 + hash1(seed + 5.6)) + seed;
    const ry = elapsed * (1.1 + hash1(seed + 6.7));
    const local: Vec3[] = [
      { x: 0, y: 0.28, z: 0 },
      { x: 0.22, y: 0.02, z: 0.05 },
      { x: 0, y: -0.24, z: 0 },
      { x: -0.22, y: 0.02, z: -0.05 },
    ];
    const pts: ProjectedPoint[] = [];
    for (const vert of local) {
      const rv = rotatePoint(vert, rx, ry, seed);
      const pt = projectPoint({ x: px + rv.x, y: py + rv.y, z: depth + rv.z }, cam);
      if (pt) pts.push(pt);
    }
    if (pts.length === 4) {
      const isWarm = hash1(seed + 8.1) > 0.45;
      drawPolygon(ctx, pts, rgba(isWarm ? 255 : 228, isWarm ? 168 : 112, isWarm ? 84 : 68, 0.62 * clamp(1 - depth / 22, 0.15, 1)));
    }
  }

  drawContrastVeil(ctx, width, height, 36, 23, 25, 0.34, 0.24, 0.24);
}
