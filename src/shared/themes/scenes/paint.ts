export type Brush = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;

export function random(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function ramp(ctx: Brush, posX: number, posY: number, endX: number, endY: number, ...colors: string[]) {
  const gradient = ctx.createLinearGradient(posX, posY, endX, endY);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

export function vertical(ctx: Brush, posY: number, end: number, ...colors: string[]) {
  return ramp(ctx, 0, posY, 0, end, ...colors);
}

export function rect(ctx: Brush, ink: Ink, posX: number, posY: number, width: number, height: number) {
  ctx.fillStyle = ink;
  ctx.fillRect(posX, posY, width, height);
}

export function disc(ctx: Brush, ink: Ink, posX: number, posY: number, radius: number, height = radius) {
  ctx.beginPath();
  ctx.ellipse(posX, posY, radius, height, 0, 0, Math.PI * 2);
  ctx.fillStyle = ink;
  ctx.fill();
}

export function glow(ctx: Brush, posX: number, posY: number, width: number, height: number, color: string) {
  ctx.save();
  ctx.translate(posX, posY);
  ctx.scale(width, height);
  const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  haze.addColorStop(0, color);
  haze.addColorStop(1, color.length === 4 ? color + "0" : color.slice(0, 7) + "00");
  rect(ctx, haze, -1, -1, 2, 2);
  ctx.restore();
}

export function shape(ctx: Brush, ink: Ink, path: string) {
  ctx.fillStyle = ink;
  ctx.fill(new Path2D(path));
}

export function stroke(ctx: Brush, ink: Ink, width: number, path: string) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
}

export function line(ctx: Brush, ink: Ink, width: number, posX: number, posY: number, endX: number, endY: number) {
  ctx.beginPath();
  ctx.moveTo(posX, posY);
  ctx.lineTo(endX, endY);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function stars(ctx: Brush, sceneWidth: number, height: number, count: number, ink = "#ecf8ff") {
  const rng = random(887);
  ctx.save();
  ctx.fillStyle = ink;
  for (let index = 0; index < count; index++) {
    const posX = rng() * sceneWidth;
    const posY = rng() * height;
    ctx.globalAlpha = 0.15 + rng() * 0.66;
    const radius = 0.45 + rng() ** 5;
    ctx.fillRect(posX, posY, radius, radius);
    if (index % 47 === 0) {
      ctx.globalAlpha *= 0.6;
      ctx.fillRect(posX - 2, posY, 5, 0.8);
      ctx.fillRect(posX, posY - 2, 0.8, 5);
    }
  }
  ctx.restore();
}
