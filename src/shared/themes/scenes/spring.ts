import { type Mesh, type Point, random, TURN } from "./mesh";
import type { Scene } from "./scene";

function windmill(mesh: Mesh) {
  const brown = 0x733927;
  mesh.part(2);
  mesh.beam([0, -1.198, 0], [0, 1.423, 0], 1.083, 0xffebba, 0.657, 36);
  mesh.beam([0, 1.41, 0], [0, 2.336, 0], 0.939, 0xb83927, 0, 32);
  mesh.beam([0, 1.293, 0], [0, 1.428, 0], 0.907, brown, 0.912, 32);
  mesh.beam([0, -0.144, 0], [0, -0.071, 0], 1.183, brown, 1.183, 36);
  mesh.beam([0, 1.32, 0.07], [0, 1.32, -1.24], 0.104, brown, 0.112, 12);
  mesh.box([0, -0.836, -1.007], [0.424, 0.877, 0.148], brown);
  mesh.beam([0, -0.417, -1.09], [0, -0.417, -0.982], 0.21, brown, 0.217, 16);
  mesh.box([0.063, 0.328, -0.844], [0.267, 0.421, 0.173], 0x213b38);
  mesh.box([0.063, 0.328, -0.947], [0.278, 0.033, 0.03], 0xfff4db);
  mesh.box([0.063, 0.328, -0.947], [0.031, 0.441, 0.032], 0xfff4db);
  for (let post = 0; post < 24; post++) {
    const railing = (angle: number, yy: number): Point => [1.132 * Math.cos(angle), yy, 1.132 * Math.sin(angle)];
    const theta = (post * TURN) / 24;
    mesh.beam(railing(theta, -0.113), railing(theta, 0.184), 0.019, brown, 0.019, 4);
    mesh.beam(railing(theta, 0.18), railing(theta + TURN / 24, 0.18), 0.025, brown, 0.025, 4);
  }
  for (let sail = 0; sail < 4; sail++) {
    mesh.part(3, sail);
    mesh.box([0, 1.118, 0], [0.071, 2.236, 0.083], brown);
    mesh.box([0.407, 1.391, 0.006], [0.035, 1.675, 0.042], brown);
    mesh.surface(5, 7, (uu, vv) => [uu * 0.412, 0.565 + vv * 1.673, 0.047 + 0.066 * Math.sin(Math.PI * uu) + vv * uu * 0.056], 0xfffae2);
    for (let rib = 0; rib < 11; rib++) mesh.box([0.209, 0.57 + rib * 0.165, 0], [0.468, 0.029, 0.041], brown);
  }
  mesh.part(2);
  mesh.beam([0, 1.32, -1.452], [0, 1.32, -1.127], 0.102, 0xb42d18, 0.195, 16);
}

