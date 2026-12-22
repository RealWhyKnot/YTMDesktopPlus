import { random, TURN } from "./mesh";
import type { Scene } from "./scene";

export const abyss: Scene = {
  lens: 1.165,
  horizon: 0.491,
  build(mesh, lights) {
    const centers = [
      [0, 0.319, 5.73],
      [-3.61, 1.331, 9.1],
      [3.63, 0.128, 9.84],
      [6.11, 3.16, 13.22],
      [-7.512, -1.373, 12.5],
    ];
    for (const [index, center] of centers.entries()) {
      const [xx = 0, yy = 0, zz = 0] = center;
      const color = index % 2 ? 0x6ea6ff : 0x25e1dd;
      mesh.part(1, xx, yy, zz);
      mesh.surface(
        72,
        21,
        (uu, vv) => {
          const angle = uu * TURN;
          const theta = vv * 1.72;
          const span = Math.sin(theta) * (0.898 + 0.053 * Math.cos(angle * 11) * vv * vv);
          return [span * Math.cos(angle), 0.68 * Math.cos(theta) + 0.071 * Math.sin(angle * 11) * vv ** 5, span * Math.sin(angle)];
        },
        color
      );
      for (let arm = 0; arm < 23; arm++) {
        const angle = (TURN * arm) / 23;
        const span = 0.29 + 0.53 * random(arm + index * 0.2);
        const length = 0.931 + 1.83 * random(arm * 1.45 + index);
        const width = arm % 4 === 0 ? 0.071 : 0.009;
        mesh.part(arm % 4 === 0 ? 3 : 2, xx, yy, zz);
        mesh.surface(
          1,
          38,
          (uu, vv) => {
            const curl = Math.sin(angle + vv * 17.3) * vv * 0.22;
            const ribbon = width * (2 * uu - 1) * (1 - vv ** 2);
            return [span * Math.cos(angle) + curl + ribbon, -length * vv, span * Math.sin(angle) + 0.14 * Math.cos(angle + vv * 25.64) + ribbon];
          },
          color
        );
      }
      lights.part(4, xx, yy, zz);
      lights.sprite([0, 0.223, -0.893], 3.41, color, 0.151);
      lights.sprite([0, -0.123, -0.812], 1.713, 0x68edff, 0.431, 3.4);
    }
    for (let index = 0; index < 68; index++) {
      mesh.part(5, index, random(index + 3.7));
      const tint = index % 4 === 0 ? 0x60a9a0 : 0x185766;
      mesh.sphere([0, 0, 0], [0.223, 0.062, 0.042], tint, 8);
      mesh.triangle([0.13, 0, 0], [0.307, 0.093, 0], [0.307, -0.093, 0], tint);
    }
    for (let mote = 0; mote < 483; mote++) {
      lights.part(6, mote, random(mote + 0.88));
      const depth = 2 + random(mote + 6) * 9;
      lights.sprite(
        [(random(mote) - 0.5) * depth * 2.39, random(mote + 0.27) * 12, depth],
        0.027 + random(mote + 0.13) * 0.102,
        0x76eadb,
        0.119 + 0.425 * random(mote + 0.4)
      );
    }
  },
  shared: `
  float breathe(float t){return .61*sin(t)+.39*sin(2.*t+.4);}`,
  motion: `
  float t=time*1.63+key.x*2.;
  if(part<=4){
    float pulse=breathe(t);
    float fall=max(0.,-pos.y);
    pos.xz*=.923+.116*pulse;
    pos.y*=1.-pulse*.121;
    pos.x+=fall*(.081*sin(t+fall*3.7+pos.z*2.)+.128*sin(time*.732+fall));
    pos.z+=fall*.073*cos(t+fall*2.+pos.x*3.);
    pos.xy=rotate(.167*sin(t*.39+key.x)+.124)*pos.xy;
    pos+=key+vec3(.42*sin(.47*time+key.x)+progress-.5,.214*sin(.576*time+key.x)-.097*pulse,0.);
  } else if(part==5){
    pos.z+=8.17+key.y*3.2;
    pos.x+=mod(key.x*.77-time*1.249,32.)-16.;
    pos.y+=.521*sin(pos.x*.61+.417*time)+.2*sin(time*2.3+key.x)+key.y*1.26-1.67;
    pos.z+=.67*sin(time*.529+key.x)+.052*sin(time*8.)*vertex.x;
  }else{
    pos.y=mod(pos.y+time*(.118+.178*key.y),12.)-6.;
    pos.x+=.36*sin(time*.413+key.x);
  }`,
  backdrop: `
  float depth=sat(p.y+.56);
  vec3 sea=mix(vec3(.003,.022,.068),vec3(.012,.336,.379),depth*depth);
  float direction=(p.x-.239)/(1.06-p.y);
  float rays=.54*noise(vec2(11.*direction,time*.22))+.33*noise(vec2(47.*direction,.24*time));
  sea+=vec3(.115,.645,.637)*square(depth)*rays*exp(-abs(direction)*1.33);
  vec2 waves=p*vec2(7.,31.)+vec2(time*.168,time*.13);
  sea+=vec3(.27,.59,.651)*smoothstep(.34,.56,p.y)*pow(sat(1.-abs(cloud(waves)-.58)*6.),3.);
  for(int layer=0;layer<3;layer++){
    float hz=float(layer);
    float ridge=-.56+.233*cloud(vec2(p.x*8.+hz*4.,hz))+.125*abs(p.x)-.08*hz;
    sea=mix(sea,vec3(.006,.048,.095)*(.926-hz*.32),1.-smoothstep(ridge-.003,ridge,p.y));
  }
  return sea;`,
  surface: `
    if(part==5) return base*(.226+.39*n.y+.18*abs(n.x))+.058;
    float angle=atan(local.z,local.x);
    float rim=pow(1.-abs(dot(n,eye)),2.);
    float top=smoothstep(-.16,.59,local.y);
    float rib=pow(.5+.5*cos(angle*11.+sin(7.*local.y)),6.);
    vec3 color=base*(.213+.296*top+.383*rim+.088*rib);
    if(part==1){
      float edge=exp(-abs(local.y+.086)*18.);
      float vein=softStripe(angle*3.501+local.y*.66,.039);
      color+=vec3(.52,.87,.97)*(.132*vein+rim*.68+edge*.636+.34*top*top);
      color+=vec3(.41,.11,.35)*glow(local.xy,7.);
      color+=smoothstep(.866,.959,hash(floor(local.xy*38.)))*.233;
    }else if(part==2){
      color+=base*.471;
    }else{
      color+=vec3(.231,.164,.319)*square(cos(18.*local.y+angle));
    }
    color*=smoothstep(-2.64,-.47,local.y);
    return mix(color,vec3(.009,.129,.178),smoothstep(4.,15.,world.z)*.754);
  `,
};
