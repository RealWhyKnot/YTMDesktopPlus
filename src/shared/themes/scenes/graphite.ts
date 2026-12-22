import { type Point, TURN } from "./mesh";
import type { Scene } from "./scene";

export const graphite: Scene = {
  lens: 1.36,
  horizon: 0.497,
  build(mesh) {
    mesh.part(1);
    mesh.beam([0, 0, 0.381], [0, 0, 0.733], 1.902, 0x24272c, 1.389, 96);
    mesh.beam([0, 0, 0.123], [0, 0, 0.411], 2.032, 0x494c50, 2.03, 96);
    mesh.surface(
      96,
      2,
      (uu, vv) => {
        const span = 1.694 + 0.338 * Math.min(1, vv * 2);
        return [span * Math.cos(uu * TURN), span * Math.sin(uu * TURN), -0.061 + 0.184 * Math.max(0, vv * 2 - 1)];
      },
      0x494c50
    );
    mesh.ring([0, 0, -0.044], 1.989, 0.069, 0x9a9b9c, 96);
    mesh.ring([0, 0, -0.081], 1.787, 0.031, 0x101114, 96);
    for (let index = 0; index < 8; index++) {
      const angle = (index * TURN) / 8;
      const xx = 1.875 * Math.cos(angle),
        yy = 1.875 * Math.sin(angle);
      mesh.beam([xx, yy, -0.063], [xx, yy, -0.113], 0.074, 0x101215, 0.074, 14);
      mesh.beam([xx, yy, -0.114], [xx, yy, -0.128], 0.049, 0x717478, 0.049, 12);
      mesh.beam([xx, yy, -0.129], [xx, yy, -0.131], 0.032, 0x18191c, 0.032, 6);
    }
    mesh.part(2);
    mesh.ring([0, 0, -0.136], 1.525, 0.239, 0x323439, 96, 18);
    mesh.ring([0, 0, -0.172], 1.297, 0.034, 0x18181a, 96);
    mesh.part(3);
    mesh.surface(
      96,
      22,
      (uu, vv): Point => {
        const radius = 0.397 + vv * 0.945;
        return [Math.cos(uu * TURN) * radius, Math.sin(uu * TURN) * radius, -0.32 + 0.156 * (1 - vv) + 0.121 * Math.sin(vv * Math.PI)];
      },
      0x54595f
    );
    mesh.part(4);
    mesh.sphere([0, 0, -0.151], [0.532, 0.532, 0.384], 0x88888b, 56);
    mesh.ring([0, 0, -0.171], 0.537, 0.022, 0x19191b, 64);
    for (const side of [-1, 1]) {
      for (let index = 0; index < 23; index++) {
        const xx = side * (2.66 + index * 0.277);
        mesh.part(5, index, side);
        mesh.box([xx, 0, 0], [0.217, 8.789, 0.392], 0x85878a);
      }
    }
  },
  shared: `
  float pulse() {
    float beat=sin(time*6.23);
    return .31*sin(time*16.)+.69*beat*beat*beat;
  }`,
  motion: `
  if(part==5){
    vec2 center=vec2(2.66+key.x*.277,0.)*key.y;
    mat2 roll=rotate(.88*sin(time*.837-key.x*.157+.58*key.y));
    pos.xz=roll*(pos.xz-center)+center;
    n.xz=roll*n.xz;
    pos.z+=10.;
  }else{
    if(part==3 || part==4) pos.z+=.109*pulse()*(1.-smoothstep(.51,1.345,length(pos.xy)));
    mat2 turn=rotate(.367*sin(time*.351+.45));
    mat2 tilt=rotate(.101+.161*cos(time*.291));
    pos.xz=turn*pos.xz; n.xz=turn*n.xz;
    pos.yz=tilt*pos.yz; n.yz=tilt*n.yz;
    pos.z+=8.45+.47*cos(time*.24);
  }`,
  backdrop: `
    vec3 base=vec3(.061,.067,.072)+vec3(.176,.188,.201)*glow(p-vec2(.0,.237),6.);
    float d=length(p);
    return base+.27*exp(-abs(d-.337-.031*pulse())*42.)+.083*softStripe(d*147.,.05);
  `,
  surface: `
    vec3 ray=reflect(-eye,n);
    vec3 light=metal(ray);
    float edge=pow(1.-sat(dot(eye,n)),2.);
    float d=length(local.xy);
    float angle=atan(local.y,local.x);
    float keyLight=sat(dot(n,normalize(vec3(-.6,1.,-.51))));
    if(part==5) return base*(.036+.39*light+.076*hash(floor(local.xy*vec2(100.,346.))))*(.56+.44*keyLight);
    if(part==4 || part==1){
      float brush=softStripe(d*139.,.22);
      float spot=pow(.5+.5*cos(angle*2.+.81*time),5.);
      return base*(.346+.419*keyLight+.47*light+.47*spot+.079*brush)+edge*.137;
    }
    if(part==3) {
      vec2 weave=vec2(d-.143*angle,d+.143*angle);
      float ripple=softStripe(weave.x*86.,.23)*softStripe(weave.y*86.,.28);
      return base*(.46+keyLight*.43+.17*ripple+.043*light)*smoothstep(.49,.82,d);
    }
    return base*(.191+.876*keyLight+light*.103)+.072*edge;
  `,
};
