import { type Mesh, type Point, random, TURN } from "./mesh";
import type { Scene } from "./scene";

function chandelier(mesh: Mesh, lights: Mesh) {
  const brass = 0xffbf57;
  const pearl = 0xffebd2;
  const ring = (height: number, radius: number, thickness: number) => {
    mesh.part(3);
    mesh.surface(
      72,
      6,
      (uu, vv) => {
        const span = radius + thickness * Math.cos(vv * TURN);
        return [span * Math.cos(uu * TURN), height + thickness * Math.sin(vv * TURN), span * Math.sin(uu * TURN)];
      },
      brass
    );
  };
  const crystal = (point: Point, size: number) => {
    const [xx, yy, zz] = point;
    const widest: Point = [xx, yy - 0.32 * size, zz];
    mesh.part(4);
    mesh.beam(point, widest, 0.005, pearl, size * 0.22, 5);
    mesh.beam(widest, [xx, yy - size, zz], size * 0.22, pearl, 0, 5);
  };
  mesh.part(3);
  mesh.beam([0, 3.82, 0], [0, -0.34, 0], 0.023, brass, 0.034);
  mesh.sphere([0, 0.28, 0], [0.17, 0.416, 0.17], brass, 20);
  ring(1.06, 0.247, 0.036);
  ring(0.08, 0.851, 0.051);
  ring(-0.353, 0.436, 0.031);
  ring(-0.52, 0.143, 0.021);
  for (let index = 0; index < 24; index++) {
    const angle = (index * TURN) / 24;
    const radial = (radius: number, height: number): Point => [radius * Math.cos(angle), height, radius * Math.sin(angle)];
    mesh.part(3);
    if (index % 2 === 0) {
      const tip = radial(1.281, 0.074);
      const elbow = radial(1.16, -0.196);
      mesh.beam(radial(0.56, 0.092), elbow, 0.032, brass);
      mesh.beam(elbow, tip, 0.029, brass);
      mesh.beam(tip, radial(1.281, 0.17), 0.069, brass, 0.127, 12);
      mesh.part(5);
      mesh.beam(radial(1.281, 0.17), radial(1.281, 0.429), 0.051, pearl, 0.051, 8);
      mesh.sphere(radial(1.281, 0.514), [0.047, 0.118, 0.047], 0xfff3a4, 8);
      lights.part(5, index);
      lights.sprite(radial(1.281, 0.529), 0.874, 0xff9236, 0.646);
      lights.sprite(radial(1.281, 0.529), 0.397, 0xffc742, 0.677, 2.7);
      crystal(elbow, 0.382);
    }
    mesh.part(3);
    const beads = 10;
    for (let bead = 0; bead < beads; bead++) {
      const vv = bead / beads;
      const link = radial(0.247 + 0.623 * vv * vv, 1.061 - 0.982 * vv);
      mesh.sphere(link, [0.034, 0.056, 0.034], bead % 3 === 0 ? brass : pearl, 5);
    }
    mesh.beam(radial(0.855, 0.067), radial(0.432, -0.368), 0.013, brass, 0.009, 4);
    mesh.beam(radial(0.432, -0.368), radial(0.141, -0.521), 0.013, brass, 0.009, 4);
    crystal(radial(0.86, 0.047), index % 2 === 0 ? 0.241 : 0.379);
    crystal(radial(0.439, -0.37), 0.245);
    if (index % 4 === 0) crystal(radial(0.245, 1.048), 0.31);
  }
  crystal([0, -0.518, 0], 0.504);
}

