import { tree } from "./grove";
import { type Mesh, random, TURN } from "./mesh";
import type { Scene } from "./scene";

function hillside(xx: number, zz: number) {
  return -1.783 + 1.809 * Math.exp(-(0.024 * xx * xx + 0.031 * (zz - 12.731) ** 2));
}

function manor(mesh: Mesh, lights: Mesh) {
  const wall = 0x442239;
  const slate = 0x201431;
  const frame = 0x170d21;
  const windowAt = (xx: number, yy: number, zz: number, width: number) => {
    mesh.part(2);
    mesh.box([xx, yy, zz], [width * 1.31, 0.741, 0.087], frame);
    mesh.part(3, xx + yy);
    mesh.box([xx, yy, zz - 0.037], [width, 0.629, 0.068], 0xff8a16);
    mesh.part(2);
    mesh.box([xx, yy, zz - 0.081], [0.035, 0.694, 0.019], frame);
    mesh.box([xx, yy + 0.098, zz - 0.082], [width, 0.041, 0.021], frame);
    mesh.box([xx, yy - 0.343, zz - 0.074], [width * 1.474, 0.073, 0.139], slate);
    lights.part(3, xx + yy);
    lights.sprite([xx, yy, zz - 0.127], 1.421, 0xff5e0d, 0.251);
  };
  mesh.part(2);
  mesh.box([0, 0.986, 0], [4.186, 2.622, 2.307], wall);
  mesh.box([0, 1.049, 0], [4.303, 0.122, 2.431], slate);
  mesh.box([0, 2.274, 0], [4.468, 0.141, 2.562], slate);
  mesh.box([1.267, 3.32, 0.461], [0.401, 1.34, 0.451], wall);
  mesh.box([1.267, 3.963, 0.461], [0.49, 0.143, 0.523], slate);
  for (const side of [-1, 1]) {
    mesh.quad([-2.35, 2.317, 1.49 * side], [2.35, 2.317, 1.49 * side], [1.559, 3.697, 0], [-1.559, 3.697, 0], slate);
    mesh.triangle([side * 2.35, 2.317, -1.49], [side * 2.35, 2.317, 1.49], [side * 1.559, 3.697, 0], slate);
    const xx = 1.674 * side;
    const height = side === 1 ? 3.217 : 3.66;
    mesh.beam([xx, -0.254, -0.83], [xx, height, -0.83], 0.726, wall, 0.643, 8);
    mesh.beam([xx, height - 0.158, -0.83], [xx, height, -0.83], 0.714, slate, 0.819, 8);
    mesh.beam([xx, height, -0.83], [xx, height + 1.413, -0.83], 0.97, slate, 0.157, 8);
    mesh.beam([xx, height + 1.413, -0.83], [xx + 0.067 * side, height + 2.121, -0.83], 0.163, slate, 0, 8);
    windowAt(xx, 0.461, -1.537, 0.271);
    windowAt(xx, 1.647, -1.506, 0.324);
    windowAt(xx, height - 0.633, -1.491, 0.286);
    windowAt(0.788 * side, 0.447, -1.172, 0.309);
    windowAt(0.777 * side, 1.646, -1.174, 0.416);
  }
  mesh.box([0, 1.618, -1.29], [1.033, 3.401, 0.807], wall);
  mesh.triangle([-0.616, 3.31, -1.698], [0.616, 3.31, -1.698], [0, 4.131, -1.698], wall);
  for (const side of [-1, 1]) {
    mesh.quad([0.747 * side, 3.176, -1.868], [0.747 * side, 3.176, -0.41], [0, 4.251, -0.41], [0, 4.251, -1.868], slate);
    mesh.beam([0.747 * side, 3.176, -1.868], [0, 4.251, -1.868], 0.052, frame);
  }
  windowAt(0, 2.891, -1.714, 0.39);
  windowAt(0, 1.684, -1.714, 0.324);
  mesh.box([0, 0.399, -1.77], [0.61, 1.16, 0.227], frame);
  mesh.part(3);
  mesh.box([0, 0.431, -1.893], [0.479, 0.959, 0.02], 0xf9731c);
  lights.part(3);
  lights.sprite([0, 0.421, -1.978], 1.67, 0xff8822, 0.44);
}

