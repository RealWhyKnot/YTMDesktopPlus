import { falling, foliage, leafFall, tree } from "./grove";
import { random } from "./mesh";
import type { Scene } from "./scene";

export const autumn: Scene = {
  lens: 1.046,
  horizon: 0.377,
  build(mesh, lights) {
    mesh.part(1);
    mesh.quad([-56, -1.383, 0.12], [-56, -1.383, 73], [56, -1.383, 73], [56, -1.383, 0.12], 0xb94712);
    for (let index = 0; index < 20; index++) {
      const xx = (index % 2 === 0 ? 1 : -1) * (2.69 + 1.51 * random(index + 0.27));
      tree(mesh, [xx, -1.407, 0], 5.44 + random(index) * 2.22, index, index % 3 === 0 ? 0xfab720 : index % 3 === 1 ? 0xf64912 : 0xfc7608, 0x441b18);
    }
    for (let index = 0; index < 63; index++) {
      const xx = (index % 2 === 0 ? 1 : -1) * (5.434 + random(index) * 8.64);
      mesh.part(2, index);
      mesh.beam([xx, -1.423, 0], [xx + 1.16 * random(index + 0.71) - 0.56, 6.51, 0], 0.283, 0x572421, 0.157, 6);
    }
    for (let idx = 0; idx < 28; idx++) {
      const xx = (idx % 2 === 0 ? -1 : 1) * 1.764;
      mesh.part(3, idx);
      mesh.box([xx, -1.043, 0], [0.112, 0.837, 0.124], 0x50231c);
      for (const level of [-0.744, -1.064]) mesh.box([xx, level, 1.211], [0.069, 0.103, 2.454], 0x8d4031);
    }
    leafFall(mesh, 427, true);
    for (let mote = 0; mote < 226; mote++) {
      const zz = 1.817 + random(mote + 0.93) * 11;
      lights.part(8, mote);
      lights.sprite([(random(mote + 0.36) - 0.5) * 1.875 * zz, random(mote) * 10, zz], 0.03 + 0.116 * random(mote + 0.74), 0xffc45b, 0.813);
    }
  },
  motion: `
    ${falling}
    if(part==10 || part==11) {
      float id=part==10?key.x:key.z;
      pos.z+=mod(id*1.631-1.347*time,32.62)-5.;
      if(part==11)pos.x+=.089*sin(time*.963+id+vertex.y);
    }
    if(part==2)pos.z+=mod(key.x*5.71-1.347*time,31.)-2.;
    if(part==3)pos.z+=mod(key.x*1.211-1.347*time,33.908)-3.;
    if(part==8)pos.y=mod(pos.y+.206*time,10.)-5.;
    pos.x-=.295*sin(.556*time);
    pos.y+=.054*sin(time*.652);
  `,
  fragment: `
    ${foliage}
    vec3 sunbeams(vec2 p){
      vec2 sun=p-vec2(.097,.163);
      float angle=(sun.x-.29*sun.y)/max(.711-p.y,.191);
      float moment=time*.296;
      float rays=noise(vec2(angle*21.,moment))+.471*noise(vec2(angle*44.,moment));
      return vec3(1.,.634,.163)*(.832*glow(sun,65.)+.486*glow(sun,9.)*rays);
    }
  `,
  backdrop: `
    vec3 bg=mix(vec3(.763,.283,.09),vec3(1.,.72,.29),1.-smoothstep(.042,.621,abs(p.y)));
    float wood=noise(vec2(p.x*97.,p.y*.462));
    float canopy=cloud(p*16.);
    vec3 haze=mix(vec3(.93,.463,.126),vec3(.997,.793,.398),glow(p,14.));
    bg=mix(bg,vec3(.47,.114,.019),smoothstep(.574,.99,canopy+.372)*wood*.659);
    bg=mix(haze,bg,smoothstep(.0,.284,p.y));
    bg+=sunbeams(p);
    return bg;
  `,
  surface: `
    vec3 color=base*(.61+.421*n.y);
    if(part==1){
      vec2 uv=local.xz+vec2(0.,time*1.347);
      float trail=abs(uv.x)+.336*noise(uv*vec2(5.,1.86));
      float cover=smoothstep(.837,1.742,trail);
      float leaf=noise(uv*16.)+.26*noise(uv*33.);
      vec3 soil=mix(vec3(.386,.171,.103),vec3(.816,.31,.073),cover);
      color=mix(soil,vec3(.997,.629,.11),smoothstep(.866-.252*cover,1.04,leaf));
      float light=cloud(vec2(uv.x*.92-uv.y*.66,uv.y*.36)+.126*sin(time));
      color*=.424+.726*smoothstep(.323,.562,light);
      color*=1.-.449*smoothstep(1.41,2.628,abs(uv.x));
    }
    if(part==10||part==11)color=treeColor(base,n,part,key,local);
    if(part==12)color=base*(.517+.32*abs(n.z))+.21*vec3(.89,.53,.04)*line(local.x,.0021);
    if(part==3)color+=.031*noise(local.xy*vec2(2.,50.));
    float mist=smoothstep(1.771,26.,world.z);
    vec3 haze=mix(vec3(.93,.463,.126),vec3(.997,.793,.398),glow(p,14.));
    return mix(color,haze,mist)+sunbeams(p)*smoothstep(.31,8.,world.z);
  `,
};
