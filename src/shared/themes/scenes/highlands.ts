import { random } from "./mesh";
import type { Scene } from "./scene";

export const drift: Scene = {
  lens: 0.93,
  horizon: 0.557,
  build(mesh) {
    mesh.part(1);
    mesh.surface(158, 162, (uu, vv) => [(uu - 0.5) * (23 + vv * 191), 0, 1.34 + vv * vv * 116], 0xb8cfde);
    for (let bird = 0; bird < 9; bird++) {
      mesh.part(2, bird, random(bird));
      for (const side of [-1, 1]) {
        mesh.triangle([0, 0, -0.084], [side * 0.23, 0.132, 0.03], [0, 0, 0.16], 0x122135);
        mesh.triangle([side * 0.23, 0.132, 0.03], [side * 0.453, 0.041, -0.07], [side * 0.1472, 0.08448, 0.0768], 0x172b42);
      }
    }
  },
  shared: `
  float path(float z){return sin(z*.047)*5.4+sin(z*.124)*1.7;}
  float peak(vec2 p) {
    float core=abs(p.x-path(p.y));
    float ridge=1.-abs(cloud(p*.061)*2.-1.);
    float erosion=abs(noise(p*.359)-.5)*2.;
    float mass=4.7*ridge+9.8*noise(p*.043)+1.35*erosion;
    return mix(-4.2+ridge*.81,mass-8.53,smoothstep(1.2,14.,core));
  }
  `,
  motion: `
  float travel=time*2.68;
  if(part==1){
    float z=pos.z+travel;
    float turn=path(travel+9.);
    pos.y=peak(vec2(pos.x+turn,z))-.24+max(0.,pos.z-45.)*.113;
    pos.x+=.41*sin(.21*time);
  }else{
    float flight=time*.36+key.y*4.;
    pos.y+=abs(pos.x)*.38*sin(time*4.7+key.x);
    pos+=vec3(-3.21+.864*key.x+.93*sin(flight),-.86+.67*key.y+.67*cos(flight*.76),9.2+6.*key.y+1.26*sin(flight));
  }
  `,
  backdrop: `
    vec2 sun=p-vec2(-.212+.107*progress,.162);
    vec3 color=mix(vec3(1.,.668,.51),vec3(.13,.244,.446),smoothstep(-.024,.431,p.y));
    float clouds=cloud(p*vec2(3.,13.)+vec2(-time*.015,1.4));
    color=mix(color,vec3(.968,.771,.678),smoothstep(.491,.81,clouds)*.83);
    color+=glow(sun,17.)*vec3(.394,.284,.211);
    color+=disc(sun,.058)*vec3(.49,.499,.51);
    return color;
  `,
  surface: `
  if(part==2)return base;
  vec3 facet=normalize(cross(dFdx(world),dFdy(world)));
  float steep=sat(abs(facet.y));
  float sun=sat(dot(facet,normalize(vec3(-.81,.46,.27))));
  vec2 rock=world.xz+vec2(path(time*2.68+9.)-.41*sin(.21*time),2.68*time);
  float grain=cloud(rock*.79);
  float ice=smoothstep(.14,.68,steep*.67+grain*.4+world.y*.169);
  vec3 stone=mix(vec3(.064,.111,.187),vec3(.343,.426,.537),grain);
  vec3 color=mix(stone,base*(.537+.57*steep),ice);
  color=mix(color,vec3(.35,.48,.613),.55*(1.-smoothstep(-4.,-2.,world.y)));
  color*=.47+.43*steep;
  color+=vec3(.94,.481,.283)*sun*(.34+.66*ice);
  float mist=smoothstep(3.,74.,world.z);
  float valley=(1.-smoothstep(-4.,-.7,world.y))*smoothstep(.24,.91,cloud(rock*.14+vec2(time*.15,1.)));
  color=mix(color,vec3(.71,.814,.931),valley*.65);
  return mix(color,mix(vec3(.434,.523,.697),vec3(1.,.668,.51),mist*mist),mist*.923);
  `,
};
