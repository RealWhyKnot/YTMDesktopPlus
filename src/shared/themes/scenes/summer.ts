import { type Mesh, type Point, random } from "./mesh";
import type { Scene } from "./scene";

function yacht(mesh: Mesh) {
  const wood = 0xae511e;
  const hull = (uu: number, vv: number): Point => {
    const along = uu * 2 - 1;
    const beam = Math.sqrt(Math.max(0, 1 - along * along));
    const taper = 1 - vv ** 3;
    return [2.27 * along * (0.918 + 0.082 * taper), 0.373 - 0.834 * vv + 0.145 * along ** 2, 0.684 * beam * taper];
  };
  mesh.part(2);
  for (const direction of [-1, 1]) {
    mesh.surface(
      48,
      8,
      (uu, vv) => {
        const [xx, yy, zz] = hull(uu, vv);
        return [xx, yy, direction * zz];
      },
      0xfffbda
    );
    mesh.surface(
      48,
      1,
      (uu, vv) => {
        const [xx, yy, zz] = hull(uu, 0);
        return [xx, yy + 0.006, direction * zz * vv];
      },
      0xb37346
    );
    for (let index = 0; index < 13; index++) {
      const rim = (at: number, height: number): Point => {
        const [xx, yy, zz] = hull(at / 13, 0);
        return [xx, yy + height, zz * direction];
      };
      mesh.beam(rim(index, 0), rim(index, 0.258), 0.012, 0xe4e5df, 0.012, 5);
      mesh.beam(rim(index, 0.235), rim(index + 1, 0.235), 0.011, 0xe4e5df, 0.011, 5);
    }
  }
  mesh.box([-0.337, 0.466, 0], [1.584, 0.318, 0.879], 0xfffadd);
  mesh.box([-0.337, 0.643, 0], [1.669, 0.074, 0.943], wood);
  mesh.box([-0.336, 0.558, -0.442], [1.396, 0.089, 0.022], 0x1d455e);
  for (let post = -2; post <= 2; post++) mesh.box([-0.336 + post * 0.248, 0.56, -0.454], [0.054, 0.099, 0.03], 0xfff5cf);
  mesh.beam([0.127, 0.31, 0], [0.127, 4.978, 0], 0.045, 0x713c1d, 0.026, 9);
  mesh.beam([0.142, 1.011, 0], [-2.065, 0.884, 0], 0.034, wood, 0.026, 8);
  mesh.beam([0.127, 4.961, 0], [2.24, 0.511, 0], 0.012, 0x864d34, 0.012, 4);
  mesh.beam([0.127, 4.961, 0], [-2.18, 0.531, 0], 0.008, 0x864d34, 0.008, 4);
  mesh.part(3);
  mesh.surface(
    24,
    24,
    (uu, vv) => [0.073 - 2.035 * uu * (1 - vv), 1.027 + 3.751 * vv - 0.104 * uu * (1 - vv), -0.419 * Math.sin(Math.PI * uu) * (1 - vv)],
    0xfffadf
  );
  mesh.part(4);
  mesh.surface(
    20,
    24,
    (uu, vv) => [0.199 + 1.776 * uu * (1 - vv), 1.107 + 3.499 * vv - 0.241 * uu * (1 - vv), -0.361 * Math.sin(Math.PI * uu) * (1 - vv)],
    0xff943b
  );
  mesh.part(5);
  mesh.triangle([0.11, 4.943, 0], [0.11, 4.681, 0], [-0.583, 4.806, 0], 0xe63214);
}

