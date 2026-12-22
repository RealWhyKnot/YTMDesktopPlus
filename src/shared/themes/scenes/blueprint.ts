import { type Mesh, type Point, TURN } from "./mesh";
import type { Scene } from "./scene";

function rotor(mesh: Mesh, level: number, radius: number) {
  const white = 0xc2ddfa;
  mesh.part(1, level);
  mesh.ring([0, 0, 0], radius, 0.062, 0x3778af, 72, 8);
  mesh.ring([0, 0, 0.093], radius, 0.042, white, 72, 6);
  mesh.ring([0, 0, 0.02], radius - 0.18, 0.014, 0x145f98, 72, 4);
  mesh.beam([0, 0, -0.165], [0, 0, 0.165], 0.431, white, 0.431, 36);
  mesh.ring([0, 0, -0.177], 0.32, 0.018, 0x2571af, 32, 5);
  mesh.beam([0, 0, -0.19], [0, 0, -0.282], 0.215, 0x3f87bc, 0.134, 16);
  for (let blade = 0; blade < 16; blade++) {
    const angle = (blade * TURN) / 16;
    const twist = (distance: number, offset: number, zz: number): Point => [Math.cos(angle + offset) * distance, Math.sin(angle + offset) * distance, zz];
    const inner = twist(0.414, -0.139, 0.064);
    const edge = twist(radius, 0.212, 0.034);
    const tail = twist(radius, 0.494, -0.11);
    const end = twist(0.435, 0.16, -0.08);
    mesh.quad(inner, edge, tail, end, white);
    mesh.beam(inner, edge, 0.013, 0x1f639f, 0.012, 4);
    mesh.beam(edge, tail, 0.012, 0x24699e, 0.011, 4);
    mesh.beam(tail, end, 0.014, 0x174a83, 0.01, 4);
    if (blade % 2 === 0) mesh.beam(twist(radius + 0.066, 0, 0), twist(radius + 0.066, 0, 0.137), 0.06, 0x356191, 0.054, 6);
  }
}

export const blueprint: Scene = {
  lens: 1.16,
  horizon: 0.478,
  build(mesh) {
    rotor(mesh, 0, 1.562);
    rotor(mesh, 1, 1.349);
    rotor(mesh, 2, 1.034);
    mesh.part(2);
    mesh.beam([0, 0, -2.696], [0, 0, 2.66], 0.111, 0x29669d, 0.111, 24);
    for (let level = 0; level < 5; level++) {
      mesh.part(3, level);
      mesh.ring([0, 0, 0], 1.526 - 0.087 * level, 0.028, 0x236291, 72, 5);
      for (let index = 0; index < 16; index++) {
        const angle = (TURN * index) / 16;
        const xx = Math.cos(angle);
        const yy = Math.sin(angle);
        const span = 1.526 - 0.087 * level;
        mesh.beam([xx * span, yy * span, 0], [xx * (span + 0.116), yy * (span + 0.116), 0], 0.014, 0x3775aa, 0.014, 4);
      }
    }
  },
  motion: `
  float spin=time*.441;
  float spread=1.19+.44*sin(time*.312+progress*PI);
  if(part==1 || part==3){
    mat2 roll=rotate(spin*(1.+.217*key.x));
    pos.xy=roll*pos.xy; n.xy=roll*n.xy;
    pos.z+=part==1 ? (key.x-1.)*spread : (key.x-2.)*spread-.39;
  }
  mat2 turn=rotate(.89+sin(time*.263)*.361);
  mat2 tilt=rotate(.315+.153*cos(time*.28));
  pos.xz=turn*pos.xz; n.xz=turn*n.xz;
  pos.yz=tilt*pos.yz; n.yz=tilt*n.yz;
  pos.z+=8.07;
  `,
  backdrop: `
    vec3 paper=vec3(.909,.957,1.);
    vec3 ink=vec3(.054,.331,.636);
    vec2 fine=p*29.;
    float grid=max(softStripe(fine.x,.018),softStripe(fine.y,.018));
    float major=max(softStripe(fine.x*.2,.005),softStripe(fine.y*.2,.005));
    float axis=max(line(p.x,.00081),line(p.y,.00081))*softStripe(length(p)*14.,.328);
    float circle=line(length(p)-.359,.00075)*softStripe(atan(p.y,p.x)*17.,.34);
    float mark=line(abs(p.x)-.46,.00069)*step(abs(p.y),.316);
    mark+=line(abs(p.y)-.305,.00069)*step(abs(abs(p.x)-.46),.061);
    mark+=line(abs(p.y)-.305,.0008)*step(abs(p.x),.46)*softStripe(p.x*61.,.239);
    mark+=line(abs(p.y)-.305,.006)*line(abs(p.x)-.46,.006);
    return mix(paper,ink,.136*grid+.091*major+.65*axis+.516*circle+mark*.612);
  `,
  surface: `
    float shade=.51+.49*dot(n,normalize(vec3(.497,.763,-.457)));
    vec3 color=base*(.727+.37*shade);
    float edge=pow(1.-abs(dot(eye,n)),3.);
    return mix(color,vec3(.035,.237,.4),edge*.76);
  `,
};
