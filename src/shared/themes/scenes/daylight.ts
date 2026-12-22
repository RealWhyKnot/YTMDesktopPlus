import { random, type Point } from "./mesh";
import type { Scene } from "./scene";

export const daylight: Scene = {
  lens: 1.06,
  horizon: 0.428,
  build(mesh, lights) {
    const plaster = 0xf4eac7;
    const frame = 0xa38356;
    mesh.part(1);
    mesh.box([0, -2.38, 6.08], [41, 2.032, 1.42], plaster);
    mesh.box([0, -1.373, 6.03], [41, 0.127, 1.56], 0xfffada);
    for (let bay = -2; bay <= 2; bay++) {
      const cx = bay * 4.57;
      mesh.box([cx + 2.285, 0.603, 6.93], [0.51, 7, 0.714], plaster);
      for (const side of [-1, 1]) {
        const xx = cx + side * 2.034;
        mesh.box([xx, 0.064, 6.66], [0.173, 3.244, 0.252], 0xfff7d7);
        mesh.box([xx, 1.156, 6.66], [0.282, 0.154, 0.417], 0xfff7dc);
        mesh.box([xx, -1.216, 6.702], [0.279, 0.254, 0.406], 0xe9e5c6);
        mesh.box([cx + side * 0.974, -0.14, 7.065], [0.042, 2.77, 0.036], frame);
      }
      mesh.box([cx, 1.191, 7.04], [4.121, 0.052, 0.041], frame);
      mesh.box([cx, 0.036, 7.052], [4.121, 0.039, 0.041], frame);
      const arch = (angle: number, radius: number, depth: number): Point => [cx + Math.cos(angle) * radius, 1.172 + Math.sin(angle) * radius, depth];
      for (let idx = 0; idx < 32; idx++) {
        const alpha = (Math.PI * idx) / 32;
        const beta = (Math.PI * (idx + 1)) / 32;
        const left = arch(alpha, 1.963, 6.52);
        const right = arch(beta, 1.963, 6.52);
        mesh.quad(left, right, arch(beta, 2.12, 6.52), arch(alpha, 2.12, 6.52), 0xf8eccd);
        mesh.quad(left, right, arch(beta, 1.963, 7.38), arch(alpha, 1.963, 7.38), 0xe8dbbd);
        mesh.quad(arch(alpha, 2.065, 6.61), arch(beta, 2.065, 6.61), [right[0] * 1.013, 5.6, 6.61], [left[0] * 1.013, 5.6, 6.61], plaster);
        if (idx % 4 === 0) mesh.beam([cx, 1.18, 7.07], arch(alpha, 2, 7.07), 0.019, frame, 0.019, 5);
      }
      mesh.sphere([cx, 1.18, 7], [0.145, 0.145, 0.077], frame, 12);
    }
    for (let index = 0; index < 7; index++) {
      const side = index % 2 === 0 ? -1 : 1;
      const cx = side * (index < 2 ? 1.392 : 2.041 + random(index) * 1.206);
      const depth = index < 2 ? 5.879 : 4.517 - random(index + 0.21) * 0.948;
      const bottom = index < 2 ? -1.309 : -2.453;
      const radius = index < 2 ? 0.402 : 0.565;
      mesh.part(2);
      mesh.beam([cx, bottom, depth], [cx, bottom + 0.573, depth], radius * 0.721, index ? 0xd47a46 : 0xfff8dc, radius, 32);
      mesh.beam([cx, bottom + 0.507, depth], [cx, bottom + 0.62, depth], radius * 1.038, index ? 0xda854f : 0xfbfae7, radius * 1.042, 32);
      mesh.beam([cx, bottom + 0.617, depth], [cx, bottom + 0.626, depth], radius * 0.94, 0x41291b, radius * 0.94, 28);
      for (let stem = 0; stem < 5; stem++) {
        const seed = index * 47 + stem;
        const height = (0.937 + 1.375 * random(seed)) * (index < 2 ? 0.774 : 1.653);
        const width = (random(seed + 0.43) - 0.545) * 1.14;
        const branch = (vv: number): Point => [cx + width * vv * vv, bottom + 0.622 + height * vv, depth + 0.43 * Math.sin(seed) * vv];
        mesh.part(3);
        for (let leaf = 1; leaf <= 7; leaf++) {
          const tip = branch(leaf / 7);
          mesh.part(3);
          mesh.beam(branch((leaf - 1) / 7), tip, 0.021 - (0.012 * leaf) / 7, 0x537133, 0.016 - (0.012 * leaf) / 7, 4);
          const scale = 0.357 + 0.346 * random(seed + leaf * 0.312);
          mesh.part(4 + (leaf % 2), ...tip);
          mesh.surface(
            4,
            7,
            (uu, vv) => {
              const edge = (uu - 0.5) * 2;
              const span = Math.sin(vv * Math.PI) ** 0.74;
              return [vv * scale, 0.124 * span - edge * edge * span * 0.074 - vv * vv * 0.233, edge * span * scale * 0.344];
            },
            (leaf + stem) % 3 === 0 ? 0x71a436 : (leaf + stem) % 3 === 1 ? 0x29714a : 0x458431
          );
        }
      }
    }
    for (let mote = 0; mote < 173; mote++) {
      lights.part(6, mote);
      lights.sprite(
        [(random(mote) - 0.5) * 7.63, random(mote + 0.32) * 6, 1.42 + random(mote + 0.73) * 3.41],
        0.02 + random(mote + 0.94) * 0.056,
        0xffec95,
        0.281
      );
    }
  },
  motion: `
    if(part==4||part==5) {
      float seed=dot(key,vec3(12.17,1.497,5.64));
      pos.yz=rotate(.873+sin(seed)*.661)*pos.yz;
      pos.xy=rotate(.492+.69*sin(seed*2.1)+.231*sin(time*1.62+seed))*pos.xy;
      pos.xz=rotate((part==4?0.:PI)+1.358*cos(seed)+.18*sin(.78*time))*pos.xz;
      pos+=key;
    }
    if(part==6) {
      pos.x+=.137*sin(time*.73+key.x);
      pos.y=mod(pos.y+.13*time,6.)-3.;
    }
    pos.x-=.273*sin(.434*time)+.338*(progress-.5);
    pos.y+=.093*cos(.49*time);
  `,
  backdrop: `
    vec2 sun=p-vec2(-.096+.173*progress,.199);
    vec3 sky=mix(vec3(1.,.96,.716),vec3(.527,.798,.872),sat(p.y*2.04));
    float clouds=smoothstep(.459,.69,cloud(p*vec2(5.,12.)+vec2(.048*time,.72)));
    sky=mix(sky,vec3(1.,1.,.97),clouds);
    for(int hill=0;hill<5;hill++){
      float layer=float(hill);
      float crest=cloud(vec2(p.x*7.41,layer*18.3))*.181+.062-.064*layer;
      vec3 hue=mix(vec3(.807,.856,.597),vec3(.189,.501,.273),layer*.23);
      sky=mix(sky,hue+.066*cloud(p*102.),1.-smoothstep(crest-.012,crest+.009,p.y));
    }
    return sky+vec3(1.,.798,.435)*(.93*glow(sun,38.)+disc(sun,.061));
  `,
  surface: `
    vec2 sun=p-vec2(-.096+.173*progress,.199);
    vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
    vec3 light=normalize(vec3(-.65,.74,.267));
    float sunlit=.384+.514*sat(dot(n,light)+.16);
    float shadow=cloud(local.xy*1.77+local.zz*.4+vec2(.079*time,.04*sin(time)));
    float mottling=smoothstep(.354,.541,shadow);
    vec3 color=base;
    if(part==1){
      float bar=1.-smoothstep(.004,.047,abs(fract((local.x+local.z*.896+local.y*.473)*.571)-.5));
      color*=mix(vec3(.58,.687,.619),vec3(1.,.991,.897),.511+.319*mottling+.203*n.y-.297*bar);
      color+=.03*noise(local.xy*62.);
      if(n.y>.7) {
        vec2 foot=vec2(abs(local.x)-1.392,local.z-5.879);
        color*=1.-.279*glow(foot,4.)-.257*glow(foot,16.);
      }
    }else if(part>=4){
      float rib=line(local.z,.005);
      float vein=softStripe((local.x-abs(local.z)*.72)*17.,.046);
      float through=max(0.,abs(dot(normal,light)));
      color*=.38+.557*through+.221*mottling;
      color+=vec3(.457,.44,.049)*(.292*rib+.194*vein+.46*through*mottling);
    }else{
      color*=.55+.53*sunlit+.145*mottling;
    }
    return color+vec3(1.,.821,.527)*(.304*glow(sun,8.)+.713*glow(sun,53.));
  `,
};
