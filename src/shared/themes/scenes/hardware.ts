import { disc, line, ramp, rect, type Brush } from "./paint";

export function round(ctx: Brush, posX: number, posY: number, sceneWidth: number, height: number, radius: number, ink: string | CanvasGradient) {
  ctx.beginPath();
  ctx.roundRect(posX, posY, sceneWidth, height, radius);
  ctx.fillStyle = ink;
  ctx.fill();
}

export function ring(ctx: Brush, posX: number, posY: number, radius: number, ink: string | CanvasGradient, weight = 1) {
  ctx.beginPath();
  ctx.arc(posX, posY, radius, 0, Math.PI * 2);
  ctx.lineWidth = weight;
  ctx.strokeStyle = ink;
  ctx.stroke();
}

export function radial(ctx: Brush, posX: number, posY: number, step: number, draw: (index: number) => void) {
  ctx.save();
  ctx.translate(posX, posY);
  for (let index = 0; index < step; index++) {
    draw(index);
    ctx.rotate((Math.PI * 2) / step);
  }
  ctx.restore();
}

export function metal(ctx: Brush, posX: number, posY: number, colors: string[]) {
  const gradient = ctx.createConicGradient(-0.94, posX, posY);
  colors.forEach((ink, index) => gradient.addColorStop(index / (colors.length - 1), ink));
  return gradient;
}

export function spindle(ctx: Brush, posX: number, posY: number, radius: number) {
  disc(ctx, "#090a0d", posX, posY + 2, radius + 2);
  disc(ctx, metal(ctx, posX, posY, ["#818387", "#fafcfb", "#8a9098", "#43484d", "#eef1ef", "#818387"]), posX, posY, radius);
  ring(ctx, posX, posY, 0.86 * radius, "#fff8", 1);
  ring(ctx, posX, posY, radius * 0.69, "#1116", 1);
}

export function screw(ctx: Brush, posX: number, posY: number) {
  disc(ctx, "#151112", posX, posY, 7);
  disc(ctx, ramp(ctx, posX - 4, posY - 4, posX + 4, posY + 5, "#f8eed8", "#9c8779", "#483432"), posX, posY, 5.7);
  line(ctx, "#252020", 1.9, posX - 2, posY - 3, posX + 2, posY + 3);
  line(ctx, "#252020", 1.9, posX - 3, posY + 2, posX + 3, posY - 2);
}

export function scaleMarks(ctx: Brush, posX: number, posY: number, count: number, spacing: number, ink: string) {
  for (let index = 0; index <= count; index++) rect(ctx, ink, posX + index * spacing, posY, 1.4, index % 5 === 0 ? 12 : 5);
}
