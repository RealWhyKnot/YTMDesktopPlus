import { type Mesh, type Point, random, TURN } from "./mesh";

export const peaks = `
float mountains(vec2 p, float seed) {
  float x=p.x+seed;
  return .02+.09*cloud(vec2(x*8.,seed))+.105*abs(sin(x*7.))+.018*noise(vec2(x*99.,seed));
}
vec3 rangeColor(vec2 p, vec3 sky, vec3 shadow, vec3 snow) {
  for(int i=0;i<3;i++){
    float layer=float(i);
    float edge=mountains(p,layer*21.+1.)-.045*layer+.032;
    float grain=cloud(p*vec2(62.,22.)+layer);
    vec3 rock=mix(shadow,snow,sat((p.y-edge+grain*.22)*3.4)*(.86-.3*layer));
    sky=mix(sky,rock,1.-smoothstep(edge-.002,edge+.002,p.y));
  }
  return sky;
}
`;

export function fir(mesh: Mesh, base: Point, height: number, seed: number, tiers: number, snow: number) {
  const [cx, cy, cz] = base;
  mesh.part(2, seed);
  mesh.beam(base, [cx, cy + height * 0.92, cz], height * 0.038, 0x443134, 0.009, 6);
  for (let layer = 0; layer < tiers; layer++) {
    const start = 0.1 + (layer * 0.78) / tiers;
    const size = height * (1 - start) * 0.312;
    const rise = height * Math.min(1 - start, 0.17 + 0.99 / tiers);
    const branches = tiers > 5 ? 32 : 14;
    for (let pass = 0; pass < 2; pass++) {
      if (pass && !snow) continue;
      mesh.part(pass ? 3 : 2, seed, layer);
      mesh.surface(
        branches,
        2,
        (uu, vv) => {
          const angle = uu * TURN + layer * 1.3;
          const twig = random(seed * 42 + layer * 3 + (Math.round(uu * branches) % branches));
          const fringe = Math.cos(uu * branches * Math.PI);
          const span = size * (1 - vv) * (0.87 + 0.14 * fringe + twig * 0.18) * (pass ? 0.987 : 1);
          const py = start * height + rise * (vv * 0.44 + vv * vv * 0.56) + size * (1 - vv) * (0.135 - 0.074 * fringe - 0.11 * twig);
          return [cx + span * Math.cos(angle), cy + py + pass * (rise * 0.062 + twig * 0.025), cz + span * Math.sin(angle)];
        },
        pass ? snow : 0x134954
      );
    }
  }
}

export function fallingSnow(lights: Mesh, count: number) {
  for (let flake = 0; flake < count; flake++) {
    const zz = 2 + random(flake + 4) * 12;
    const xx = (random(flake + 0.7) - 0.5) * zz * 2.3;
    lights.part(8, flake, random(flake + 1.9));
    lights.sprite([xx, random(flake) * 20, zz], 0.057 + 0.118 * random(flake + 2.3), 0xd0ebff, 0.26 + 0.75 * random(flake + 1.6));
  }
}

export const snowMotion = `
if(part==8) {
  pos.y=mod(pos.y-time*(.45+key.y*.49),20.)-10.;
  pos.x+=.41*sin(time*.72+key.x)+.35*sin(time*.25+key.y*10.);
  n.y*=.72+.28*sin(time*1.8+key.x);
}`;
