import type { Camera3D, ProjectedPoint, Vec3 } from "./types";

export const TAU = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const ratio = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return ratio * ratio * (3 - 2 * ratio);
}

export function wrap(value: number, span: number): number {
  const result = value % span;
  return result < 0 ? result + span : result;
}

export function hash1(seed: number): number {
  const sine = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return sine - Math.floor(sine);
}

export function hash2(px: number, py: number): number {
  const sine = Math.sin(px * 127.1 + py * 311.7) * 43758.5453123;
  return sine - Math.floor(sine);
}

export function noise1d(coord: number): number {
  const base = Math.floor(coord);
  const frac = coord - base;
  const smooth = frac * frac * (3 - 2 * frac);
  return lerp(hash1(base), hash1(base + 1), smooth);
}

export function fbm1d(coord: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let oct = 0; oct < octaves; oct++) {
    sum += amp * noise1d(coord * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

export function rgba(red: number, green: number, blue: number, alpha: number): string {
  return `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function hsla(hue: number, sat: number, light: number, alpha: number): string {
  return `hsla(${((hue % 360) + 360) % 360}, ${clamp(sat, 0, 100)}%, ${clamp(light, 0, 100)}%, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function makeCamera(width: number, height: number, overrides: Partial<Camera3D> = {}): Camera3D {
  return {
    x: overrides.x ?? 0,
    y: overrides.y ?? 2.2,
    z: overrides.z ?? 0,
    fov: overrides.fov ?? Math.min(width, height) * 0.92,
    pitch: overrides.pitch ?? 0,
    yaw: overrides.yaw ?? 0,
    roll: overrides.roll ?? 0,
    cx: overrides.cx ?? width * 0.5,
    cy: overrides.cy ?? height * 0.56,
    near: overrides.near ?? 0.35,
  };
}

export function rotatePoint(point: Vec3, rx: number, ry: number, rz: number): Vec3 {
  let px = point.x;
  let py = point.y;
  let pz = point.z;
  if (ry !== 0) {
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const nx = px * cy + pz * sy;
    pz = -px * sy + pz * cy;
    px = nx;
  }
  if (rx !== 0) {
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const ny = py * cx - pz * sx;
    pz = py * sx + pz * cx;
    py = ny;
  }
  if (rz !== 0) {
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    const nx = px * cz - py * sz;
    py = px * sz + py * cz;
    px = nx;
  }
  return { x: px, y: py, z: pz };
}

export function projectPoint(point: Vec3, cam: Camera3D): ProjectedPoint | null {
  let dx = point.x - cam.x;
  let dy = point.y - cam.y;
  let dz = point.z - cam.z;

  if (cam.yaw !== 0) {
    const cy = Math.cos(cam.yaw);
    const sy = Math.sin(cam.yaw);
    const nx = dx * cy - dz * sy;
    dz = dx * sy + dz * cy;
    dx = nx;
  }
  if (cam.pitch !== 0) {
    const cp = Math.cos(cam.pitch);
    const sp = Math.sin(cam.pitch);
    const ny = dy * cp - dz * sp;
    dz = dy * sp + dz * cp;
    dy = ny;
  }
  if (dz <= cam.near) return null;

  if (cam.roll !== 0) {
    const cr = Math.cos(cam.roll);
    const sr = Math.sin(cam.roll);
    const nx = dx * cr - dy * sr;
    dy = dx * sr + dy * cr;
    dx = nx;
  }

  const scale = cam.fov / dz;
  return {
    x: cam.cx + dx * scale,
    y: cam.cy - dy * scale,
    z: dz,
    scale,
  };
}

export function drawPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly ProjectedPoint[],
  fill?: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1
): void {
  const first = points[0];
  if (!first || points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let idx = 1; idx < points.length; idx++) {
    const pt = points[idx];
    if (pt) ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export type DepthFace = {
  depth: number;
  points: ProjectedPoint[];
  fill?: string | undefined;
  stroke?: string | undefined;
  lineWidth?: number | undefined;
};

export class DepthBatch {
  private faces: DepthFace[] = [];

  public add3D(vertices: readonly Vec3[], cam: Camera3D, fill?: string, stroke?: string, lineWidth = 1, bias = 0): void {
    const projected: ProjectedPoint[] = [];
    let zSum = 0;
    for (const vert of vertices) {
      const pt = projectPoint(vert, cam);
      if (!pt) return;
      projected.push(pt);
      zSum += pt.z;
    }
    this.faces.push({
      depth: zSum / projected.length + bias,
      points: projected,
      fill,
      stroke,
      lineWidth,
    });
  }

  public addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    cam: Camera3D,
    colors: {
      front: string;
      back?: string;
      left: string;
      right: string;
      top?: string;
      bottom?: string;
      stroke?: string;
    },
    rot?: Vec3
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const raw: Vec3[] = [
      { x: -hx, y: -hy, z: -hz },
      { x: hx, y: -hy, z: -hz },
      { x: hx, y: hy, z: -hz },
      { x: -hx, y: hy, z: -hz },
      { x: -hx, y: -hy, z: hz },
      { x: hx, y: -hy, z: hz },
      { x: hx, y: hy, z: hz },
      { x: -hx, y: hy, z: hz },
    ];
    const verts = raw.map((vert) => {
      const rotated = rot ? rotatePoint(vert, rot.x, rot.y, rot.z) : vert;
      return { x: rotated.x + cx, y: rotated.y + cy, z: rotated.z + cz };
    });
    const pick = (i0: number, i1: number, i2: number, i3: number): Vec3[] => {
      const v0 = verts[i0];
      const v1 = verts[i1];
      const v2 = verts[i2];
      const v3 = verts[i3];
      return v0 && v1 && v2 && v3 ? [v0, v1, v2, v3] : [];
    };

    this.add3D(pick(0, 1, 2, 3), cam, colors.front, colors.stroke);
    if (colors.back) this.add3D(pick(5, 4, 7, 6), cam, colors.back, colors.stroke);
    this.add3D(pick(4, 0, 3, 7), cam, colors.left, colors.stroke);
    this.add3D(pick(1, 5, 6, 2), cam, colors.right, colors.stroke);
    if (colors.top) this.add3D(pick(3, 2, 6, 7), cam, colors.top, colors.stroke);
    if (colors.bottom) this.add3D(pick(4, 5, 1, 0), cam, colors.bottom, colors.stroke);
  }

  public flush(ctx: CanvasRenderingContext2D): void {
    this.faces.sort((left, right) => right.depth - left.depth);
    for (const face of this.faces) {
      drawPolygon(ctx, face.points, face.fill, face.stroke, face.lineWidth ?? 1);
    }
    this.faces.length = 0;
  }
}

export function drawRadialGlow(ctx: CanvasRenderingContext2D, px: number, py: number, radius: number, innerColor: string, outerColor: string): void {
  if (radius <= 0.5) return;
  const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, TAU);
  ctx.fill();
}

export function drawSkyGradient(ctx: CanvasRenderingContext2D, width: number, height: number, stops: readonly [number, string][]): void {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

export function drawStarfield(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  count: number,
  elapsed: number,
  color: readonly [number, number, number],
  maxYRatio = 0.62,
  seedOffset = 0,
  driftX = 0
): void {
  for (let idx = 0; idx < count; idx++) {
    const seed = idx + seedOffset;
    const sx = wrap(hash1(seed * 1.13) * width + driftX * (0.2 + hash1(seed * 2.7) * 0.8), width);
    const sy = hash1(seed * 3.71) * height * maxYRatio;
    const size = 0.55 + hash1(seed * 5.19) * 1.45;
    const twinkle = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(elapsed * (0.9 + hash1(seed * 7.3) * 2.1) + seed * 2.4));
    ctx.fillStyle = rgba(color[0], color[1], color[2], twinkle * 0.65);
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, TAU);
    ctx.fill();
  }
}

export function drawContrastVeil(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  red: number,
  green: number,
  blue: number,
  topAlpha: number,
  midAlpha: number,
  bottomAlpha: number
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, rgba(red, green, blue, topAlpha));
  grad.addColorStop(0.5, rgba(red, green, blue, midAlpha));
  grad.addColorStop(1, rgba(red, green, blue, bottomAlpha));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}