export const halloween: Scene = {
  lens: 1.097,
  horizon: 0.427,
  build(mesh, lights) {
    manor(mesh, lights);
    mesh.part(1);
    mesh.surface(
      72,
      52,
      (uu, vv) => {
        const xx = (uu - 0.5) * 41;
        const zz = vv * 31;
        return [xx, hillside(xx, zz), zz];
      },
      0x241532
    );
    for (const side of [-1, 1]) {
      for (let treeId = 0; treeId < 4; treeId++)
        tree(mesh, [side * (2.842 + treeId * 1.278), -1.942, 4.193 + treeId * 3.173], 5.681 + random(treeId) * 1.687, treeId + 0.476 * side, 0, 0x191122);
      for (let grave = 0; grave < 14; grave++) {
        const zz = 4.811 + grave * 0.521;
        const xx = side * (2.415 + random(grave + 0.72 * side) * 0.327 * zz);
        const floor = hillside(xx, zz);
        mesh.part(4, grave, 0, floor);
        mesh.box([xx, floor + 0.171, zz], [0.363, 0.714, 0.173], 0x332037);
        mesh.beam([xx, floor + 0.524, zz - 0.089], [xx, floor + 0.524, zz + 0.087], 0.183, 0x332037, 0.183, 12);
        mesh.box([xx, floor + 0.36, zz - 0.098], [0.062, 0.327, 0.035], 0x150e22);
        mesh.box([xx, floor + 0.411, zz - 0.096], [0.198, 0.061, 0.039], 0x150e22);
      }
      for (let index = 0; index < 4; index++) {
        const depth = 4.517 + index * 1.719;
        const xx = side * (index === 0 ? 1.487 : index === 1 ? 1.234 : index === 2 ? 2.01 : 1.202);
        const floor = hillside(xx, depth);
        const radius = index === 0 ? 0.537 : 0.327;
        const yy = floor + radius * 0.616;
        mesh.part(5, xx, yy, radius);
        mesh.surface(
          52,
          18,
          (uu, vv) => {
            const angle = uu * TURN;
            const theta = (vv - 0.5) * Math.PI;
            const span = radius * Math.cos(theta) * (0.919 + 0.085 * Math.cos(angle * 9));
            return [xx + span * Math.cos(angle), yy + 0.837 * radius * Math.sin(theta), depth + span * Math.sin(angle)];
          },
          0xed4f0d
        );
        mesh.part(6);
        mesh.beam([xx, yy + 0.701 * radius, depth], [xx + 0.113, yy + 1.134 * radius, depth], 0.077, 0x543224, 0.049, 6);
        lights.part(6, index);
        lights.sprite([xx, yy, depth - radius * 1.05], radius * 2.876, 0xff7612, 0.294);
      }
    }
    for (let index = 0; index < 25; index++) {
      mesh.part(7, index, random(index + 0.81));
      for (const side of [-1, 1]) {
        mesh.triangle([0, -0.062, 0], [0.106 * side, 0.071, 0], [0.233 * side, 0.108, 0], 0x130c22);
        mesh.triangle([0, -0.062, 0], [0.233 * side, 0.108, 0], [0.117 * side, -0.011, 0], 0x130c22);
        mesh.triangle([0, -0.062, 0], [0.031 * side, 0.088, 0], [0.067 * side, 0, 0], 0x130c22);
      }
    }
  },
  motion: `
    if(part==2||part==3){
      pos.x+=.097*pos.y;
      pos.xz=rotate(.237)*pos.xz;
      pos.z+=12.76;
      if(pass==2)n.y*=.88+.123*sin(time*3.818+key.x);
    }else if(part==4)pos.x+=.262*sin(key.x*31.)*(pos.y-key.z);
    else if(part==7){
      pos.y+=abs(pos.x)*sin(time*8.713+key.x)*.96;
      float t=key.x*2.716+time*(.472+.099*key.y);
      pos+=vec3(4.167*cos(t),2.94+key.y*1.948+.476*sin(t*3.),11.36+sin(t)*4.929);
    }
    pos.x-=.262*sin(.429*time);
    pos.y+=.063*sin(.646*time);
  `,
  backdrop: `
    vec2 moon=p-vec2(.221,.387);
    vec3 bg=mix(vec3(.129,.042,.253),vec3(.759,.244,.322),exp(-max(0.,p.y)*6.6));
    bg+=vec3(.617,.231,.278)*glow(moon,21.);
    bg+=vec3(.926,.791,.426)*disc(moon,.161)*(.757+.34*cloud(p*31.));
    vec2 sky=p*vec2(5.,16.)+vec2(time*.086,.386);
    float mist=smoothstep(.452,.729,cloud(sky));
    bg=mix(bg,vec3(.226,.049,.264),mist*.773);
    bg+=vec3(.952,.672,.531)*stars(p,41.)*(1.-mist)*.783;
    return bg;
  `,
  surface: `
    vec3 color=base*(.386+.572*sat(dot(n,normalize(vec3(.714,1.,.561)))));
    float flicker=.88+.115*sin(time*4.72+key.x);
    if(part==2){
      color+=vec3(.046,.009,.027)*softStripe(local.y*8.,.071);
      color+=vec3(.217,.062,.127)*pow(1.-abs(dot(n,eye)),2.);
    }else if(part==3)color=base*flicker;
    else if(part==1){
      float path=abs(local.x+.346*sin(local.z*1.193));
      color=mix(color,vec3(.381,.116,.096),1.-smoothstep(.409,.624,path));
      color*=.416+.718*cloud(local.xz*6.77);
    }else if(part==5){
      vec2 q=(local.xy-key.xy)/key.z;
      float eyes=step(abs(abs(q.x)-.342),.177-.683*(q.y-.061))*step(.035,q.y);
      float grin=q.y+.361-q.x*q.x*.567;
      float mouth=step(abs(grin),.124)*step(abs(q.x),.657);
      mouth*=1.-step(.741,cos(q.x*21.))*step(.01,grin);
      float cut=max(eyes,mouth);
      color=base*(.42+.268*n.y+.247*abs(n.z))+vec3(.21,.064,.012);
      color=mix(color,vec3(1.2,.818,.149)*flicker,cut);
    }
    float fog=smoothstep(3.,14.,world.z)*exp(-square(6.*(p.y+.063)));
    return color+vec3(.368,.143,.31)*fog*cloud(p*vec2(6.,21.)+vec2(.196*time,0.));
  `,
};
