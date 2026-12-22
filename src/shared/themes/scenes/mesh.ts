export type Point = readonly [number, number, number];
export const TURN = Math.PI * 2;
export const STRIDE = 13;
const UP: Point = [0, 1, 0];

export function random(seed: number) {
  const sample = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return sample - Math.floor(sample);
}

export function offset(origin: Point, direction: Point, scale = 1): Point {
  return [origin[0] + direction[0] * scale, origin[1] + direction[1] * scale, origin[2] + direction[2] * scale];
}

function unit(point: Point): Point {
  const length = Math.hypot(...point);
  return length ? [point[0] / length, point[1] / length, point[2] / length] : UP;
}

function cross(left: Point, right: Point): Point {
  return unit([left[1] * right[2] - left[2] * right[1], left[2] * right[0] - left[0] * right[2], left[0] * right[1] - left[1] * right[0]]);
}

export class Mesh {
  private data = new Float32Array(STRIDE * 2048);
  private end = 0;
  private tag = 0;
  private detail: Point = [0, 0, 0];

  get vertices(): Float32Array {
    return this.data.subarray(0, this.end);
  }

  part(tag: number, first = 0, second = 0, third = 0) {
    this.tag = tag;
    this.detail = [first, second, third];
  }

  private vertex(point: Point, normal: Point, color: number) {
    if (this.end === this.data.length) {
      const larger = new Float32Array(this.end * 2);
      larger.set(this.data);
      this.data = larger;
    }
    const data = this.data;
    let index = this.end;
    data[index++] = point[0];
    data[index++] = point[1];
    data[index++] = point[2];
    data[index++] = normal[0];
    data[index++] = normal[1];
    data[index++] = normal[2];
    data[index++] = (color >> 16) / 255;
    data[index++] = ((color >> 8) & 255) / 255;
    data[index++] = (color & 255) / 255;
    data[index++] = this.tag;
    data[index++] = this.detail[0];
    data[index++] = this.detail[1];
    data[index++] = this.detail[2];
    this.end = index;
  }

  triangle(first: Point, second: Point, third: Point, color: number) {
    const normal = cross(offset(second, first, -1), offset(third, first, -1));
    this.vertex(first, normal, color);
    this.vertex(second, normal, color);
    this.vertex(third, normal, color);
  }

  quad(first: Point, second: Point, third: Point, last: Point, color: number) {
    this.triangle(first, second, third, color);
    this.triangle(first, third, last, color);
  }

  box(center: Point, size: Point, color: number) {
    const [cx, cy, cz] = center;
    const [sx, sy, sz] = size;
    const left = cx - sx / 2;
    const right = cx + sx / 2;
    const bottom = cy - sy / 2;
    const top = cy + sy / 2;
    const front = cz - sz / 2;
    const back = cz + sz / 2;
    const lowerLeft: Point = [left, bottom, front];
    const lowerRight: Point = [right, bottom, front];
    const upperRight: Point = [right, top, front];
    const upperLeft: Point = [left, top, front];
    const farLeft: Point = [left, bottom, back];
    const farRight: Point = [right, bottom, back];
    const highLeft: Point = [left, top, back];
    const highRight: Point = [right, top, back];
    this.quad(lowerLeft, upperLeft, upperRight, lowerRight, color);
    this.quad(farLeft, farRight, highRight, highLeft, color);
    this.quad(lowerLeft, farLeft, highLeft, upperLeft, color);
    this.quad(lowerRight, upperRight, highRight, farRight, color);
    this.quad(upperLeft, highLeft, highRight, upperRight, color);
    this.quad(lowerLeft, lowerRight, farRight, farLeft, color);
  }

  beam(start: Point, end: Point, radius: number, color: number, tip = radius, steps = 8) {
    const axis = unit(offset(end, start, -1));
    const side = cross(axis, Math.abs(axis[1]) < 0.95 ? UP : [0, 0, 1]);
    const other = cross(axis, side);
    const rim = (index: number) => {
      const angle = (index / steps) * TURN;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return [side[0] * cos + other[0] * sin, side[1] * cos + other[1] * sin, side[2] * cos + other[2] * sin] satisfies Point;
    };
    let lower = offset(start, side, radius);
    let upper = offset(end, side, tip);
    for (let index = 1; index <= steps; index++) {
      const direction = rim(index);
      const nextLower = offset(start, direction, radius);
      const nextUpper = offset(end, direction, tip);
      this.triangle(lower, nextLower, upper, color);
      this.triangle(start, nextLower, lower, color);
      if (tip > 0) {
        this.triangle(nextLower, nextUpper, upper, color);
        this.triangle(end, upper, nextUpper, color);
      }
      lower = nextLower;
      upper = nextUpper;
    }
  }

  surface(
    across: number,
    along: number,
    pointAt: (across: number, along: number) => Point,
    color: number,
    normalAt?: (across: number, along: number) => Point
  ) {
    const row = (index: number) =>
      Array.from({ length: across + 1 }, (_entry, column) => {
        const uu = column / across;
        const vv = index / along;
        return { point: pointAt(uu, vv), normal: normalAt?.(uu, vv) };
      });
    let previous = row(0);
    for (let index = 1; index <= along; index++) {
      const next = row(index);
      for (let column = 0; column < across; column++) {
        const first = previous[column];
        const second = previous[column + 1];
        const third = next[column + 1];
        const last = next[column];
        if (!first || !second || !third || !last) throw new RangeError("Missing surface corner");
        if (first.normal && second.normal && third.normal && last.normal) {
          this.vertex(first.point, first.normal, color);
          this.vertex(second.point, second.normal, color);
          this.vertex(third.point, third.normal, color);
          this.vertex(first.point, first.normal, color);
          this.vertex(third.point, third.normal, color);
          this.vertex(last.point, last.normal, color);
        } else this.quad(first.point, second.point, third.point, last.point, color);
      }
      previous = next;
    }
  }

  sphere(center: Point, radii: Point, color: number, steps = 16) {
    const axis = (uu: number, vv: number): Point => {
      const lat = Math.PI * (vv - 0.5);
      return [Math.cos(uu * TURN) * Math.cos(lat), Math.sin(lat), Math.sin(uu * TURN) * Math.cos(lat)];
    };
    this.surface(
      steps,
      Math.max(3, Math.ceil(steps / 2)),
      (uu, vv) => {
        const [xx, yy, zz] = axis(uu, vv);
        return offset(center, [xx * radii[0], yy * radii[1], zz * radii[2]]);
      },
      color,
      (uu, vv) => {
        const [xx, yy, zz] = axis(uu, vv);
        return unit([xx / radii[0], yy / radii[1], zz / radii[2]]);
      }
    );
  }

  ring(center: Point, radius: number, thickness: number, color: number, steps = 48, sides = 8) {
    const normal = (uu: number, vv: number): Point => [
      Math.cos(uu * TURN) * Math.cos(vv * TURN),
      Math.sin(uu * TURN) * Math.cos(vv * TURN),
      Math.sin(vv * TURN),
    ];
    this.surface(
      steps,
      sides,
      (uu, vv) => {
        const base = offset(center, [Math.cos(uu * TURN), Math.sin(uu * TURN), 0], radius);
        return offset(base, normal(uu, vv), thickness);
      },
      color,
      normal
    );
  }

  sprite(center: Point, size: number, color: number, strength = 1, stretch = 1) {
    this.vertex(center, [size, strength, stretch], color);
  }
}
