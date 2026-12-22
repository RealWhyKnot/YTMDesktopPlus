import { coupe } from "./coupe";
import { random, type Mesh } from "./mesh";
import type { Scene } from "./scene";

function avenue(solids: Mesh, lights: Mesh) {
  solids.part(20);
  solids.quad([-440, 0, 0.2], [440, 0, 0.2], [440, 0, 310], [-440, 0, 310], 0x121336);
  coupe(solids, lights);
  for (const side of [-1, 1]) {
    for (let block = 0; block < 48; block++) {
      const seed = block + (side + 1) * 70;
      const isNear = block < 24;
      const depth = (block % 24) * 12 + 1.8 * random(seed) + side * 3;
      const width = 4 + 9 * random(seed + 0.7);
      const height = (isNear ? 4 : 12) + (isNear ? 19 : 41) * random(seed + 0.4);
      const extent = 5 + 5.8 * random(seed + 0.8);
      const center = side * ((isNear ? 8.5 : 22) + width * 0.5 + (isNear ? 5 : 20) * random(seed + 0.2));
      const accent = [0xff378a, 0x22dbff, 0xff8946, 0x974cff, 0x7872ff][seed % 5] ?? 0x44bbee;
      solids.part(10, depth, seed, center);
      solids.box([center, (height - 8) / 2, 0], [width, height + 8, extent], accent);
      solids.box([center, height + 0.55, 0], [width * 0.72, 1.1, extent * 0.76], accent);
      solids.part(11, depth, seed, center);
      solids.box([center, height - 0.41, 0], [width + 0.06, 0.115, extent + 0.06], accent);
      const edge = center - side * (width / 2 + 0.025);
      solids.box([edge, height * 0.54, -extent / 2], [0.082, height * 0.91, 0.082], accent);
      if (block % 3 === 0) {
        solids.box([center, height + 2, 0], [0.057, 5, 0.057], accent);
        lights.part(11, depth);
        lights.sprite([center, height + 4.5, 0], 2.6, 0xff3969, 0.88);
      }
      if (!isNear) continue;
      if (block % 3 !== 0) {
        solids.part(12, depth, seed, center);
        solids.box([edge - side * 0.23, 4.7, -extent * 0.41], [1.16, 4.8, 0.32], accent);
        lights.part(11, depth);
        lights.sprite([edge - side * 0.3, 4.9, -extent * 0.41 - 0.3], 7, accent, 0.27);
      }
      const pole = side * 5.96;
      const lamp = pole - side * 0.97;
      solids.part(13, depth);
      solids.box([pole, 2.07, 0], [0.075, 4.14, 0.075], 0x181432);
      solids.beam([pole, 4, 0], [lamp, 4.42, 0], 0.052, 0x292350, 0.04, 5);
      solids.part(11, depth);
      solids.box([lamp, 4.41, 0], [0.59, 0.064, 0.15], 0xffe9c4);
      solids.box([pole, 1.07, -0.06], [0.091, 0.6, 0.05], accent);
      lights.part(11, depth);
      lights.sprite([lamp, 4.39, -0.12], 2.94, 0xff9553, 0.74);
      lights.sprite([lamp, 4.39, -0.14], 5.81, 0xffddb8, 0.39, 15);
    }
    for (let section = 0; section < 96; section++) {
      const depth = section * 3;
      solids.part(13, depth);
      solids.box([side * 5.79, 0.285, 0], [0.26, 0.57, 3.02], 0x27243e);
      solids.part(11, depth);
      solids.box([side * 5.79, 0.58, 0], [0.28, 0.035, 3.02], side > 0 ? 0x32cbff : 0xff388d);
    }
  }
  for (let car = 0; car < 7; car++) {
    const depth = car * 38 + random(car) * 22;
    const lane = car % 2 ? -3.5 : 3.5;
    const speed = lane < 0 ? 18 : 3.65;
    solids.part(14, depth, lane, speed);
    const paint = car % 3 ? 0x39286a : 0xaa3654;
    solids.box([lane, 0.43, 0], [1.68, 0.42, 3.67], paint);
    solids.box([lane, 0.293, -1.87], [1.686, 0.09, 0.13], 0x151325);
    solids.box([lane, 0.316, -1.94], [1.705, 0.03, 0.051], 0x82728b);
    solids.box([lane, 0.467, -1.84], [1.563, 0.178, 0.055], 0x171129);
    solids.box([lane, 0.432, -1.874], [0.293, 0.092, 0.027], 0xe2dce2);
    solids.quad([lane - 0.804, 0.64, -1.39], [lane + 0.804, 0.64, -1.39], [lane + 0.63, 1.137, -0.456], [lane - 0.63, 1.137, -0.456], 0x464273);
    solids.quad([lane - 0.803, 0.64, 1.596], [lane + 0.803, 0.64, 1.596], [lane + 0.63, 1.137, 0.78], [lane - 0.63, 1.137, 0.78], 0x292340);
    solids.box([lane, 1.15, 0.162], [1.277, 0.046, 1.262], paint);
    for (const side of [-1, 1]) {
      solids.quad(
        [lane + side * 0.804, 0.64, -1.39],
        [lane + side * 0.803, 0.64, 1.596],
        [lane + side * 0.63, 1.14, 0.78],
        [lane + side * 0.63, 1.14, -0.456],
        0x0c112a
      );
      solids.beam([lane + side * 0.804, 0.64, -1.39], [lane + side * 0.63, 1.14, -0.456], 0.037, paint);
      solids.beam([lane + side * 0.803, 0.64, 1.596], [lane + side * 0.63, 1.14, 0.78], 0.044, paint);
      for (const wheel of [-1.13, 1.113]) {
        solids.beam([lane + side * 0.689, 0.285, wheel], [lane + side * 0.865, 0.285, wheel], 0.281, 0x101021, 0.281, 12);
        solids.beam([lane + side * 0.865, 0.285, wheel], [lane + side * 0.874, 0.285, wheel], 0.177, 0x786488, 0.177, 12);
      }
    }
    for (const side of [-1, 1]) {
      solids.part(14, depth, lane, speed);
      solids.box([lane + side * 0.875, 0.757, -0.591], [0.14, 0.069, 0.123], paint);
      solids.part(15, depth, lane, speed);
      lights.part(15, depth, lane, speed);
      const color = lane < 0 ? 0xffebce : 0xff2356;
      solids.box([lane + side * 0.532, 0.504, -1.881], [0.48, 0.122, 0.06], color);
      lights.sprite([lane + side * 0.532, 0.504, -1.931], 2.49, color, 0.44);
      lights.sprite([lane + side * 0.532, 0.514, -1.936], 4.64, color, 0.29, 10);
    }
  }
}

