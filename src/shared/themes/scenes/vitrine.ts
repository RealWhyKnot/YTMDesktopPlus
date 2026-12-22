import { type Point, TURN } from "./mesh";
import type { Scene } from "./scene";

export const vitrine: Scene = {
  lens: 1.191,
  horizon: 0.487,
  build(mesh) {
    for (let index = 0; index < 7; index++) {
      const size = index === 0 ? 1.236 : 0.301 + (index % 3) * 0.107;
      const height = index === 0 ? 2.18 : size * 2.11;
      const point = (corner: number, radius: number, level: number): Point => {
        const angle = (TURN * corner) / 6;
        return [Math.cos(angle) * radius, level, Math.sin(angle) * radius];
      };
      const color = index % 2 ? 0xaa84ea : 0x7ef4ff;
      for (let sector = 0; sector < 6; sector++) {
        const start = point(sector, size, -0.63 * height);
        const end = point(sector + 1, size, -0.63 * height);
        const top = point(sector, size, 0.59 * height);
        const next = point(sector + 1, size, 0.59 * height);
        const peak: Point = [0.13 * size, height, 0.071];
        const bottom: Point = [0, -height, 0];
        mesh.part(1, index, sector);
        mesh.quad(start, top, next, end, color);
        mesh.triangle(top, peak, next, color);
        mesh.triangle(start, end, bottom, color);
        mesh.part(2, index, sector);
        const width = 0.009 * size;
        mesh.beam(top, peak, width, color, width, 4);
        mesh.beam(start, bottom, width, color, width, 4);
        mesh.beam(start, end, width, color, width, 4);
        mesh.beam(top, next, width, color, width, 4);
        mesh.beam(start, top, width, color, width, 4);
      }
    }
  },
  motion: `
    mat2 spin=rotate(time*(.379+key.x*.021)+key.x*1.22);
    pos.xz=spin*pos.xz; n.xz=spin*n.xz;
    mat2 roll=rotate(.392*sin(time*.46+key.x)+.274);
    pos.xy=roll*pos.xy; n.xy=roll*n.xy;
    mat2 tilt=rotate(.386*cos(time*.377+key.x));
    pos.yz=tilt*pos.yz; n.yz=tilt*n.yz;
    if(key.x>.5){
      float angle=key.x*PI/3.+.258*time;
      pos+=vec3(3.1*cos(angle),1.64*sin(angle),2.62*sin(angle));
    }
    pos.z+=8.4;
  `,
  fragment: `
  vec3 gallery(vec2 p) {
    vec3 col=vec3(.027,.055,.101)+vec3(.03,.18,.246)*glow(p,2.471);
    float band=p.y-.49*p.x+.088*cos(.326*time);
    col+=vec3(.157,.527,.516)*exp(-square((band-.021)*65.));
    col+=vec3(.301,.124,.651)*exp(-square((band+.031)*49.));
    col+=vec3(.027,.157,.226)*exp(-square(band*10.));
    float floorGlow=glow((p-vec2(0.,-.341))*vec2(1.,7.),6.);
    col+=floorGlow*vec3(.073,.29,.283)*(.51+.491*sin(p.x*35.+time));
    return col;
  }`,
  backdrop: `return gallery(p);`,
  surface: `
    vec3 reflected=reflect(-eye,n);
    float edge=pow(1.-sat(dot(eye,n)),2.);
    if(part==2) return base*(.57+.43*max(0.,reflected.y));
    vec2 deflection=refract(-eye,n,.665).xy;
    vec3 a=gallery(p+deflection*.461);
    vec3 b=gallery(p+deflection*.551);
    vec3 c=gallery(p+deflection*.611);
    vec3 hue=vec3(a.r,b.g,c.b);
    vec3 caustic=.5+.5*cos(local.x*3.+local.y*4.+reflected.z*4.+vec3(.0,2.24,4.64));
    float streak=pow(sat(.51+.49*sin(local.x*3.8+local.y*4.+reflected.x*5.)),10.);
    vec3 light=metal(reflected)*base*(.41+.53*edge);
    return hue*.747+light+.215*edge+streak*caustic*.517+base*abs(local.y)*.037;
  `,
};
