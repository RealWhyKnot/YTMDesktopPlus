import { random } from "./mesh";
import type { Scene } from "./scene";

export const pitch: Scene = {
  lens: 1.17,
  horizon: 0.478,
  build(mesh, lights) {
    mesh.part(1);
    mesh.sphere([0, 0, 0], [2.067, 2.067, 2.067], 0x29405a, 104);
    for (let band = 0; band < 3; band++) {
      mesh.part(2, band);
      mesh.surface(
        154,
        1,
        (uu, vv) => {
          const radius = 2.53 + band * 0.397 + vv * (band === 1 ? 0.36 : 0.237);
          return [Math.cos(uu * 2 * Math.PI) * radius, Math.sin(uu * 2 * Math.PI) * radius, 0];
        },
        0x8fbbd9
      );
    }
    for (let moon = 0; moon < 2; moon++) {
      const size = moon ? 0.138 : 0.34;
      mesh.part(3, moon);
      mesh.sphere([0, 0, 0], [size, size, size], 0xd4d6df, 26);
    }
    for (let mote = 0; mote < 174; mote++) {
      lights.part(4, mote);
      const angle = random(mote) * Math.PI * 2;
      const radius = 2.25 + random(mote + 0.45) * 2.22;
      lights.sprite([radius * Math.cos(angle), radius * Math.sin(angle), 0], 0.06 + 0.052 * random(mote + 0.9), 0x9fcef9, 0.65);
    }
  },
  motion: `
  mat2 spin=rotate(.147*time+.43*progress);
  if(part==1){
    pos.xz=spin*pos.xz;
    n.xz=spin*n.xz;
  }else{
    if(part==3){
      float t=time*(.286-.126*key.x)+key.x*PI+.92;
      pos+=vec3(cos(t),sin(t),.13)*(3.92+key.x*.513);
    }
    if(part==4)pos.xy=spin*pos.xy;
    mat2 tilt=rotate(1.28+.172*sin(time*.213));
    mat2 roll=rotate(.276+.107*sin(time*.174));
    pos.yz=tilt*pos.yz;
    pos.xy=roll*pos.xy;
    if(pass==1 && part!=3){
      n.yz=tilt*n.yz;
      n.xy=roll*n.xy;
    }
  }
  pos.z+=8.74;
  `,
  backdrop: `
  vec2 sun=p-vec2(-.234,.149);
  vec3 sky=vec3(.012,.023,.044)*glow(p,2.);
  sky+=vec3(.56,.72,1.)*(stars(p+vec2(.001*time,.0),32.)+.36*stars(p,88.));
  sky+=vec3(.046,.189,.39)*exp(-abs(length(p)-.2836)*34.);
  sky+=vec3(.54,.71,.93)*glow(sun,63.);
  sky+=vec3(.82,.911,1.)*glow(sun*vec2(.35,5.),87.);
  return sky;
  `,
  surface: `
    vec3 light=normalize(vec3(-.81,.59,1.24));
    float sunlight=dot(n,light);
    float rim=pow(1.-sat(dot(n,eye)),2.7);
    if(part==2){
      float radius=length(local);
      float grain=noise(vec2(radius*128.,.3));
      float dust=.42*softStripe(radius*53.,.195)+grain*.93;
      float shadow=smoothstep(1.9,2.17,length(cross(world-vec3(0.,0.,8.74),light)));
      float bright=key.x==1.?1.:.44;
      return base*bright*(.049+(.5*shadow+.34)*dust)*(.476+.7*sat(-local.x*.5));
    }
    vec2 uv=vec2(atan(local.z,local.x),asin(clamp(local.y/length(local),-1.,1.)));
    float geology=cloud(uv*5.);
    if(part==3) return base*(.025+.77*sat(sunlight+.096)*(.55+geology))+.176*rim;
    float land=smoothstep(.464,.56,geology);
    float storm=cloud(uv*vec2(6.2,13.4)+vec2(time*.043,0.));
    float city=smoothstep(.75,.968,hash(floor(uv*119.)))*land*smoothstep(.396,.62,noise(uv*18.));
    float band=1.-smoothstep(-.37,.14,sunlight);
    vec3 night=vec3(.006,.015,.032)+vec3(.046,.097,.16)*(storm*.66+land*.192);
    night+=vec3(1.,.62,.293)*city*.694;
    vec3 day=vec3(.13,.334,.596)+vec3(.62,.731,.883)*smoothstep(.396,.69,storm);
    vec3 color=mix(day,night,band);
    color+=rim*vec3(.18,.472,.968)*(.42+sat(sunlight+.72));
    color+=pow(rim,3.)*vec3(.6,.8,.95);
    return color;
  `,
};
