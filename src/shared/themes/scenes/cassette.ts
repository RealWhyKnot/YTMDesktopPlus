import { type Mesh, type Point, TURN } from "./mesh";
import type { Scene } from "./scene";

function panel(mesh: Mesh, width: number, height: number, center: number, front: number, radius: number, color: number) {
  const corner = (index: number, depth: number, amount: number): Point => {
    const angle = Math.floor(index / 6) * Math.PI * 0.5 + ((index % 6) * Math.PI) / 10;
    return [
      Math.sign(Math.cos(angle + 0.007 - (index % 6 === 5 ? 0.014 : 0))) * (width / 2 - radius) + (radius - amount) * Math.cos(angle),
      center + Math.sign(Math.sin(angle + 0.007 - (index % 6 === 5 ? 0.014 : 0))) * (height / 2 - radius) + (radius - amount) * Math.sin(angle),
      depth,
    ];
  };
  for (let index = 0; index < 24; index++) {
    const next = (index + 1) % 24;
    const start = corner(index, front, 0.019);
    const end = corner(next, front, 0.019);
    const side = corner(index, front + 0.021, 0);
    const tail = corner(next, front + 0.021, 0);
    mesh.triangle([0, center, front], start, end, color);
    mesh.quad(start, end, tail, side, color);
    mesh.quad(side, tail, corner(next, 0.24, 0), corner(index, 0.24, 0), color);
  }
}

function spool(mesh: Mesh, side: number) {
  const center = side * 1.05;
  const hub = (zz: number): Point => [center, 0.166, zz];
  mesh.part(3, side);
  mesh.beam(hub(-0.306), hub(-0.321), 0.762, 0x291412, 0.762, 72);
  mesh.part(1);
  mesh.beam(hub(-0.324), hub(-0.33), 0.446, 0x161014, 0.446, 64);
  mesh.beam(hub(-0.334), hub(-0.354), 0.41, 0xe3caa4, 0.41, 64);
  mesh.beam(hub(-0.356), hub(-0.36), 0.292, 0x1b1716, 0.292, 54);
  mesh.ring(hub(-0.358), 0.321, 0.013, 0xac845e, 48, 5);
  mesh.part(4, side);
  for (let index = 0; index < 6; index++) {
    const angle = (TURN * index) / 6;
    const tooth = (radius: number, delta: number): Point => [center + Math.cos(angle + delta) * radius, 0.166 + Math.sin(angle + delta) * radius, -0.374];
    mesh.quad(tooth(0.304, -0.179), tooth(0.304, 0.179), tooth(0.224, 0.219), tooth(0.224, -0.219), 0xe6d1b4);
    mesh.beam(tooth(0.432, 0.28), tooth(0.394, 0.28), 0.018, 0xffe9bf, 0.023, 5);
  }
}

function tape(mesh: Mesh) {
  mesh.part(1);
  panel(mesh, 5, 3.102, 0, -0.206, 0.149, 0x5d4438);
  panel(mesh, 4.917, 3.027, 0, -0.228, 0.125, 0x231d1b);
  panel(mesh, 4.68, 2.271, 0.241, -0.246, 0.164, 0xcd7f39);
  panel(mesh, 4.581, 2.171, 0.241, -0.256, 0.14, 0xf1dca6);
  mesh.part(2);
  panel(mesh, 4.58, 2.149, 0.238, -0.266, 0.124, 0xe5d19c);
  mesh.part(1);
  panel(mesh, 3.917, 1.57, 0.162, -0.276, 0.286, 0x8c6446);
  panel(mesh, 3.824, 1.49, 0.162, -0.289, 0.26, 0x1e1917);
  mesh.box([0, 1.114, -0.28], [3.56, 0.011, 0.018], 0x905f3a);
  mesh.box([0, 1.219, -0.28], [3.56, 0.01, 0.018], 0x905f3a);
  mesh.box([-2.04, 1.126, -0.28], [0.366, 0.319, 0.018], 0x2b2017);
  for (const side of [-1, 1]) {
    mesh.beam([-2.04, 1.237, -0.302], [-2.04 + side * 0.087, 1.016, -0.302], 0.022, 0xffdf9f);
  }
  mesh.box([-2.04, 1.08, -0.302], [0.089, 0.019, 0.013], 0xffdf9f);
  mesh.part(7);
  mesh.quad([-1.84, -1.5, -0.317], [1.84, -1.5, -0.317], [1.61, -0.937, -0.317], [-1.61, -0.937, -0.317], 0x4a3533);
  mesh.part(1);
  for (let tick = 0; tick <= 20; tick++) {
    mesh.box([tick * 0.043 - 0.43, -0.211, -0.362], [0.009, tick % 5 === 0 ? 0.082 : 0.037, 0.012], 0xc6af8e);
    mesh.box([tick * 0.043 - 0.43, 0.527, -0.362], [0.009, tick % 5 === 0 ? 0.082 : 0.037, 0.012], 0xc6af8e);
  }
  for (const side of [-1, 1]) {
    spool(mesh, side);
    mesh.part(1);
    for (const dx of [0.613, 1.251]) {
      mesh.beam([dx * side, -1.272, -0.326], [dx * side, -1.272, -0.354], 0.128, 0x191412, 0.128, 28);
      mesh.ring([dx * side, -1.272, -0.357], 0.131, 0.013, 0x92705b, 30, 5);
    }
    for (let index = 0; index < 13; index++) mesh.box([side * 2.228, -1.434 + index * 0.037, -0.246], [0.227, 0.017, 0.023], 0x756258);
  }
  for (const [xx, yy] of [
    [-2.314, -1.378],
    [2.314, -1.378],
    [0, -1.137],
    [-2.35, 1.409],
    [2.35, 1.409],
  ] as const) {
    mesh.beam([xx, yy, -0.309], [xx, yy, -0.362], 0.08, 0x947657, 0.08, 18);
    mesh.box([xx, yy, -0.37], [0.018, 0.093, 0.019], 0x1b1412);
    mesh.box([xx, yy, -0.37], [0.094, 0.018, 0.019], 0x1b1412);
  }
}

