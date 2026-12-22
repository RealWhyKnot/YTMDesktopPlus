import { type Mesh, type Point, TURN } from "./mesh";

const PAINT = 0x563da6;
const TRIM = 0x171329;
const GLASS = 0x101631;
const STEEL = 0xa9afcb;

type Section = readonly [depth: number, width: number, shoulder: number, crown: number, roof: number];

const body: Section[] = [
  [-2.09, 0.938, 0.72, 0.74, 0.88],
  [-1.94, 1.015, 0.761, 0.79, 0.86],
  [-1.33, 1.05, 0.808, 0.84, 0.82],
  [-0.94, 1.028, 0.765, 0.81, 0.806],
  [-0.31, 0.985, 0.752, 0.77, 0.795],
  [0.72, 0.968, 0.717, 0.755, 0.826],
  [1.32, 1.005, 0.741, 0.79, 0.82],
  [1.88, 0.992, 0.624, 0.68, 0.74],
  [2.2, 0.874, 0.48, 0.52, 0.72],
];

const cabin: Section[] = [
  [-1.706, 0.883, 0.801, 0.834, 0.74],
  [-0.648, 0.897, 0.791, 1.182, 0.656],
  [-0.472, 0.89, 0.786, 1.209, 0.637],
  [0.148, 0.879, 0.766, 1.183, 0.65],
  [1.176, 0.887, 0.759, 0.8, 0.804],
];

function sculpt(mesh: Mesh, sections: Section[], isWindow: boolean) {
  function profile([zz, width, waist, height, top]: Section, side: number): Point[] {
    if (isWindow)
      return [
        [side * width, waist, zz],
        [side * (top + 0.07), height - 0.053, zz],
        [side * top, height - 0.012, zz],
        [side * (top - 0.081), height, zz],
        [0, height + 0.012, zz],
      ];
    return [
      [0, 0.165, zz],
      [side * (width - 0.105), 0.167, zz],
      [side * (width - 0.033), 0.3, zz],
      [side * width, waist - 0.1, zz],
      [side * (width - 0.037), waist - 0.018, zz],
      [side * (width - 0.112), height, zz],
      [side * top, 0.732 + (height - 0.73) * 0.8, zz],
      [0, height - 0.014, zz],
    ];
  }
  for (const side of [-1, 1]) {
    let previous: Point[] | undefined;
    for (const section of sections) {
      const next = profile(section, side);
      if (previous) {
        for (let index = 1; index < next.length; index++) {
          const first = previous[index - 1],
            second = previous[index],
            third = next[index],
            fourth = next[index - 1];
          if (!first || !second || !third || !fourth) continue;
          const isGlass = isWindow && (index === 1 || (index >= 4 && (section[0] < -0.6 || section[0] > 1)));
          mesh.part(isGlass ? 2 : 1);
          mesh.quad(first, second, third, fourth, isGlass ? GLASS : !isWindow && index <= 2 ? TRIM : PAINT);
        }
      }
      previous = next;
      if (!isWindow && (section === sections[0] || section === sections.at(-1))) {
        mesh.part(1);
        for (let edge = 1; edge < next.length; edge++) {
          const left = next[edge - 1],
            right = next[edge];
          if (left && right) mesh.triangle([0, 0.46, section[0]], left, right, PAINT);
        }
      }
    }
  }
}

function wheels(mesh: Mesh, side: number) {
  for (const depth of [-1.347, 1.325]) {
    const hub = (width: number): Point => [width * side, 0.345, depth];
    mesh.part(3);
    mesh.beam(hub(0.702), hub(1.055), 0.343, 0x090913, 0.343, 36);
    mesh.beam(hub(1.053), hub(1.068), 0.268, STEEL, 0.25, 32);
    mesh.beam(hub(1.068), hub(1.07), 0.233, TRIM, 0.233, 32);
    mesh.beam(hub(1.071), hub(1.075), 0.069, STEEL, 0.069, 20);
    mesh.part(4, depth);
    for (let spoke = 0; spoke < 9; spoke++) {
      const angle = (spoke * TURN) / 9;
      mesh.beam(hub(1.074), [1.075 * side, 0.345 + Math.cos(angle) * 0.214, depth + Math.sin(angle) * 0.214], 0.025, 0x6c6685, 0.009, 5);
    }
    mesh.part(1);
    mesh.surface(
      24,
      1,
      (uu, vv) => {
        const angle = (uu * 1.18 - 0.09) * Math.PI;
        return [side * (1.055 - vv * 0.034), 0.345 + Math.sin(angle) * (0.372 + vv * 0.05), depth + Math.cos(angle) * (0.372 + vv * 0.05)];
      },
      PAINT
    );
  }
}