export const neonDrive: Scene = {
  lens: 1.09,
  horizon: 0.514,
  build: avenue,
  shared: `
const float height=1.57;
const float carDepth=6.68;
float steer(){ return .235*sin(.287*time+.86)+.054*sin(.619*time); }
float carOffset(){ return -.37*sin(.287*time+.86)+.055*sin(1.05*time); }
float road(float z) {
  float d=z-carDepth;
  return carOffset()+steer()*d*(1.-.65*smoothstep(7.,95.,d))+.052*d*sin(.23*time+.051*d)*smoothstep(0.,24.,d);
}
float travel(){return mod(time*10.5,288.);}
`,
  motion: `
  if(part<10){
    if(part==4) {
      mat2 wheel=rotate(-time*30.45);
      pos.yz=wheel*(pos.yz-vec2(.345,key.x))+vec2(.345,key.x);
      n.yz=wheel*n.yz;
    }
    mat2 turn=rotate(-atan(steer()));
    pos.xz=turn*pos.xz;
    n.xz=turn*n.xz;
    pos+=vec3(carOffset(),.006*sin(13.*time),carDepth);
  } else if(part<20) {
    float z=mod(key.x-(part>=14 ? time*key.z:travel())+12.,288.)-12.;
    pos.z+=z;
    pos.x+=road(part==13 || part==11 ? pos.z : z);
    if(part==10 || part==12 || (part==11 && abs(key.z)>6.)) pos.x=vertex.x+road(z);
    if(part==14 || part==15){
      mat2 turn=rotate(-atan((road(z+.5)-road(z-.5))));
      vec2 center=vec2(key.y,z);
      pos.xz=turn*(vertex.xz-vec2(key.y,0.))+center+vec2(road(z),0.);
      n.xz=turn*n.xz;
    }
    if(part==10 || part==11 || part==12 || part==13) pos.y-=max(pos.y,0.)*smoothstep(162.,263.,z);
    if(pass==2) n.y*=1.-smoothstep(34.,104.,pos.z);
  }
  pos.y-=height;
  `,
  fragment: `
vec3 sky(vec2 p){
  vec2 sun=vec2(.086*sin(time*.287+.86),.156+.018*sin(PI*progress));
  vec2 q=p-sun;
  vec3 color=mix(vec3(1.,.285,.34),vec3(.26,.045,.36),smoothstep(-.02,.22,p.y));
  color=mix(color,vec3(.036,.033,.127),smoothstep(.13,.48,p.y));
  color+=vec3(.71,.25,.066)*glow(q,13.);
  color+=vec3(.16,.07,.25)*(cloud(p*vec2(6.,43.)-vec2(time*.083,0.))-.42);
  color+=vec3(.75,.68,1.)*stars(p+vec2(time*.0018,0.),57.)*smoothstep(.22,.45,p.y);
  float stripe=q.y<.018?softStripe(q.y*46.,.17+1.65*(q.y+.128)):1.;
  color=mix(color,mix(vec3(1.,.216,.194),vec3(1.,.997,.67),sat(q.y*4.8+.55)),disc(q,.13)*stripe);
  for(int i=0;i<3;i++){
    float d=float(i);
    float x=p.x*(15.+d*8.)+.13*time+d*2.;
    float top=(cloud(vec2(x*.45,41.+d))-.27)*(.19-d*.036)+.026-d*.016;
    color=mix(color,mix(vec3(.65,.113,.316),vec3(.206,.063,.278),d*.5),1.-smoothstep(top-.002,top+.002,p.y));
  }
  return color;
}

vec3 highway(vec2 p,vec3 ray){
  float z=-height/ray.y;
  float lane=z*ray.x-road(min(z,280.));
  float forward=z+time*10.5;
  float distanceFade=1.-smoothstep(30.,134.,z);
  vec2 ground=vec2(lane,forward);
  float grain=hash(floor(ground*vec2(95.,114.)));
  float streak=noise(ground*vec2(2.,21.))-.5;
  float wet=.53+.35*noise(ground*vec2(1.4,5.))+.12*noise(ground*vec2(11.,1.));
  float xx=lane+streak*.32;
  vec3 reflected=mix(vec3(.008,.073,.174),vec3(.22,.038,.19),.5+.5*sin(xx*3.2+.78*forward/18.));
  vec3 color=vec3(.038,.026,.092)+wet*reflected;
  color+=vec3(.58,.125,.074)*glow(vec2((lane-1.)*.12,9./z),1.4);
  color+=vec3(.094,.23,.37)*exp(-abs(xx-3.94)*2.)*wet;
  float fx=abs(lane);
  float lamps=pow(.5+.5*cos((forward-1.)*.5235988),3.);
  color+=vec3(.85,.39,.2)*lamps*exp(-abs(abs(xx)-4.62)*2.8)*wet;
  vec3 neon=lane<0.?vec3(1.,.057,.42):vec3(.016,.52,1.);
  color+=neon*.55*exp(-abs(abs(xx)-5.55)*2.9);
  color+=mix(vec3(.63,.52,.83),neon,.35)*line(fx-1.795,.048)*softStripe(forward/5.,.24)*.81;
  color+=neon*line(fx-5.33,.06);
  color+=vec3(.35,.59,1.)*glow(vec2((lane-.08)*.46,(z-10.5)*.21),1.7)*wet;
  float tailX=abs(xx+(z-4.6)*steer());
  color+=vec3(.93,.018,.154)*exp(-abs(tailX-.6)*3.7)*smoothstep(1.72,4.19,z)*(1.-smoothstep(4.5,5.5,z))*wet;
  float shadow=1.-smoothstep(.69,1.2,length(vec2(lane*.759,(z-6.39)*.37)));
  color=mix(color,vec3(.011,.005,.034),shadow*.95);
  color+=vec3(.055,.28,.94)*exp(-abs(fx-.99)*7.)*exp(-square((z-6.5)*.46))*wet;
  color+=.021*(grain-.5)*(1.-smoothstep(8.,20.,z));
  return mix(vec3(.45,.151,.354),color,distanceFade);
}`,
  backdrop: `
  if(p.y<-.002) return vec3(.45,.151,.354);
  return sky(p);`,
  surface: `
  if(part==20) return highway(p,vec3(p/lens,1.));
  vec3 r=reflect(-eye,n);
  if(part==5) return base;
  float edge=pow(1.-sat(dot(n,eye)),3.);
  if(part<=4){
    vec3 color=mix(vec3(.031,.014,.071),base,.19+.47*max(0.,n.y));
    vec3 shine=mix(vec3(.25,.037,.48),vec3(1.,.29,.096),smoothstep(.32,.43,r.y));
    shine=mix(shine,vec3(.045,.041,.19),smoothstep(.5,.82,r.y));
    float signLight=.58+.34*sin(time*3.+r.z*5.);
    shine+=vec3(.19,.4,.79)*smoothstep(.52,1.,r.x)*signLight;
    shine+=vec3(.89,.061,.43)*smoothstep(.4,.91,-r.x)*(1.2-signLight);
    shine+=vec3(.82,.56,1.)*exp(-square((r.y-.15)*38.));
    if(part==2) return vec3(.014,.012,.049)+shine*(.23+edge*.59);
    if(part==3 || part==4) return base*(.2+.47*abs(n.y))+.29*base*metal(r);
    color+=shine*(.25+edge*.68);
    color+=vec3(.04,.37,.71)*max(0.,n.x)*.63+vec3(.54,.012,.16)*max(0.,-n.x);
    color+=vec3(1.,.17,.33)*smoothstep(.62,.83,local.y)*max(n.y,0.)*.48;
    return color;
  }
  float fog=smoothstep(8.,145.,world.z);
  vec3 color=base;
  if(part==10) {
    vec2 uv=vec2(abs(n.x)>.7 ? local.z : local.x,local.y)*vec2(2.45,1.8);
    vec2 id=floor(uv+.5);
    float room=hash(id+key.y);
    float office=softStripe(uv.x,.324)*softStripe(uv.y,.267);
    float glowMask=mix(smoothstep(.45,.97,room)*(.19+.76*hash(vec2(id.y,key.y))),.11,smoothstep(.4,1.6,max(fwidth(uv.x),fwidth(uv.y))));
    color=vec3(.04,.028,.124)+base*(.057+.104*abs(n.x));
    color+=mix(base,vec3(1.,.69,.44),step(.85,hash(id)))*office*glowMask;
    color+=base*(.04+.073*noise(vec2(uv.x*.21,1.))+.061*softStripe(uv.x*.25,.01));
    color+=vec3(.035,.032,.138)*smoothstep(2.,15.,local.y);
  } else if(part==12){
    vec2 uv=vec2(local.x-key.z,local.y);
    float mark=softStripe(uv.y*1.04,.37)*max(line(sin(uv.y*9.)+.27*sin(uv.x*17.),.16),softStripe(uv.x*4.2,.072));
    color=base*(.61+mark*.51)+vec3(.18,.035,.18)+.32*mark;
  } else if(part==13 || part==14) {
    color=base*(.48+.54*abs(n.y))+vec3(.011,.009,.043)+vec3(.26,.075,.174)*edge;
    if(part==14) color+=vec3(.49,.18,.13)*exp(-square((r.y-.52)*6.));
  }
  return mix(color,vec3(.468,.15,.35),fog);`,
};