export const cassette: Scene = {
  lens: 1.14,
  horizon: 0.496,
  build: tape,
  motion: `
    if(part==3 || part==4){
      float transferred=key.x<0. ? 1.-progress : progress;
      float radius=sqrt(.342+.658*transferred);
      vec2 hub=vec2(key.x*1.05,.166);
      vec2 offset=pos.xy-hub;
      if(part==3) pos.xy=hub+offset*radius;
      else pos.xy=hub+rotate(-4.7*time/(1.+radius))*offset;
    }
    mat2 roll=rotate(.093*cos(.34*time));
    mat2 turn=rotate(.321*sin(.267*time+.3));
    mat2 tilt=rotate(.202*cos(.214*time));
    pos.xy=roll*pos.xy;
    n.xy=roll*n.xy;
    pos.xz=turn*pos.xz;
    n.xz=turn*n.xz;
    pos.yz=tilt*pos.yz;
    n.yz=tilt*n.yz;
    pos+=vec3(0.,.025*sin(time*.633),7.1+.27*cos(time*.36));
  `,
  backdrop: `
    vec3 color=vec3(.073,.044,.042)+vec3(.397,.221,.094)*glow(p-vec2(-.345,.416),2.1);
    vec2 table=rotate(.26)*p;
    color+=vec3(.13,.061,.027)*noise(table*vec2(3.,158.));
    color*=.81+.19*softStripe(table.y*142.,.42);
    color+=vec3(.416,.276,.118)*glow(vec2(table.x,table.y-.31),16.);
    color*=1.-.84*glow((p-vec2(.017,-.154))*vec2(.7,1.8),12.);
    vec2 meter=abs(p)-vec2(.55,0.);
    float level=.21+.125*sin(4.*time+sign(p.x))+.073*sin(10.*time);
    color+=mix(vec3(1.,.427,.112),vec3(.91,.038,.013),step(.09,p.y))*line(meter.x,.026)*softStripe(p.y*38.,.318)*step(-.256,p.y)*step(p.y,level);
    return color;`,
  surface: `
    float shine=exp(-square((n.x+n.y*.4+.24-world.x*.092)*9.));
    if(part==2) {
      if(local.y<.871) base=local.y>.549?vec3(.847,.251,.103):local.y>.216?vec3(.964,.53,.107):local.y>-.13?vec3(.996,.707,.246):local.y>-.456?vec3(.21,.13,.137):base;
      if(local.y<-.58) base*=.77+.21*softStripe(local.x*17.,.358);
    }
    if(part==3){
      float d=length(local.xy-vec2(key.x*1.05,.166));
      base*=.74+.93*softStripe(d*52.,.073);
    }
    if(part==7) base*=.7+.45*softStripe(local.y*24.,.317);
    return base*(.63+.32*abs(n.z)+.034*hash(floor(local.xy*217.)))+vec3(1.,.79,.58)*shine*.244+.051*metal(reflect(-eye,n));
  `,
};