export const velvet: Scene = {
  lens: 1.07,
  horizon: 0.5,
  build(mesh, lights) {
    chandelier(mesh, lights);
    for (const side of [-1, 1]) {
      mesh.part(1, side);
      mesh.surface(145, 37, (uu, vv) => [uu, vv, 0], 0x921231);
      mesh.part(2, side);
      mesh.surface(125, 21, (uu, vv) => [uu, vv, 0], 0x710826);
    }
    for (let mote = 0; mote < 192; mote++) {
      lights.part(8, mote);
      lights.sprite(
        [(random(mote) - 0.5) * 10.13, random(mote + 0.32) * 7, 2.23 + random(mote + 0.73) * 3.81],
        0.021 + random(mote + 0.94) * 0.085,
        0xffc269,
        0.513
      );
    }
  },
  motion: `
    if(part<=2) {
      float u=vertex.x;
      float v=vertex.y;
      float turn=.413*sin(time*.896+u*7.)*(1.-v);
      float knot=smoothstep(.03,.34,v)*(1.-smoothstep(.34,1.161,v));
      if(part==1){
        float phase=u*73.12+.87*cos(v*5.13+u*2.)+turn;
        pos.x=key.x*(.407+1.194*knot+.296*sin(.56*time)+u*(6.2-1.04*knot));
        pos.y=(v-.5)*6.04;
        pos.z=5.09+(.32-.237*knot)*sin(phase)+.044*sin(2.*phase)-.294*(1.-knot);
        n=vec3(key.x*((.32-.237*knot)*cos(phase)+.088*cos(2.*phase))*11.46,.03,-1.);
      }else{
        pos.x=key.x*u*6.142;
        pos.y=1.933+.322*v+1.537*v*v-.556*sin(PI*sat(u*2.))+.123*sin(time*.5+u);
        pos.z=4.541+.082*sin(u*74.+turn)+.083*sin(37.64*v+u*4.);
      }
    }else if(part==8) {
      pos.x+=.246*sin(time*.426+key.x);
      pos.y=mod(pos.y-.097*time,7.)-3.5;
    }else{
      mat2 twist=rotate(.217*time+.52*progress);
      mat2 swing=rotate(.062*sin(.97*time));
      pos.xz=twist*pos.xz;
      pos.xy=swing*(pos.xy-vec2(0.,2.6))+vec2(0.,2.6);
      pos.z+=5.641;
      if(pass==1){n.xz=twist*n.xz;n.xy=swing*n.xy;}
      else n.y*=.91+.07*sin(time*6.11+key.x);
    }
  `,
  backdrop: `
    float beams=.17*noise(vec2(41.*p.x/(1.1-p.y),.174*time));
    float halo=glow(p-vec2(0.,.116),7.);
    vec3 bg=vec3(.097,.019,.092)+vec3(.493,.169,.037)*halo*(.76+beams);
    float glowline=exp(-square((p.y+.394)*12.));
    return bg+vec3(.428,.049,.078)*glowline*halo;
  `,
  surface: `
    vec3 light=normalize(vec3(-world.xy,5.74-world.z));
    if(part<=2){
      vec3 normal=part==1?n:-normalize(cross(dFdx(world),dFdy(world)));
      float sheen=pow(1.-abs(dot(eye,normal)),2.);
      float diffuse=sat(dot(normalize(vec3(-key.x,.49,-.35)),normal));
      float gold=part==1?line(local.x-.004,.004)+line(local.x-.012,.0017):line(local.y-.024,.024);
      if(part==1)gold+=line(local.y-.338,.011)+line(local.y-.315,.003);
      float pile=.938+.104*hash(floor(local.xy*531.));
      vec3 color=base*(.267+.999*diffuse+.147*sheen)*pile;
      color+=vec3(.323,.127,.064)*sheen;
      color=mix(color,vec3(1.,.629,.243)*(.58+.424*diffuse),sat(gold));
      return color*(.557+.59*glow(p,2.67));
    }
    if(part==5)return base*1.12;
    vec3 ref=reflect(-eye,n);
    vec3 shine=metal(ref);
    float glitter=pow(sat(dot(ref,normalize(vec3(.618,.349,-.7)))),9.);
    float lightness=.39+.7*abs(dot(n,light));
    return base*(.121+1.64*shine)*lightness+vec3(1.,.59,.182)*(glitter+.293*pow(abs(ref.x),15.));
  `,
};
