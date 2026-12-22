import {
  DepthBatch,
  TAU,
  drawContrastVeil,
  drawPolygon,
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
import type { ProjectedPoint, SceneFrame, Vec3 } from "./types";

export function renderBlueprint(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#ddecfc"],
    [0.5, "#edf6ff"],
    [1, "#d9ebfc"],
  ]);

  const minor = 24;
  const major = 120;
  ctx.strokeStyle = rgba(12, 84, 174, 0.065);
  ctx.lineWidth = 1;
  for (let gx = 0; gx < width; gx += minor) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += minor) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(12, 84, 174, 0.14);
  for (let gx = 0; gx < width; gx += major) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += major) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  const cam = makeCamera(width, height, {
    x: 0,
    y: 0.4,
    z: -10.5,
    fov: Math.min(width, height) * 0.94,
    cx: width * 0.56,
    cy: height * 0.54,
  });

  const ry = elapsed * 0.34;
  const rx = 0.42 + Math.sin(elapsed * 0.25) * 0.14;
  const rings = 7;
  const segs = 18;
  const radius = 3.2;

  for (let ring = 1; ring < rings; ring++) {
    const phi = (ring / rings) * Math.PI - Math.PI * 0.5;
    const rr = Math.cos(phi) * radius;
    const yy = Math.sin(phi) * radius;
    const pts: ProjectedPoint[] = [];
    for (let seg = 0; seg <= segs; seg++) {
      const theta = (seg / segs) * TAU;
      const vert = rotatePoint({ x: Math.cos(theta) * rr, y: yy, z: Math.sin(theta) * rr }, rx, ry, 0);
      const pt = projectPoint(vert, cam);
      if (pt) pts.push(pt);
    }
    if (pts.length > 1) {
      ctx.strokeStyle = rgba(8, 74, 187, 0.24);
      ctx.lineWidth = 1.1;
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

  for (let seg = 0; seg < segs; seg += 2) {
    const theta = (seg / segs) * TAU;
    const pts: ProjectedPoint[] = [];
    for (let ring = 0; ring <= rings * 2; ring++) {
      const phi = (ring / (rings * 2)) * Math.PI - Math.PI * 0.5;
      const vert = rotatePoint(
        { x: Math.cos(theta) * Math.cos(phi) * radius, y: Math.sin(phi) * radius, z: Math.sin(theta) * Math.cos(phi) * radius },
        rx,
        ry,
        0
      );
      const pt = projectPoint(vert, cam);
      if (pt) pts.push(pt);
    }
    if (pts.length > 1) {
      ctx.strokeStyle = rgba(8, 74, 187, 0.22);
      ctx.lineWidth = 1;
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

  const batch = new DepthBatch();
  batch.addBox(
    0,
    0,
    0,
    2.2,
    2.2,
    2.2,
    cam,
    {
      front: rgba(8, 74, 187, 0.045),
      back: rgba(8, 74, 187, 0.03),
      left: rgba(20, 140, 195, 0.055),
      right: rgba(20, 140, 195, 0.055),
      top: rgba(255, 255, 255, 0.14),
      stroke: rgba(8, 74, 187, 0.44),
    },
    { x: rx * 1.2, y: -ry * 1.4, z: 0.2 }
  );
  batch.flush(ctx);

  const scanX = wrap(elapsed * width * 0.11, width + 140) - 70;
  ctx.strokeStyle = rgba(20, 130, 186, 0.34);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(scanX, 0);
  ctx.lineTo(scanX, height);
  ctx.stroke();

  drawContrastVeil(ctx, width, height, 233, 243, 255, 0.42, 0.32, 0.26);
}

export function renderDaylight(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#fffdf1"],
    [0.52, "#f9f9ed"],
    [1, "#e5eedd"],
  ]);

  drawRadialGlow(ctx, width * 0.26, height * 0.18, width * 0.52, rgba(255, 244, 190, 0.65), rgba(249, 249, 237, 0));

  ctx.save();
  for (let shaft = 0; shaft < 4; shaft++) {
    const sx = width * (0.08 + shaft * 0.23) + Math.sin(elapsed * 0.2 + shaft) * 14;
    const grad = ctx.createLinearGradient(sx, 0, sx + width * 0.22, height);
    grad.addColorStop(0, rgba(255, 248, 206, 0.38));
    grad.addColorStop(1, rgba(249, 249, 237, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + width * 0.11, 0);
    ctx.lineTo(sx + width * 0.32, height);
    ctx.lineTo(sx + width * 0.15, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  for (let branch = 0; branch < 5; branch++) {
    const sway = Math.sin(elapsed * (0.65 + branch * 0.12) + branch * 1.4) * 16;
    const startX = branch < 3 ? width * (0.66 + branch * 0.13) : width * (0.04 + (branch - 3) * 0.12);
    const startY = -12;
    const endX = startX + (branch < 3 ? -width * 0.18 : width * 0.14) + sway;
    const endY = height * (0.42 + (branch % 3) * 0.18);

    ctx.strokeStyle = rgba(68, 108, 78, 0.18);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo((startX + endX) * 0.5 + sway * 0.5, endY * 0.5, endX, endY);
    ctx.stroke();

    for (let leaf = 1; leaf <= 7; leaf++) {
      const frac = leaf / 7;
      const lx = lerp(startX, endX, frac) + Math.sin(elapsed * 0.9 + leaf + branch) * 4;
      const ly = lerp(startY, endY, frac);
      const side = leaf % 2 === 0 ? 1 : -1;
      const angle = side * 0.65 + Math.sin(elapsed * 1.1 + leaf * 0.8 + branch) * 0.18;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle);
      ctx.fillStyle = rgba(86, 132, 92, 0.15 + (leaf % 3) * 0.03);
      ctx.beginPath();
      ctx.ellipse(side * 16, 0, 22, 8.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  for (let mote = 0; mote < 28; mote++) {
    const px = wrap(hash1(mote * 3.1) * width + elapsed * (8 + hash1(mote * 4.7) * 10), width);
    const py = wrap(hash1(mote * 6.7) * height + Math.sin(elapsed * 0.7 + mote) * 18, height);
    const rad = 1.4 + hash1(mote * 9.2) * 2.4;
    drawRadialGlow(ctx, px, py, rad * 3, rgba(255, 250, 214, 0.75), rgba(249, 249, 237, 0));
  }

  drawContrastVeil(ctx, width, height, 249, 249, 237, 0.36, 0.28, 0.24);
}

export function renderMillennium(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#e9edf5"],
    [0.5, "#dde3ef"],
    [1, "#cfd9ea"],
  ]);

  const cam = makeCamera(width, height, {
    x: Math.sin(elapsed * 0.22) * 0.8,
    y: 2.3,
    z: 0,
    fov: Math.min(width, height) * 0.94,
    pitch: -0.1,
    cx: width * 0.5,
    cy: height * 0.58,
  });

  const scroll = wrap(elapsed * 3.8, 2.4);
  for (let row = 1; row < 16; row++) {
    const depth = row * 2.4 - scroll + 2.4;
    if (depth < 1.5) continue;
    const pL = projectPoint({ x: -16, y: -1.8, z: depth }, cam);
    const pR = projectPoint({ x: 16, y: -1.8, z: depth }, cam);
    if (pL && pR) {
      ctx.strokeStyle = rgba(20, 62, 144, 0.13 * (1 - depth / 42));
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
    }
  }
  for (let gx = -12; gx <= 12; gx += 2) {
    const pNear = projectPoint({ x: gx, y: -1.8, z: 2.4 }, cam);
    const pFar = projectPoint({ x: gx, y: -1.8, z: 38 }, cam);
    if (pNear && pFar) {
      ctx.strokeStyle = rgba(20, 62, 144, 0.11);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pNear.x, pNear.y);
      ctx.lineTo(pFar.x, pFar.y);
      ctx.stroke();
    }
  }

  const orbCam = makeCamera(width, height, {
    x: 0,
    y: 0,
    z: -10,
    fov: Math.min(width, height) * 0.86,
    cx: width * 0.58,
    cy: height * 0.44,
  });

  const orbs = [
    { rad: 1.55, ox: 0, oy: 0, oz: 0, orbit: 0 },
    { rad: 0.72, ox: 3.1, oy: 0.4, oz: 0, orbit: 0.52 },
    { rad: 0.58, ox: -2.8, oy: -0.7, oz: 0.8, orbit: -0.68 },
  ];

  for (let idx = 0; idx < orbs.length; idx++) {
    const orb = orbs[idx];
    if (!orb) continue;
    const angle = elapsed * orb.orbit + idx * 2.1;
    const pos: Vec3 =
      orb.orbit === 0
        ? { x: orb.ox, y: Math.sin(elapsed * 0.7) * 0.25, z: orb.oz }
        : { x: Math.cos(angle) * orb.ox, y: orb.oy + Math.sin(angle * 1.4) * 0.5, z: Math.sin(angle) * 2.2 + orb.oz };
    const pt = projectPoint(pos, orbCam);
    if (!pt) continue;
    const rad = orb.rad * pt.scale;
    const grad = ctx.createRadialGradient(pt.x - rad * 0.34, pt.y - rad * 0.34, rad * 0.08, pt.x, pt.y, rad);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    grad.addColorStop(0.36, "rgba(176, 232, 246, 0.58)");
    grad.addColorStop(0.7, "rgba(196, 184, 242, 0.42)");
    grad.addColorStop(1, "rgba(104, 134, 198, 0.26)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, rad, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(255, 255, 255, 0.78);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const ringPts: ProjectedPoint[] = [];
  for (let idx = 0; idx <= 40; idx++) {
    const angle = (idx / 40) * TAU;
    const vert = rotatePoint({ x: Math.cos(angle) * 3.1, y: 0, z: Math.sin(angle) * 3.1 }, 0.62, elapsed * 0.34, 0.24);
    const pt = projectPoint(vert, orbCam);
    if (pt) ringPts.push(pt);
  }
  if (ringPts.length > 2) {
    ctx.strokeStyle = rgba(28, 136, 186, 0.34);
    ctx.lineWidth = 2;
    ctx.beginPath();
    const first = ringPts[0];
    if (first) ctx.moveTo(first.x, first.y);
    for (let idx = 1; idx < ringPts.length; idx++) {
      const pt = ringPts[idx];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
  }

  drawContrastVeil(ctx, width, height, 218, 222, 230, 0.4, 0.3, 0.25);
}

export function renderPlacard(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#f2ede0"],
    [0.5, "#f6f4e9"],
    [1, "#eae4d2"],
  ]);

  const cam = makeCamera(width, height, {
    x: 0,
    y: 0,
    z: -11,
    fov: Math.min(width, height) * 0.92,
    cx: width * 0.56,
    cy: height * 0.52,
  });

  const batch = new DepthBatch();
  const blocks = [
    { x: -4.2, y: 1.3, z: 1.4, w: 3.4, h: 4.5, d: 0.42, accent: rgba(217, 115, 85, 0.22) },
    { x: 0.6, y: -0.5, z: -0.4, w: 4.2, h: 3.1, d: 0.48, accent: rgba(24, 23, 19, 0.12) },
    { x: 4.2, y: 1.5, z: 2.0, w: 2.8, h: 3.9, d: 0.42, accent: rgba(212, 168, 76, 0.26) },
    { x: -1.8, y: -2.2, z: 2.4, w: 4.8, h: 2.0, d: 0.35, accent: rgba(94, 86, 68, 0.16) },
    { x: 3.1, y: -2.0, z: 1.0, w: 2.2, h: 2.2, d: 0.38, accent: rgba(186, 86, 62, 0.18) },
  ];

  for (let idx = 0; idx < blocks.length; idx++) {
    const blk = blocks[idx];
    if (!blk) continue;
    const driftY = Math.sin(elapsed * 0.52 + idx * 1.4) * 0.38;
    const rotY = Math.sin(elapsed * 0.31 + idx * 1.9) * 0.28;
    const rotX = Math.cos(elapsed * 0.24 + idx) * 0.15;
    batch.addBox(
      blk.x,
      blk.y + driftY,
      blk.z,
      blk.w,
      blk.h,
      blk.d,
      cam,
      {
        front: blk.accent,
        left: rgba(24, 23, 19, 0.16),
        right: rgba(24, 23, 19, 0.16),
        top: rgba(255, 252, 240, 0.55),
        stroke: rgba(24, 23, 19, 0.32),
      },
      { x: rotX, y: rotY, z: 0.04 * (idx % 2 === 0 ? 1 : -1) }
    );
  }
  batch.flush(ctx);

  ctx.strokeStyle = rgba(24, 23, 19, 0.14);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width * 0.72, height * 0.46, Math.min(width, height) * 0.26, elapsed * 0.22, elapsed * 0.22 + Math.PI * 1.35);
  ctx.stroke();

  ctx.strokeStyle = rgba(24, 23, 19, 0.12);
  ctx.lineWidth = 1;
  const markInset = 28;
  for (const [mx, my] of [
    [markInset, markInset],
    [width - markInset, markInset],
    [markInset, height - markInset],
    [width - markInset, height - markInset],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(mx - 8, my);
    ctx.lineTo(mx + 8, my);
    ctx.moveTo(mx, my - 8);
    ctx.lineTo(mx, my + 8);
    ctx.stroke();
  }

  drawContrastVeil(ctx, width, height, 246, 244, 233, 0.44, 0.36, 0.3);
}

export function renderSakura(ctx: CanvasRenderingContext2D, frame: SceneFrame): void {
  const { width, height, elapsed } = frame;
  drawSkyGradient(ctx, width, height, [
    [0, "#ffe7ef"],
    [0.48, "#fff5f8"],
    [1, "#fce4ee"],
  ]);

  drawRadialGlow(ctx, width * 0.78, height * 0.26, width * 0.42, rgba(246, 174, 204, 0.36), rgba(255, 243, 246, 0));

  const swayBough = Math.sin(elapsed * 0.55) * 10;
  ctx.strokeStyle = rgba(128, 52, 86, 0.26);
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-12, height * 0.12);
  ctx.quadraticCurveTo(width * 0.18, height * 0.22 + swayBough * 0.4, width * 0.36 + swayBough, height * 0.18 + swayBough);
  ctx.stroke();
  for (let bl = 0; bl < 9; bl++) {
    const frac = (bl + 1) / 10;
    const bx = lerp(12, width * 0.35 + swayBough, frac) + Math.sin(bl * 2.4) * 16;
    const by = lerp(height * 0.14, height * 0.19 + swayBough, frac) + Math.cos(bl * 3.1) * 12;
    drawRadialGlow(ctx, bx, by, 18 + (bl % 3) * 6, rgba(244, 152, 186, 0.42), rgba(255, 243, 246, 0));
  }

  const tx = width * 0.74;
  const ty = height * 0.86;
  const tw = Math.min(width * 0.26, 240);
  const th = Math.min(height * 0.42, 220);

  ctx.fillStyle = rgba(168, 72, 114, 0.22);
  ctx.fillRect(tx - tw * 0.36, ty - th, tw * 0.08, th);
  ctx.fillRect(tx + tw * 0.28, ty - th, tw * 0.08, th);
  ctx.fillRect(tx - tw * 0.48, ty - th * 0.82, tw * 0.96, th * 0.08);
  ctx.beginPath();
  ctx.moveTo(tx - tw * 0.56, ty - th * 1.02);
  ctx.quadraticCurveTo(tx, ty - th * 0.92, tx + tw * 0.56, ty - th * 1.02);
  ctx.lineTo(tx + tw * 0.5, ty - th * 0.9);
  ctx.quadraticCurveTo(tx, ty - th * 0.84, tx - tw * 0.5, ty - th * 0.9);
  ctx.closePath();
  ctx.fill();

  const cam = makeCamera(width, height, {
    x: 0,
    y: 0,
    z: -10,
    fov: Math.min(width, height) * 0.9,
    cx: width * 0.5,
    cy: height * 0.5,
  });

  for (let idx = 0; idx < 42; idx++) {
    const seed = idx * 6.31;
    const depth = 1.5 + hash1(seed) * 14;
    const px = wrap(hash1(seed + 1.1) * 26 - 13 + elapsed * (0.9 + hash1(seed + 2.2) * 1.2) + Math.sin(elapsed * 0.8 + seed) * 0.9, 26) - 13;
    const py = 9 - wrap(hash1(seed + 3.4) * 18 + elapsed * (0.65 + hash1(seed + 4.5) * 0.85), 18);
    const rx = elapsed * (1.2 + hash1(seed + 5.6)) + seed;
    const ry = elapsed * (0.9 + hash1(seed + 6.7)) + seed * 1.3;
    const rz = elapsed * (0.7 + hash1(seed + 7.8));

    const petalLocal: Vec3[] = [
      { x: 0, y: 0.24, z: 0 },
      { x: 0.16, y: 0.04, z: 0.04 },
      { x: 0, y: -0.22, z: 0 },
      { x: -0.16, y: 0.04, z: -0.04 },
    ];
    const projected: ProjectedPoint[] = [];
    for (const vert of petalLocal) {
      const rv = rotatePoint(vert, rx, ry, rz);
      const pt = projectPoint({ x: px + rv.x, y: py + rv.y, z: depth + rv.z }, cam);
      if (pt) projected.push(pt);
    }
    if (projected.length === 4) {
      const shade = 0.5 + 0.5 * Math.sin(rx);
      drawPolygon(ctx, projected, rgba(lerp(236, 252, shade), lerp(130, 184, shade), lerp(168, 206, shade), 0.58 * (1 - depth / 18)));
    }
  }

  drawContrastVeil(ctx, width, height, 255, 243, 246, 0.36, 0.3, 0.26);
}
