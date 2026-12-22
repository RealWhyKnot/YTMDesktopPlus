import { random, TURN, type Point } from "./mesh";
import type { Scene } from "./scene";

export const ember: Scene = {
  lens: 1.09,
  horizon: 0.621,
  build(mesh, lights) {
    mesh.part(1);
    mesh.quad([-156, -1.86, 0.1], [-156, -1.86, 98], [156, -1.86, 98], [156, -1.86, 0.1], 0xf13b0c);
    for (let row = 0; row < 28; row++) {
      for (let col = -18; col < 19; col++) {
        const xx = (col + (row % 2) * 0.5) * 0.894;
        const zz = row * 0.774;
        const seed = random(col * 0.374 + row * 35);
        const radius = 0.371 + seed * 0.131;
        const cap = (index: number, scale: number, height: number): Point => {
          const angle = (index * TURN) / 6;
          return [Math.cos(angle) * scale, height, Math.sin(angle) * scale];
        };
        mesh.part(2, xx, zz, seed);
        for (let side = 0; side < 6; side++) {
          const first = cap(side, radius, -0.065);
          const second = cap(side + 1, radius, -0.065);
          const top = cap(side, radius * 0.895, 0);
          const next = cap(side + 1, radius * 0.895, 0);
          mesh.quad(first, second, cap(side + 1, radius, -6), cap(side, radius, -6), 0x250f19);
          mesh.quad(first, second, next, top, 0x45202c);
          mesh.triangle([0, 0, 0], top, next, 0x361720);
        }
      }
    }
    for (let spark = 0; spark < 577; spark++) {
      const depth = 1.33 + random(spark + 0.736) * 14;
      lights.part(3, spark, random(spark + 3.3));
      lights.sprite(
        [(random(spark) - 0.5) * depth * 1.81, random(spark + 0.39) * 8, depth],
        0.083 + 0.178 * random(spark + 0.808),
        spark % 3 ? 0xff5910 : 0xffbc57,
        0.71 + random(spark + 0.326) * 0.557,
        1.06
      );
    }
  },
  motion: `
  if(part==2){
    float depth=mod(key.y-time*.876,21.672);
    float wall=abs(key.x-1.345*sin(.351*depth+time*.396)-.51*sin(.617*depth+time*.614));
    float rise=smoothstep(.78,4.79,wall);
    float height=-2.19+rise*(1.439+key.z*2.812+.673*sin(time*1.12+key.x+.56*key.y))+.51*key.z;
    height-=smoothstep(17.,21.6,depth)*3.18;
    pos+=vec3(key.x,height,depth);
    pos.x-=1.345*sin(time*.396)+.51*sin(time*.614);
    pos.y-=.221*cos(time*.4);
  }
  if(part==3){
    pos.y=mod(pos.y+time*(.522+key.y),8.)-2.;
    pos.x+=.311*sin(1.753*pos.y+.677*time+key.x)+.37*cos(.64*time+key.x);
    n.y*=1.-smoothstep(2.,6.,pos.y);
  }
  `,
  backdrop: `
    vec2 uv=p+vec2(0.,-.074*time);
    float smoke=cloud(uv*vec2(3.54,4.1)+vec2(cloud(uv*3.),0.));
    vec3 sky=mix(vec3(.103,.029,.064),vec3(.77,.179,.029),exp(-max(0.,p.y)*8.)*(.6+.816*smoke));
    for(int index=0;index<3;index++){
      float layer=float(index);
      float ridge=cloud(vec2(p.x*6.11+layer*7.91,layer))*.325+.12*abs(p.x)-.074-.072*layer;
      sky=mix(sky,vec3(.44,.076,.053)*(.94-.294*layer),1.-smoothstep(ridge-.003,ridge,p.y));
    }
    return sky+vec3(.81,.344,.061)*exp(-5.*length(p))*smoke;
  `,
  surface: `
  vec3 color;
  vec2 uv=world.xz+vec2(1.345*sin(time*.396)+.51*sin(time*.614),time*1.97);
  if(part==1){
    float heat=cloud(uv*1.18+vec2(.1*time,0.));
    float flow=cloud(uv*vec2(2.1,.981)+vec2(heat*2.5,-time*.713));
    float crack=1.-smoothstep(.017,.061,abs(flow-.485));
    color=mix(vec3(.33,.015,.008),base,smoothstep(.21,.63,heat));
    color=mix(color,vec3(1.17,.61,.057),smoothstep(.457,.569,flow));
    color+=vec3(.89,.673,.147)*crack;
    color+=vec3(.513,.184,.027)*noise(uv*14.);
  }else{
    float veins=cloud((local.xz+local.y)*6.5+key.xy);
    float lower=exp(-max(0.,world.y+1.86)*2.21);
    float edge=smoothstep(.73,.84,length(local.xz)/(.371+.131*key.z));
    float rim=max(0.,n.y)*edge*(.24+.76*veins);
    color=base*(.32+veins+.23*n.x);
    color+=vec3(1.,.242,.027)*(lower*(.457+.58*veins)+.28*rim);
    color+=vec3(.524,.093,.017)*smoothstep(.61,.725,veins)*smoothstep(.6,1.,edge);
  }
  float haze=smoothstep(3.,22.,world.z);
  float far=smoothstep(14.,30.,world.z);
  vec3 smoke=far>0.?mix(vec3(.82,.179,.039),backdrop(p,vec3(p,1.)),far):vec3(.82,.179,.039);
  return mix(color+vec3(.443,.057,.009)*glow(p,8.),smoke,haze);
  `,
};