export const summer: Scene = {
  lens: 1.089,
  horizon: 0.414,
  build(mesh) {
    yacht(mesh);
    mesh.part(1);
    mesh.surface(
      128,
      115,
      (uu, vv) => {
        const depth = 1.917 + vv * vv * 63.8;
        return [(uu - 0.5) * depth * 5, -1.131, depth];
      },
      0x007d8c
    );
    for (let gull = 0; gull < 14; gull++) {
      mesh.part(6, gull, random(gull + 0.381));
      for (const side of [-1, 1]) {
        mesh.triangle([0, 0, -0.051], [0, 0, 0.106], [side * 0.232, 0.113, 0], 0xfff8d1);
        mesh.triangle([0, 0, 0.106], [side * 0.232, 0.113, 0], [side * 0.438, 0.047, 0.012], 0xfff8d1);
      }
    }
  },
  shared: `
  float swell(vec2 q) {
    return .087*sin(q.x*1.91+q.y*1.067+time*2.)+.052*sin(q.y*3.133-time*1.836+q.x*.71);
  }
  float sail(){return .854*sin(time*.291)+.412*progress-.178;}
  `,
  motion: `
    if(part==1){
      pos.y+=swell(pos.xz);
    }else if(part==6){
      pos.y+=abs(pos.x)*.516*sin(5.*time+key.x);
      pos.x+=mod(key.x*2.47+key.y*2.14+time*(.817+key.y*.213),36.)-18.;
      pos.y+=1.881+key.y*2.771+.437*sin(.774*time+key.x);
      pos.z+=9.111+key.y*4.861;
    }else{
      if(part==3||part==4)pos.z*=.948+.129*sin(time*2.+pos.y);
      if(part==5)pos.z+=pos.x*.273*sin(9.*time);
      mat2 yaw=rotate(-.379-.174*cos(time*.391));
      mat2 roll=rotate(.049+.051*sin(time*1.691));
      mat2 pitch=rotate(.113*cos(time*.923));
      pos.xz=yaw*pos.xz;
      pos.xy=roll*pos.xy;
      pos.yz=pitch*pos.yz;
      n.xz=yaw*n.xz;
      n.xy=roll*n.xy;
      n.yz=pitch*n.yz;
      pos+=vec3(sail(),-1.142+.624*swell(vec2(sail(),8.811)),8.811);
    }
  `,
  backdrop: `
    vec3 sky=mix(vec3(1.,.829,.419),vec3(.294,.803,.96),smoothstep(.01,.58,p.y));
    float clouds=cloud(p*vec2(4.1,13.)+vec2(time*.048,.16));
    sky=mix(sky,vec3(1.,.991,.889),smoothstep(.504,.724,clouds)*smoothstep(.02,.21,p.y));
    vec2 sun=p-vec2(.298,.231);
    sky+=vec3(1.,.713,.361)*(.579*glow(sun,16.)+disc(sun,.089));
    for(int row=0;row<3;row++){
      float layer=float(row);
      float edge=(.173*cloud(vec2(p.x*9.,layer*1.88))+.011)*smoothstep(.169,.691,abs(p.x))-.029*layer;
      vec3 shade=mix(vec3(.617,.724,.612),vec3(.072,.491,.421),.47*layer);
      sky=mix(sky,shade,1.-smoothstep(edge-.003,edge,p.y));
    }
    return p.y<0.?vec3(.097,.612,.732):sky;
  `,
  surface: `
    if(part==1){
      vec2 uv=world.xz;
      float wave=swell(uv);
      float ripple=noise(uv*vec2(2.,6.2)+vec2(time*1.19,time*.674));
      float glint=cloud(uv*vec2(4.,10.)+vec2(wave*2.13,time*1.21));
      vec3 water=mix(vec3(.019,.423,.631),vec3(.083,.783,.799),sat(.604+wave*2.+.728*(ripple-.54)));
      vec2 gap=uv-vec2(sail(),8.811);
      float foam=exp(-square(1.7*(abs(gap.y-gap.x*.38)-.72)))*(1.-smoothstep(.68,2.76,abs(gap.x)));
      float shadow=glow(vec2(gap.x*.413,gap.y-gap.x*.382),.716);
      float sparkle=smoothstep(.66,.806,glint+.42*wave);
      float light=exp(-square((p.x-.299)*6.2));
      water=mix(water,vec3(.006,.201,.349),shadow*.78);
      water+=vec3(.93,.91,.73)*(foam*smoothstep(.474,.661,glint)+sparkle*.684);
      water+=vec3(1.,.731,.351)*light*(.196+.92*smoothstep(.31,.799,ripple));
      float reflection=glow(vec2(gap.x+.367*(ripple-.5),gap.y*.227+1.011),1.409);
      water=mix(water,vec3(1.,.861,.631),reflection*glint);
      return mix(water,vec3(.097,.612,.732)+vec3(.381,.249,.138)*light,smoothstep(13.,47.,uv.y));
    }
    float sun=sat(dot(n,normalize(vec3(.845,.481,-.194))));
    vec3 color=base*(.648+.393*sun);
    if(part==2){
      if(abs(local.z)>.364&&local.y<.265){
        color=mix(color,vec3(.036,.239,.37),line(local.y-.031*local.x*local.x-.143,.037));
        color=mix(color,vec3(.741,.217,.081),1.-smoothstep(-.133,-.124,local.y));
      }
    }else if(part==3||part==4){
      float seam=softStripe(local.y*2.18,.014);
      color=base*(.752+.31*sun-.146*seam);
      color=mix(color,vec3(1.,.422,.123),line(local.y-1.418,.118));
      color+=.138*abs(local.z);
    }else if(part==6)color*=.386+.513*sun;
    return color;
  `,
};
