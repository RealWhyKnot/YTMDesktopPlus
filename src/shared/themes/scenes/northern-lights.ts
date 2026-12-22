import { fir, peaks } from "./alpine";
import { random } from "./mesh";
import type { Scene } from "./scene";

export const aurora: Scene = {
  lens: 1.1,
  horizon: 0.342,
  build(mesh) {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 39; index++) {
        const depth = 4 + random(index + 0.4) * 16;
        const xx = side * (0.418 * depth + random(index + 1.2) * 4);
        fir(mesh, [xx, -1.75, depth], 0.65 + random(index + 0.12) * 1.59, index, 4, 0x83b3d6);
      }
      mesh.part(1);
      mesh.surface(
        12,
        21,
        (uu, vv) => {
          const zz = 3.7 + vv * 24.6;
          const xx = side * (zz * 0.38 + uu * 12 - 0.74 + random(Math.round(21 * vv) + 0.57) * 1.14);
          return [xx, -1.655 + uu * 0.67 + random(Math.round(uu * 12) * 37 + Math.round(vv * 21)) * 0.27, zz];
        },
        0x718fc1
      );
    }
  },
  motion: `
  pos.x-=.31*sin(time*.19)+.44*(progress-.5);
  `,
  fragment:
    peaks +
    `
  vec3 curtain(vec2 p, float phase, float height, vec3 aqua, vec3 violet) {
    float x=p.x+phase*.15+.16*sin(.25*time+phase);
    float bend=.64*sin(x*4.+phase+.16*time)+.23*sin(x*14.-.33*time+phase);
    float foot=height+.136*bend+.026*noise(vec2(x*12.,.33*time));
    float dist=p.y-foot;
    float tilt=x+.42*dist*(x-.11)+.18*bend+.04*time;
    float rays=.41+.32*noise(vec2(tilt*134.,1.9))+.25*noise(vec2(tilt*376.,1.4))+.12*sin(tilt*314.);
    float ribbon=smoothstep(-.016,.02,dist)*exp(-max(dist,0.)*10.7);
    float diffusion=exp(-abs(dist)*7.9);
    vec3 hue=mix(aqua,violet,smoothstep(.0,.165,dist));
    float strength=.6+.4*sin(phase+x*9.+time*.41);
    return hue*(.34*diffusion+rays*ribbon)*(.55+.47*strength);
  }
  vec3 polarSky(vec2 p){
    vec3 sky=mix(vec3(.081,.292,.444),vec3(.013,.019,.103),smoothstep(.05,.59,p.y));
    sky+=vec3(.19,.118,.33)*cloud(p*vec2(3.,7.)+vec2(.034*time,.0));
    sky+=vec3(.71,.91,1.)*(stars(p,62.)+.5*stars(p+.27,103.));
    sky+=curtain(p,4.9,.288,vec3(.04,.48,.87),vec3(.71,.16,.82));
    sky+=curtain(p,1.6,.351,vec3(.025,.97,.63),vec3(.28,.4,.91));
    sky+=curtain(p,2.2,.494,vec3(.19,.59,.73),vec3(.28,.11,.71))*.72;
    sky=rangeColor(p,sky,vec3(.024,.046,.124),vec3(.55,.732,.859));
    return sky;
  }`,
  backdrop: `
  vec2 view=p;
  float ripple=0.;
  if(p.y<0.) {
    float depth=.36/(-p.y+.001);
    ripple=noise(vec2(p.x*22.*depth,depth*55.-time*2.));
    view=vec2(p.x+(ripple-.5)*.043,-p.y*1.42+(ripple-.5)*.137);
  }
  vec3 sky=polarSky(view);
  if(p.y<0.) {
    float wave=noise(vec2(view.x*8.,p.y*331.-time));
    sky=sky*(.26+.47*wave)+vec3(.014,.069,.112);
    sky+=vec3(.13,.51,.71)*smoothstep(.77,1.,ripple)*wave;
  }
  return sky;`,
  surface: `
  float rim=max(.0,dot(n,normalize(vec3(-.5,.77,.18))));
  vec3 col=base*(vec3(.064,.136,.283)+vec3(.21,.53,.54)*rim);
  if(part==1) col*=.4+.45*cloud(world.xz);
  return mix(col,vec3(.021,.087,.172),smoothstep(5.,19.,world.z));
  `,
};
