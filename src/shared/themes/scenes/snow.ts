import { fallingSnow, fir, peaks, snowMotion } from "./alpine";
import { type Mesh, type Point, random, TURN } from "./mesh";
import type { Scene } from "./scene";

function cabin(mesh: Mesh, lights: Mesh) {
  mesh.part(4);
  mesh.box([0, 0.56, 0], [2.42, 1.12, 1.8], 0x9a5442);
  for (const side of [-1, 1]) {
    mesh.triangle([-1.21, 1.12, 0.9 * side], [0, 2.035, 0.9 * side], [1.21, 1.12, 0.9 * side], 0x61353d);
    for (const offset of [0, 0.12]) {
      mesh.part(offset ? 6 : 4);
      mesh.quad(
        [0, 2.059 + offset, -1.147],
        [1.494 * side, 0.93 + offset, -1.147],
        [1.494 * side, 0.93 + offset, 1.147],
        [0, 2.059 + offset, 1.147],
        offset ? 0xd8eafa : 0x39182d
      );
    }
    mesh.beam([0, 2.151, -1.136], [1.498 * side, 1.012, -1.136], 0.076, 0xd8eafa, 0.068);
    mesh.part(4);
    mesh.beam([0, 2.016, -1.14], [1.519 * side, 0.884, -1.14], 0.056, 0x6b3641);
    for (let index = 0; index < 4; index++) {
      mesh.part(5);
      const point: Point = [side * (0.12 + index * 0.314), 1.831 - index * 0.237, -1.156];
      mesh.sphere(point, [0.029, 0.035, 0.029], 0xffdda1, 6);
      lights.part(5);
      lights.sprite(point, 0.453, 0xff7e34, 0.65);
    }
    mesh.part(4);
    mesh.box([side * 0.743, 0.563, -0.915], [0.572, 0.634, 0.051], 0x331b2c);
    mesh.box([side * 1.213, 0.554, 0], [0.026, 0.569, 1.239], 0x382843);
    mesh.part(5);
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        mesh.box([side * 0.743 + dx * 0.108, 0.564 + dy * 0.13, -0.953], [0.183, 0.217, 0.028], 0xffbc57);
        mesh.box([side * 1.237, 0.56 + dy * 0.121, dx * 0.31], [0.022, 0.212, 0.493], 0xff9d34);
      }
    lights.sprite([side * 0.743, 0.564, -1.013], 1.721, 0xff6721, 0.61);
    lights.sprite([side * 1.298, 0.558, -0.184], 1.9, 0xff8234, 0.47);
  }
  mesh.part(4);
  mesh.box([0, 0.439, -0.937], [0.458, 0.877, 0.145], 0x462536);
  mesh.box([0.711, 1.792, 0.105], [0.328, 1.236, 0.334], 0x704252);
  mesh.part(6);
  mesh.box([0.711, 2.406, 0.105], [0.414, 0.109, 0.393], 0xe1f2ff);
  mesh.part(5);
  mesh.box([0, 0.673, -1.012], [0.287, 0.251, 0.025], 0xffde84);
  mesh.beam([0, 1.437, -0.91], [0, 1.437, -0.953], 0.146, 0xffbc56, 0.146, 20);
  lights.sprite([0, 1.44, -1.085], 1.012, 0xff8b37, 0.84);
  for (let puff = 0; puff < 13; puff++) {
    lights.part(9, puff / 13);
    lights.sprite([0.706, 2.54, 0.109], 0.69 + puff * 0.056, 0xc7deef, 0.082);
  }
}

function festive(mesh: Mesh, lights: Mesh) {
  const height = 4.61;
  fir(mesh, [0, 0, 0], height, -1, 10, 0x36735f);
  for (let row = 0; row < 8; row++) {
    const count = 40 - row * 4;
    for (let bulb = 0; bulb < count; bulb++) {
      const angle = (bulb * TURN) / count;
      const level = 0.136 + row * 0.1 + Math.cos(5 * angle + row) * 0.018;
      const span = height * (1 - level) * 0.325;
      const position: Point = [Math.cos(angle) * span, level * height, Math.sin(angle) * span];
      const color = [0xffac40, 0xffedd1, 0xff5c57, 0x77e0f2, 0xffdf79][bulb % 5] ?? 0xffbe61;
      mesh.part(5);
      mesh.sphere(position, [0.028, 0.031, 0.028], color, 6);
      lights.part(10, row * 30 + bulb);
      lights.sprite(position, 0.471, color, 0.88);
      if (bulb % 4 === 0) {
        mesh.part(12);
        mesh.sphere([position[0], position[1] - 0.116, position[2]], [0.085, 0.086, 0.085], bulb % 3 ? 0xd52827 : 0xefab32, 12);
      }
    }
  }
  mesh.part(5);
  const point = (index: number): Point => {
    const angle = (index * TURN) / 10;
    const radius = index % 2 ? 0.123 : 0.279;
    return [Math.sin(angle) * radius, height + 0.234 + Math.cos(angle) * radius, 0];
  };
  for (let index = 0; index < 10; index++) {
    mesh.triangle(point(index), point(index + 1), [0, height + 0.235, -0.098], index % 2 ? 0xffffa7 : 0xffad21);
  }
  lights.part(5);
  lights.sprite([0, height + 0.235, -0.14], 2.37, 0xffb72a, 0.82);
  lights.sprite([0, height + 0.235, -0.16], 2.93, 0xfff8c6, 0.78, 23);
  for (let gift = 0; gift < 7; gift++) {
    const xx = (gift - 3) * 0.526;
    const zz = -1.08 + random(gift) * 0.81;
    const size = 0.341 + 0.29 * random(gift + 0.54);
    mesh.part(12);
    mesh.box([xx, size / 2, zz], [size, size, size], gift % 2 ? 0xb82a2d : 0x467f79);
    mesh.box([xx, size / 2, zz], [size * 1.032, 0.065, size * 1.032], 0xffbb42);
    mesh.box([xx, size / 2, zz], [0.074, size * 1.026, size * 1.039], 0xffcd52);
  }
}