export function coupe(mesh: Mesh, lights: Mesh) {
  sculpt(mesh, body, false);
  sculpt(mesh, cabin, true);
  mesh.part(3);
  mesh.box([0, 0.532, -2.099], [1.845, 0.28, 0.066], 0x10091f);
  mesh.box([0, 0.2, -2.103], [1.699, 0.14, 0.096], 0x09081a);
  mesh.box([0, 0.112, -2.111], [1.763, 0.04, 0.14], 0x19172b);
  mesh.part(1);
  mesh.box([0, 0.337, -2.109], [1.929, 0.101, 0.126], PAINT);
  mesh.box([0, 0.727, -2.05], [1.928, 0.065, 0.181], PAINT);
  mesh.part(3);
  mesh.box([0, 0.762, -2.076], [1.99, 0.026, 0.166], TRIM);
  for (let index = 0; index < 7; index++) {
    const along = index / 7;
    const depth = -1.695 + along * 1.05;
    const level = 0.883 + along * 0.344;
    const width = 1.404 - 0.192 * along;
    mesh.part(3);
    mesh.box([0, level, depth], [width, 0.026, 0.086], 0x181428);
    mesh.part(5);
    mesh.box([0, level + 0.009, depth - 0.044], [width, 0.007, 0.004], 0x6b4c91);
  }
  mesh.part(3);
  for (let index = -4; index <= 4; index++) {
    mesh.box([index * 0.105, 0.192, -2.158], [0.019, 0.145, 0.115], 0x302044);
  }
  mesh.box([0, 0.49, -2.138], [0.35, 0.152, 0.019], STEEL);
  mesh.part(5);
  mesh.box([0, 0.49, -2.151], [0.32, 0.128, 0.009], 0x99d9f1);
  const glyphs = ["101101010010010", "111010010010010", "1000111011101011000110001", "110101101101110"];
  let start = -0.119;
  for (const glyph of glyphs) {
    const width = glyph.length / 5;
    for (let pixel = 0; pixel < glyph.length; pixel++) {
      if (glyph[pixel] === "1")
        mesh.box([start + (pixel % width) * 0.013, 0.523 - Math.floor(pixel / width) * 0.017, -2.157], [0.0132, 0.0171, 0.005], 0x11183b);
    }
    start += 0.013 * (width + 1.35);
  }
  mesh.box([0, 0.652, -2.136], [1.695, 0.012, 0.016], 0xf74e8b);
  for (const side of [-1, 1]) {
    wheels(mesh, side);
    mesh.part(1);
    mesh.box([side * 0.966, 0.216, 0], [0.106, 0.096, 1.958], PAINT);
    mesh.beam([side * 0.88, 0.812, 0.587], [side * 1.131, 0.877, 0.56], 0.025, TRIM);
    mesh.sphere([side * 1.11, 0.906, 0.61], [0.128, 0.058, 0.089], PAINT);
    mesh.part(3);
    mesh.beam([side * 0.813, 0.791, -0.589], [side * 0.692, 1.18, -0.409], 0.036, TRIM);
    mesh.quad([side * 1.013, 0.31, -0.921], [side * 1.031, 0.605, -0.883], [side * 1.012, 0.552, -0.352], [side * 1.009, 0.358, -0.627], TRIM);
    for (let vent = 0; vent < 3; vent++) {
      mesh.box([side * 1.035, 0.391 + vent * 0.061, -0.741], [0.019, 0.016, 0.32], PAINT);
    }
    for (const dx of [0.624, 0.789]) {
      mesh.beam([side * dx, 0.212, -2.13], [side * dx, 0.212, -2.232], 0.074, STEEL, 0.074, 20);
      mesh.beam([side * dx, 0.212, -2.231], [side * dx, 0.212, -2.235], 0.057, 0x070613, 0.057, 20);
    }
    mesh.part(5);
    mesh.box([side * 0.565, 0.537, -2.141], [0.625, 0.16, 0.02], 0x970c46);
    for (let lamp = 0; lamp < 3; lamp++) {
      const center = side * (0.354 + lamp * 0.21);
      mesh.box([center, 0.544, -2.155], [0.189, 0.099, 0.019], 0xff1859);
      mesh.box([center, 0.564, -2.169], [0.17, 0.036, 0.012], 0xffefb9);
      mesh.box([center, 0.509, -2.169], [0.17, 0.012, 0.012], 0xffadb8);
    }
    mesh.box([side * 0.865, 0.346, -2.176], [0.16, 0.026, 0.012], 0xff6544);
    mesh.box([side * 0.98, 0.173, 0.032], [0.046, 0.015, 1.876], 0x42eaff);
    lights.part(5);
    lights.sprite([side * 0.565, 0.541, -2.2], 1.92, 0xff0734, 0.45, 1.8);
    lights.sprite([side * 0.565, 0.55, -2.22], 2.58, 0xff507a, 0.34, 15);
    lights.sprite([side * 0.81, 0.105, -1.917], 1.3, 0x3767fa, 0.43, 3.7);
  }
}
