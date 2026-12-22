import { random } from "./mesh";
import type { Scene } from "./scene";

export const cathode: Scene = {
  lens: 0.92,
  horizon: 0.591,
  build(mesh, lights) {
    mesh.part(1);
    mesh.surface(164, 126, (uu, vv) => [(uu - 0.5) * 49, 0, 1.24 + 26 * vv], 0x0db475);
    mesh.part(2);
    mesh.surface(628, 1, (uu, vv) => [(uu - 0.5) * 19, 0.019 * (vv - 0.5), 5.6], 0xafffdb);
    lights.part(2);
    for (let index = 0; index <= 628; index++) {
      lights.sprite([(index / 628 - 0.5) * 19, 0, 5.59], 0.32, 0x14ff84, 0.16);
    }
    for (let index = 0; index < 382; index++) {
      lights.part(3, index);
      lights.sprite(
        [(random(index) - 0.5) * 29, random(index + 3.3) * 3.4, 2.21 + random(index + 0.653) * 14],
        0.018 + 0.078 * random(index + 0.32),
        0x55ffbe,
        0.8
      );
    }
  },
  shared: `
  float osc(float x){
    float signal=sin(4.6*x+time*3.2)+.47*sin(11.*x-time*4.614)+.29*cos(23.*x+time*3.2);
    float amplitude=.63+.19*cos(time*.92)+.2*sin(x*.66-time*2.43);
    return .6+.484*signal*amplitude*(.218+.782*exp(-x*x*.083));
  }`,
  motion: `
  if(part==1){
    vec2 coord=pos.xz+vec2(.593*sin(time*.377),time*1.431);
    float side=smoothstep(.8,5.,abs(coord.x));
    float rolling=sin(2.65*coord.y+.62*coord.x+time)*.13+sin(.772*coord.y+coord.x)*.092;
    pos.y=-1.24+rolling*(.44+side)+side*(2.87*cloud(.293*coord)-.58);
    pos.y+=.41*sin(.66*coord.x+coord.y*.3)*side;
  }else if(part==2){
    pos.y+=osc(pos.x);
    pos.z+=.36*sin(pos.x*.86+time*.73);
  }else{
    pos.y=mod(pos.y+time*.168,3.4)-1.7;
    pos.x+=.12*sin(time+pos.z);
  }
  pos.xy=rotate(.043*sin(.36*time))*pos.xy;
  `,
  backdrop: `
  vec2 q=p*vec2(1.+p.y*p.y*.21,1.+p.x*p.x*.115);
  float field=glow(p*vec2(.54,1.),4.);
  vec3 bg=vec3(.012,.043,.035)+vec3(.01,.159,.084)*field;
  float grid=max(softStripe(q.x*11.,.012),softStripe(q.y*11.,.012));
  float crosses=softStripe(q.x*11.,.015)*softStripe(q.y*11.,.12)+softStripe(q.y*11.,.015)*softStripe(q.x*11.,.12);
  vec2 center=q-vec2(0.,.091);
  float ring=length(center);
  float ticks=softStripe(atan(center.y,center.x)*28.6479,.127);
  float edge=line(ring-.247,.009)*ticks+line(ring-.211,.00078);
  float cursor=1.4*(progress-.5);
  float sweep=exp(-abs(q.x-cursor)*31.);
  float phosphor=softStripe(gl_FragCoord.y*.277,.281);
  return bg+vec3(.09,.7,.336)*(.097*grid+.24*crosses+.19*edge+.059*sweep+.27*line(q.x-cursor,.0008)+.031*phosphor)*field;
  `,
  surface: `
  if(part==2) return base+vec3(.4,.0,.17)*square(cos(time*2.-local.x));
  vec2 cell=(local.xz+vec2(0.,time*1.431))*vec2(2.13,2.2);
  float wires=max(softStripe(cell.x,.018),softStripe(cell.y,.024));
  float intersect=softStripe(cell.x,.045)*softStripe(cell.y,.047);
  float pulse=.57+.4*sin(1.6*local.z+time*3.16);
  vec3 green=base*(.44+.452*smoothstep(-1.4,.9,world.y));
  vec3 fill=vec3(.012,.049,.042)+green*(.12+.11*pulse+.037*n.x);
  float scan=1.-.15*softStripe(gl_FragCoord.y*.27,.28);
  float fog=smoothstep(8.,26.,world.z);
  return mix(fill+green*(wires+intersect*.61)*scan,vec3(.017,.179,.111),fog);
  `,
};
