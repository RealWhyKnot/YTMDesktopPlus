import { offset, type Point, random, TURN } from "./mesh";
import type { Scene } from "./scene";

function orbit(uu: number): Point {
  const phase = uu * TURN;
  return [Math.sin(phase) + 2 * Math.sin(2 * phase), Math.cos(phase) - 2 * Math.cos(2 * phase), -Math.sin(3 * phase)];
}

function normal(uu: number, vv: number): Point {
  const angle = vv * TURN;
  const tangent = offset(orbit(uu + 0.0001), orbit(uu - 0.0001), -1);
  const length = Math.hypot(...tangent);
  const [tx, ty, tz] = tangent;
  const span = Math.hypot(tx, ty);
  return [
    (-ty / span) * Math.cos(angle) - ((tx * tz) / (length * span)) * Math.sin(angle),
    (tx / span) * Math.cos(angle) - ((ty * tz) / (length * span)) * Math.sin(angle),
    (span / length) * Math.sin(angle),
  ];
}

export const millennium: Scene = {
  lens: 1.13,
  horizon: 0.48,
  build(mesh) {
    mesh.part(1);
    mesh.surface(192, 22, (uu, vv) => offset(orbit(uu), normal(uu, vv), 0.597 + 0.133 * Math.sin(uu * TURN * 6)), 0xaccded, normal);
    for (let index = 0; index < 19; index++) {
      mesh.part(2, index, random(index + 0.32));
      const radius = 0.102 + 0.562 * random(index + 4);
      mesh.sphere([0, 0, 0], [radius, radius, radius], 0xc5defa, 22);
    }
    for (let layer = 0; layer < 2; layer++) {
      mesh.part(3, layer);
      mesh.ring([0, 0, 0], 4.86 + layer * 0.57, 0.026, 0x5c93d8, 128, 5);
    }
  },
  motion: `
  float spin=.27*time+progress*2.;
  if(part==1){
    mat2 turn=rotate(spin);
    mat2 tilt=rotate(.654*sin(.3*time+.8));
    pos.xz=turn*pos.xz;
    n.xz=turn*n.xz;
    pos.yz=tilt*pos.yz;
    n.yz=tilt*n.yz;
    pos.xy=rotate(spin*.29)*pos.xy;
    n.xy=rotate(spin*.29)*n.xy;
  } else {
    float phase=spin*(.63+.44*key.y)+key.x*2.39;
    if(part==2) pos+=vec3(cos(phase)*(4.3+key.y*2.),sin(phase)*4.,0.);
    mat2 tilt=rotate(1.22+.22*key.x*step(2.5,float(part)));
    pos.yz=tilt*pos.yz;
    n.yz=tilt*n.yz;
    mat2 twist=rotate(.286+.16*sin(spin)+.66*key.y);
    pos.xy=twist*pos.xy;
    n.xy=twist*n.xy;
  }
  pos.z+=12.384;
  `,
  backdrop: `
  vec3 color=mix(vec3(.687,.807,1.),vec3(.997,.929,.986),cloud(p*3.+vec2(.12*time,2.)));
  vec2 q=rotate(.363)*p;
  color+=.14*glow(q-vec2(-.21,.161),7.);
  float ground=max(.021,.015-p.y);
  vec2 plane=vec2(p.x,.73)/ground;
  float grid=max(softStripe(plane.x,.009),softStripe(plane.y-.365*time,.013));
  color-=vec3(.279,.156,.092)*grid*smoothstep(.05,.26,ground);
  color-=vec3(.283,.222,.105)*glow((p+vec2(0.,.33))*vec2(1.,5.),16.);
  return color;`,
  surface: `
  vec3 ray=reflect(-eye,n);
  float edge=1.-sat(dot(eye,n));
  float band=sin(4.*ray.y-1.27*ray.z+time*.169);
  vec3 spectrum=.61+.39*cos(vec3(.41,2.6,4.58)+band*3.43+edge*7.);
  vec3 color=metal(ray)*(.73+.49*spectrum);
  color+=spectrum*(.22+.39*edge)+vec3(.01,.046,.113);
  color=mix(color,vec3(.03,.146,.367),.46*smoothstep(.872,1.,edge));
  color+=vec3(.88,.99,1.)*pow(sat(dot(ray,normalize(vec3(-.55,.56,-.28)))),81.);
  if(part==3) return mix(base,color,.49);
  return color;
  `,
};