export const spring: Scene = {
  lens: 1.058,
  horizon: 0.379,
  build(mesh) {
    windmill(mesh);
    mesh.part(1);
    mesh.surface(87, 37, (uu, vv) => [(uu - 0.5) * 39, -1.009, 1.49 + vv * 33.9], 0x90c836);
    for (let index = 0; index < 934; index++) {
      const depth = 2.06 + random(index + 0.67) * 8.59;
      const xx = (random(index + 0.12) - 0.5) * depth * 2.25;
      if (Math.abs(xx) < 1.16 && depth > 7.4) continue;
      const height = 0.134 + 0.418 * random(index + 0.45);
      mesh.part(4, index, height);
      mesh.quad([xx - 0.007, -1.12, depth], [xx + 0.007, -1.12, depth], [xx + 0.006, height - 1.009, depth], [xx - 0.006, height - 1.009, depth], 0x518730);
      const size = 0.079;
      const tint = index % 5 < 2 ? 0xfffacf : index % 5 === 2 ? 0xffb91b : index % 5 === 3 ? 0xff6a57 : 0xffacc7;
      mesh.part(5, xx, height - 1.009, depth);
      mesh.quad(
        [xx - size, height - 1.009 - size, depth],
        [xx - size, height - 1.009 + size, depth],
        [xx + size, height - 1.009 + size, depth],
        [xx + size, height - 1.009 - size, depth],
        tint
      );
    }
    for (let index = 0; index < 23; index++) {
      mesh.part(6, index, random(index + 0.319));
      for (const side of [-1, 1]) {
        const color = index % 3 === 0 ? 0xff7b0f : 0xfff4aa;
        mesh.triangle([0, 0, 0.051], [0.103 * side, 0.01, 0.112], [0.079 * side, 0.017, -0.021], color);
        mesh.triangle([0, 0, 0.051], [0.079 * side, 0.017, -0.021], [0, 0, -0.091], color);
      }
    }
  },
  shared: `
  float meadow(vec2 q){
    float side=smoothstep(1.66,6.34,abs(q.x));
    return side*(.189*sin(q.x*1.37+q.y*.543)+.423*sin(q.x*.521+q.y*.729));
  }`,
  motion: `
    if(part==2||part==3){
      if(part==3){
        mat2 turn=rotate(.679*time+key.x*1.57079633+progress);
        pos.xy=turn*pos.xy;
        n.xy=turn*n.xy;
        pos+=vec3(0.,1.32,-1.289);
      }
      pos.xz=rotate(-.29)*pos.xz;
      n.xz=rotate(-.29)*n.xz;
      pos.z+=9.11;
    }else if(part==6){
      pos.y+=abs(pos.x)*sin(time*18.+key.x);
      pos.x+=4.3*sin(key.x*3.13+time*.288+key.y);
      pos.z+=4.242+key.y*4.59+.797*cos(time*.691+key.x);
      pos.y+=.429*sin(.863*time+key.x)+.133*cos(.228*time+key.x);
    }else{
      vec2 q=part==5?key.xz:vertex.xz;
      if(part==4||part==5){
        float h=part==5?key.y+1.009:max(0.,vertex.y+1.009);
        pos.x+=h*(.173*sin(q.x*1.73+q.y+time*2.)+.061*cos(time*3.));
      }
      pos.y+=meadow(q);
    }
    pos.x+=.36*sin(time*.347);
    pos.y+=.061*cos(.56*time);
  `,
  backdrop: `
    vec3 sky=mix(vec3(.989,.968,.712),vec3(.247,.737,.869),smoothstep(.0,.6,p.y));
    vec2 uv=p*vec2(4.7,11.31)+vec2(.069*time,0.);
    float billow=cloud(uv);
    sky=mix(sky,vec3(1.,.993,.897),smoothstep(.47,.633,billow));
    for(int row=0;row<4;row++){
      float idx=float(row);
      float edge=.136*cloud(vec2(p.x*6.8,idx*2.71))+.071-.053*idx;
      sky=mix(sky,mix(vec3(.529,.763,.667),vec3(.327,.694,.189),idx/3.),1.-smoothstep(edge-.003,edge,p.y));
    }
    vec2 sun=p-vec2(-.349,.32);
    return sky+vec3(.95,.721,.43)*(glow(sun,21.)*.61+disc(sun,.067));
  `,
  surface: `
    if(part==1){
      float patchwork=cloud(local.xz*1.368+vec2(.279*time,.13));
      float blade=noise(local.xz*29.13);
      vec2 q=local.xz-vec2(.336,9.11);
      float shadow=1.-.41*glow(q*vec2(.713,1.04),1.54);
      vec3 grass=mix(vec3(.189,.463,.151),vec3(.769,.856,.26),patchwork);
      return mix(grass*shadow*(.812+.287*blade),vec3(.776,.899,.537),smoothstep(8.,31.,world.z));
    }
    if(part==5){
      vec2 q=local.xy-key.xy;
      float petals=cos(8.*atan(q.y,q.x));
      float radius=length(q);
      float diameter=.029+.049*hash(key.xz);
      if(radius>diameter*(.744+.252*petals))discard;
      return mix(base,vec3(1.,.631,.013),disc(q,diameter*.257));
    }
    if(part==6)return base;
    float sun=sat(dot(n,normalize(vec3(-.76,.61,-.47))));
    float fleck=.071*noise(local.xy*78.);
    return base*(.628+.4*sun+fleck);
  `,
};
