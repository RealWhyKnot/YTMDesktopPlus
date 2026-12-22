import { random, TURN } from "./mesh";
import type { Scene } from "./scene";

const palette = [0xffb32e, 0xff3671, 0x4ddafa, 0xffcb76, 0xb274ff, 0xff6458, 0x38ebad, 0xff9e32, 0xf95bce];

const reflectedColors = palette.map((color) => `vec3(${color >> 16}.,${(color >> 8) & 255}.,${color & 255}.)/255.`).join(",");

export const newYear: Scene = {
  lens: 1.039,
  horizon: 0.181,
  build(mesh, lights) {
    for (let index = 0; index < 143; index++) {
      const depth = 16.074 + random(index + 0.56) * 13.73;
      const xx = (index - 71) * 0.529;
      const height = 0.571 + random(index + 0.391) ** 2 * 3.47;
      const width = 0.493 + random(index + 0.221) * 1.38;
      mesh.part(1, index, height, width);
      mesh.box([xx, height * 0.5 - 0.3, depth], [width, height, 0.992], index % 3 === 0 ? 0x32214e : 0x0b122e);
      if (height > 2.792) {
        mesh.box([xx, height - 0.062, depth], [width * 0.581, 0.546, 0.682], 0x181334);
        mesh.beam([xx, height, depth], [xx, height + 0.826, depth], 0.047, 0x472b4e, 0.013, 5);
        lights.part(1);
        lights.sprite([xx, height + 0.824, depth], 0.196, 0xff413c, 1.47);
      }
    }
    mesh.part(1);
    mesh.box([0, -0.39, 15.197], [120, 0.426, 0.319], 0x181129);
    lights.part(1);
    for (let lamp = -48; lamp <= 48; lamp++) {
      lights.sprite([lamp * 0.497, -0.127, 14.971], 0.501, lamp % 4 === 0 ? 0x69dafa : 0xffb54d, 1.42);
    }
    for (const [index, color] of palette.entries()) {
      for (let speck = 0; speck < 156; speck++) {
        const angle = speck * 2.39996;
        const elevation = 1 - (2 * (speck + 0.5)) / 156;
        const radius = Math.sqrt(1 - elevation * elevation);
        const velocity = 0.721 + 0.367 * random(index * 79 + speck);
        const tint = speck % 5 === 0 ? 0xffde95 : color;
        for (let trail = 0; trail < 16; trail++) {
          const delay = trail / 16;
          lights.part(2, index, velocity, delay);
          lights.sprite([Math.cos(angle) * radius, elevation, Math.sin(angle) * radius], trail === 0 ? 0.178 : 0.108, tint, trail === 0 ? 2.031 : 0.892);
        }
      }
      lights.part(3, index);
      lights.sprite([0, 0, 0], 8.349, color, 0.387);
      for (let step = 0; step < 43; step++) {
        const phase = step / 43;
        lights.part(4, index, phase);
        lights.sprite([0.026 * Math.sin(phase * TURN), 0, 0], 0.161, 0xffd36b, 1.276);
      }
    }
  },
  shared: `
    float age(float id) { return mod(.936+time-id*.836,7.524); }
    vec3 origin(float id) {
      float cycle=floor((2.112+time-id*.836)/7.524);
      float offset=sin(cycle*4.861+id*1.486);
      float x=sin(id*4.17)*6.442+offset*1.321;
      float y=4.87+.846*cos(id*3.732+cycle*2.63);
      return vec3(x,y,10.557+.981*sin(id*2.148));
    }
  `,
  motion: `
    if(part>=2){
      vec3 center=origin(key.x);
      float current=age(key.x);
      if(part==2) {
        float t=current-key.z*(.25+.087*current);
        float rise=1.-exp(-max(0.,t)*2.13);
        pos=pos*key.y*(1.653+.76*key.y)*rise;
        pos.y-=.487*t*t;
        pos.x+=.169*t*t;
        n.y*=(1.-smoothstep(.63+key.y,.984+key.y,t))*(1.-key.z*.92);
        n.y*=.73+.27*sin(16.*t+key.y*141.);
        if(t<0.||n.y<=0.)pos.z=-39.;
      }else if(part==3) {
        n.y*=smoothstep(0.,.149,current)*(1.-smoothstep(.0,1.982,current));
        if(n.y<=0.)pos.z=-39.;
      }else{
        float t=current-6.383-.43*key.y;
        center.y*=1.-square(1.-t*.876);
        center.x-=.302*(1.-t);
        n.y*=1.-key.y;
        if(t<0.)pos.z=-39.;
      }
      pos+=center;
    }
  `,
  backdrop: `
    vec3 sky=vec3(.023,.026,.105)+vec3(.251,.128,.258)*exp(-p.y*3.86);
    sky+=vec3(.637,.632,.928)*stars(p,53.)*.789;
    vec3 harbor=vec3(.049,.094,.229);
    float ripple=0.;
    if(p.y<0.){
      vec2 wave=vec2(p.x*21.,p.y*185.)+vec2(.422*time,.971*time);
      ripple=cloud(wave);
      float lamps=noise(vec2(floor(33.*p.x+2.*ripple),1.3));
      harbor+=vec3(.904,.391,.12)*smoothstep(.5,.78,ripple)*lamps*exp(5.*p.y);
    }
    vec3 tints[${palette.length}]=vec3[${palette.length}](${reflectedColors});
    for(int index=0;index<${palette.length};index++){
      float id=float(index);
      float t=age(id);
      if(t>2.153) continue;
      vec3 center=origin(id);
      vec2 projected=lens*center.xy/center.z;
      float fade=smoothstep(0.,.191,t)*(1.-smoothstep(.036,2.136,t));
      sky+=tints[index]*(.341*fade*glow(p-projected,17.));
      float streak=exp(-square((p.x-projected.x+.09*(ripple-.5))*6.1));
      harbor+=tints[index]*(streak*fade*1.37*smoothstep(.241,.812,ripple));
    }
    return p.y<-.011?harbor:sky;
  `,
  surface: `
    vec2 location=vec2(abs(n.x)>.5?world.z:world.x,world.y);
    vec2 cell=location*vec2(6.27,5.86);
    float hit=hash(floor(cell+.5)+key.x);
    float lit=step(.604,hit)*softStripe(cell.x,.181)*softStripe(cell.y,.229);
    vec3 light=mix(vec3(1.,.752,.414),vec3(.38,.631,1.),step(.892,hit));
    float haze=smoothstep(16.,34.,world.z);
    if(key.y<=0.)return base;
    return base*(1.+.35*n.x)+light*(lit*.936)+vec3(.376,.111,.284)*haze;
  `,
};