function snowScene(isChristmas: boolean): Scene {
  return {
    lens: 1.12,
    horizon: 0.41,
    build(mesh, lights) {
      mesh.part(1);
      mesh.surface(
        54,
        39,
        (uu, vv) => {
          const xx = (uu - 0.5) * 36;
          const zz = vv * 24;
          const mound = Math.min(1, Math.max(0, Math.hypot(xx, zz - 7) - 2) * 0.28);
          return [xx, mound * (0.18 + 0.22 * Math.sin(xx * 1.2 + zz * 0.4) + 0.21 * Math.cos(zz * 1.15)), zz];
        },
        0xbcddfa
      );
      for (let index = 0; index < 60; index++) {
        const sign = index % 2 ? 1 : -1;
        const depth = 5 + random(index + 3.4) * 17;
        const xx = sign * (3.1 + random(index + 1.4) * 8.22);
        fir(mesh, [xx, -0.32, depth], 1.86 + random(index) * 3.72, index, 4, isChristmas ? 0x36726e : 0xc6ddf3);
        if (isChristmas) {
          lights.part(2);
          lights.sprite([xx, 0.7 + random(index) * 1.67, depth - 0.77], 1.025, 0xff921f, 0.68);
        }
      }
      if (isChristmas) festive(mesh, lights);
      else cabin(mesh, lights);
      fallingSnow(lights, 560);
    },
    shared: `
const bool festive=${isChristmas ? "true" : "false"};
vec3 center(){return festive ? vec3(0.,0.,8.58) : vec3(.12,0.,6.24);}
vec3 camera(){return vec3(.59*sin(time*.22)+progress-.55,festive ? 1.94 : 1.19,0.);}
`,
    fragment: peaks,
    motion: `
    ${snowMotion}
    if(part==9) {
      float f=fract(time*.24+key.x);
      pos+=vec3(-f*f*1.04+.1*f*sin(time*1.1+f*4.),1.33*f,.06);
      n.y*=1.-f;
    }
    if(part==10) n.y*=.76+.24*sin(time*2.35+key.x*1.27);
    if((part>=4 && part!=8) || key.x<0.) {
      mat2 spin=rotate(festive ? .115*sin(time*.23) : .369);
      pos.xz=spin*pos.xz;
      n.xz=spin*n.xz;
      pos+=center();
    }
    pos-=camera();
    if(pass==2) n=vec3(direction.x,n.y,direction.z);
    `,
    backdrop: `
    p.x+=camera().x*.01;
    vec2 moon=p-vec2(-.227,.394);
    vec3 blue=festive ? vec3(.016,.139,.18):vec3(.051,.093,.243);
    vec3 haze=festive ? vec3(.107,.425,.445):vec3(.457,.529,.826);
    vec3 sky=mix(haze,blue,smoothstep(-.05,.43,p.y));
    sky+=stars(p,51.)*.71+cloud(p*vec2(3.,11.)-vec2(time*.019,0.))*.109;
    sky+=glow(moon,36.)*vec3(.44,.491,.64);
    sky=mix(sky,vec3(.973,.977,1.),disc(moon,.055));
    return rangeColor(p,sky,blue,haze);
    `,
    surface: `
    float fog=smoothstep(6.,31.,world.z);
    vec3 pos=world+camera();
    vec3 relative=pos-center();
    float moon=max(0.,dot(n,normalize(vec3(-.69,.81,.21))));
    vec3 light=vec3(.175,.228,.384)+moon*vec3(.572,.621,.66);
    vec3 snow=base*light;
    if(part==1) {
      float d=length(relative.xz);
      float drift=cloud(pos.xz*.87);
      snow=mix(vec3(.107,.209,.382),vec3(.616,.756,.889),drift*.87+moon*.24);
      snow*=.55+.45*smoothstep(.84,3.07,d);
      vec2 path=relative.xz;
      path.x+=.381+sin(path.y*1.16)*.47;
      if(!festive) snow*=.84+.16*smoothstep(.25,.77,abs(path.x));
      snow+=vec3(1.,.47,.163)*exp(-abs(d-1.12)*1.5)*.66;
      snow+=.19*pow(hash(floor(pos.xz*136.)),56.);
    } else if(part==2 || part==3){
      snow*=.86+.14*noise(local.xz*4.+local.y*6.);
      if(festive) snow+=vec3(.151,.063,.016)*sat(1.-length(relative.xz)*.42);
    } else if(part==4){
      snow+=base*(.43+.23*softStripe(local.y*12.,.076));
    } else if(part==5) return base;
    else if(part==12) snow=base*(light+.44)+.27*metal(reflect(-eye,n));
    return mix(snow,festive ? vec3(.036,.205,.244):vec3(.235,.32,.56),fog);
    `,
  };
}

export const winter = snowScene(false);
export const christmas = snowScene(true);
