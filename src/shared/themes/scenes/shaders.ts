import type { Scene } from "./scene";

const common = `
uniform vec4 screen;
uniform float time;
uniform float progress;
uniform float lens;
uniform highp int pass;
const float PI = 3.14159265;
const float TAU = 6.28318531;

mat2 rotate(float a) {
  float c=cos(a), s=sin(a);
  return mat2(c,s,-s,c);
}
float sat(float a) { return clamp(a,0.,1.); }
float square(float a) { return a*a; }
float hash(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float cloud(vec2 p) {
  mat2 m=mat2(1.62,1.2,-1.2,1.62);
  float v=.54*noise(p);
  p=m*p+4.8; v+=.27*noise(p);
  p=m*p+8.3; v+=.135*noise(p);
  return v+.065*noise(m*p);
}
`;

export function vertexSource(scene: Scene) {
  return `#version 300 es
precision highp float;
${common}
${scene.shared ?? ""}
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 direction;
layout(location=2) in vec3 tint;
layout(location=3) in vec4 group;
out vec3 local;
out vec3 world;
out vec3 normal;
out vec3 pigment;
out vec2 sprite;
flat out vec4 info;

void main(){
  if(pass==0){
    vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(corner*2.-1.,1.,1.);
    return;
  }
  int part=int(group.x);
  vec3 key=group.yzw;
  vec3 pos=vertex;
  vec3 n=direction;
  vec3 base=tint;
  info=group;
  local=vertex;
  ${scene.motion}
  world=pos;
  normal=n;
  pigment=base;
  vec2 projected=pos.xy*vec2(screen.y/screen.x,1.)*lens;
  gl_Position=vec4(2.*projected+(screen.zw*2.-1.)*pos.z,1.0005*pos.z-.24006,pos.z);
  if(pass==2){
    sprite=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
    float size=clamp(direction.x*lens*screen.y/max(pos.z,.12),1.,min(900.,screen.y*1.6));
    gl_Position.xy+=sprite*size*pos.z/screen.xy;
  }
}`;
}

export function fragmentSource(scene: Scene) {
  return `#version 300 es
precision highp float;
${common}
${scene.shared ?? ""}
in vec3 local;
in vec3 world;
in vec3 normal;
in vec3 pigment;
in vec2 sprite;
flat in vec4 info;
out vec4 outputColor;
float line(float dist, float width){
  float aa=max(fwidth(dist)*.62,.00002);
  return 1.-smoothstep(width-aa,width+aa,abs(dist));
}
float disc(vec2 point, float radius){
  float aa=1./screen.y;
  return 1.-smoothstep(radius-aa,radius+aa,length(point));
}
float glow(vec2 point,float falloff){
  return exp(-falloff*dot(point,point));
}
float stars(vec2 p,float scale){
  vec2 id=floor(p*scale);
  float seed=hash(id);
  vec2 delta=fract(p*scale)-.15-.7*vec2(hash(id+6.),hash(id-3.));
  float brightness=smoothstep(.78,1.,seed)*(.76+.24*sin(time*(.6+seed)+seed*262.));
  return brightness*exp(-dot(delta,delta)*min(500.,square(screen.y/scale)*.85));
}
float softStripe(float x,float width){
  float footprint=max(fwidth(x),.0001);
  float ramp=1.-smoothstep(width-footprint*.6,width+footprint*.6,abs(fract(x+.5)-.5));
  return mix(ramp,2.*width,smoothstep(.32,1.1,footprint));
}
vec3 metal(vec3 reflection) {
  float h=reflection.y;
  vec3 top=mix(vec3(.12,.13,.19),vec3(.78,.84,.96),smoothstep(.1,.85,h));
  vec3 bottom=mix(vec3(.05,.06,.1),vec3(.32,.34,.41),smoothstep(.0,.7,-h));
  return mix(bottom,top,smoothstep(-.02,.03,h))
    +vec3(.75,.86,1.)*exp(-square((h+.16*reflection.x-.16)*14.))
    +vec3(1.,.88,.72)*exp(-square((h-.7*reflection.z+.38)*29.));
}
${scene.fragment ?? ""}
vec3 backdrop(vec2 p, vec3 ray){
  ${scene.backdrop}
}
vec3 shade(vec2 p, vec3 eye, vec3 n, vec3 base, int part, vec3 key) {
  ${scene.surface}
}
void main(){
  vec2 uv=gl_FragCoord.xy/screen.xy;
  vec2 p=(uv-screen.zw)*vec2(screen.x/screen.y,1.);
  vec3 color;
  if(pass==0){
    color=backdrop(p,vec3(p/lens,1.));
  } else if(pass==1){
    vec3 eye=normalize(-world);
    vec3 n=normalize(normal);
    if(dot(eye,n)<0.) n=-n;
    color=shade(p,eye,n,pigment,int(info.x),info.yzw);
  } else {
    vec2 q=sprite;
    q.y*=normal.z;
    float r2=dot(q,q);
    float halo=exp(-r2*5.8)+.38*exp(-r2*34.);
    outputColor=vec4(pigment*normal.y*halo*(1.-smoothstep(.76,1.,r2)),1.);
    return;
  }
  color+=(hash(gl_FragCoord.xy)-.5)/255.;
  outputColor=vec4(color,1.);
}`;
}
