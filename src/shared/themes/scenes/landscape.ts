import { HEIGHT } from "./art";
import { disc, random, rect, shape, type Brush } from "./paint";

export function ridge(ctx: Brush, sceneWidth: number, posY: number, height: number, dark: string, sun: string, seed: number, snow?: string) {
  const rng = random(seed);
  rect(ctx, dark, 0, posY - 1, sceneWidth, HEIGHT - posY + 1);
  const step = 5;
  let left = -130;
  while (left < sceneWidth) {
    const span = 140 + rng() * 292 + height * 0.48;
    const peak = left + span * (0.27 + rng() * 0.39);
    const top = posY - height * (0.43 + rng() * 0.65);
    const edge = left + span;
    const foot = peak + span * (rng() - 0.55) * 0.4;
    ctx.beginPath();
    ctx.moveTo(left, posY);
    const profile = (pointX: number) => {
      const fraction = (pointX - peak) / (pointX < peak ? left - peak : edge - peak);
      const tooth = 0.052 * Math.sin(pointX * 0.14) + 0.12 * rng();
      return top + (posY - top) * (fraction + (1 - fraction) * tooth);
    };
    for (let pointX = left; pointX < edge; pointX += step) ctx.lineTo(pointX, profile(pointX));
    ctx.lineTo(edge, posY + 1);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const face = `M${peak} ${top - 8} L${foot - 17} ${top + (posY - top) * 0.48} l19 -5 L${foot - 14} ${posY + 5} H${left - 5} V${top - 8}Z`;
    shape(ctx, sun, face);
    for (let pointX = left; pointX < edge; pointX += 9) {
      const base = profile(pointX);
      const fall = (posY - base) * (0.15 + rng() * 0.84);
      if (fall < 0) continue;
      const slope = (pointX - peak) * 0.47;
      ctx.beginPath();
      ctx.moveTo(pointX, base - 8);
      ctx.lineTo(pointX + slope, base - 8 + fall);
      ctx.lineTo(pointX + 18, base - 8);
      ctx.fillStyle = rng() > 0.5 ? sun : dark;
      ctx.fill();
      if (snow && base < top + (posY - top) * 0.45) {
        ctx.beginPath();
        ctx.moveTo(pointX, base - 10);
        ctx.lineTo(pointX + slope * 0.8, base + fall * 0.6);
        ctx.lineTo(pointX + 9, base - 10);
        ctx.fillStyle = snow;
        ctx.fill();
      }
    }
    ctx.restore();
    left += span * 0.58;
  }
}

function pine() {
  const branches = new Path2D();
  const frost = new Path2D();
  branches.rect(1.3, -100, -2.6, 100);
  for (let tier = 0; tier < 6; tier++) {
    const half = 4.2 + 2.7 * tier;
    const top = -100 + 12.2 * tier;
    const end = top + 24 + tier * 1.5;
    branches.moveTo(0, top);
    branches.quadraticCurveTo(-half * 0.45, end - 7, -half, end);
    branches.lineTo(0, end - 4);
    branches.lineTo(half, end);
    branches.quadraticCurveTo(half * 0.45, end - 7, 0, top);
    frost.moveTo(0, top);
    frost.quadraticCurveTo(-half * 0.44, end - 8, -half, end);
    frost.quadraticCurveTo(0, end - 9, 0, top);
  }
  return { branches, frost };
}

let tree: ReturnType<typeof pine> | undefined;

export function fir(ctx: Brush, posX: number, posY: number, height: number, ink: string, snow?: string) {
  tree ??= pine();
  ctx.save();
  ctx.translate(posX, posY);
  ctx.scale(height / 100, height / 100);
  ctx.fillStyle = ink;
  ctx.fill(tree.branches);
  if (snow) {
    ctx.fillStyle = snow;
    ctx.fill(tree.frost);
  }
  ctx.restore();
}

export function flock(ctx: Brush, ink: string, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  for (const [posX, posY, scale] of [
    [3, 16, 0.48],
    [33, 27, 0.74],
    [65, 48, 1],
    [104, 24, 0.64],
    [125, 15, 0.5],
    [155, 1, 0.37],
  ] as const) {
    ctx.save();
    ctx.translate(posX, posY);
    ctx.scale(scale, scale);
    shape(ctx, ink, "M0 8Q10 5 21 13Q30 2 42 1Q29 5 22 18Q12 10 0 8");
    ctx.restore();
  }
  ctx.restore();
}

export function ripples(ctx: Brush, sceneWidth: number, posY: number, posX: number, ink: string, reflection: string) {
  const rng = random(187);
  const height = HEIGHT - posY;
  for (let index = 0; index < 1200; index++) {
    const fraction = rng() ** 1.35;
    const pointY = posY + fraction * height;
    const pointX = index % 3 ? rng() * sceneWidth : posX + (rng() + rng() - 1) * (65 + fraction * 240);
    const size = (rng() * 22 + 4) * (0.2 + fraction);
    const thickness = 0.35 + 1.2 * rng();
    rect(ctx, index % 3 ? ink : reflection, pointX, pointY - thickness * 0.5, size, thickness);
    if (index % 19 === 0) disc(ctx, reflection, pointX, pointY, 1.15);
  }
}
