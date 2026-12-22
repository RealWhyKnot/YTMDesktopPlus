import { falling, foliage, leafFall, tree } from "./grove";
import { type Mesh, type Point, random } from "./mesh";
import type { Scene } from "./scene";

function gate(mesh: Mesh, floor: number, depth: number) {
  const wood = 0xde3633;
  const roof = 0x362339;
  mesh.part(2);
  for (const side of [-1, 1]) {
    const xx = side * 1.483;
    mesh.beam([xx, floor, depth], [xx * 0.939, floor + 3.313, depth], 0.164, wood, 0.147, 16);
    mesh.beam([xx, floor, depth], [xx * 0.99, floor + 0.523, depth], 0.184, roof, 0.174, 16);
    mesh.beam([xx, floor + 0.524, depth], [xx * 0.99, floor + 0.567, depth], 0.186, 0xf0ae4c, 0.185, 16);
    mesh.beam([xx * 0.939, floor + 3.146, depth], [xx * 0.939, floor + 3.287, depth], 0.207, roof, 0.262, 12);
    mesh.box([xx * 1.176, floor + 2.661, depth], [0.102, 0.34, 0.254], roof);
  }
  mesh.box([0, floor + 2.671, depth], [4.062, 0.187, 0.189], wood);
  mesh.box([0, floor + 2.969, depth], [0.382, 0.628, 0.261], 0xf0ae4c);
  mesh.box([0, floor + 2.969, depth - 0.045], [0.297, 0.535, 0.211], roof);
  const header = (column: number, lift: number, dz: number): Point => {
    const xx = column / 9 - 2.222;
    return [xx, floor + 3.31 + lift + 0.216 * (xx / 2.222) ** 4, depth + dz];
  };
  for (let row = 0; row < 40; row++) {
    mesh.quad(header(row, -0.035, -0.155), header(row + 1, -0.035, -0.155), header(row + 1, 0.121, -0.155), header(row, 0.121, -0.155), wood);
    mesh.quad(header(row, 0.121, -0.277), header(row + 1, 0.121, -0.277), header(row + 1, 0.243, -0.213), header(row, 0.243, -0.213), roof);
    mesh.quad(header(row, 0.121, -0.277), header(row + 1, 0.121, -0.277), header(row + 1, 0.121, 0.277), header(row, 0.121, 0.277), roof);
    const rope = (at: number): Point => {
      const xx = (at - 20) * 0.072;
      return [xx, floor + 2.287 + 0.128 * xx * xx, depth - 0.109];
    };
    mesh.beam(rope(row), rope(row + 1), 0.024, 0xc58142, 0.024, 5);
    if (row % 8 === 4) {
      const [xx, yy, zz] = rope(row);
      for (let fold = 0; fold < 3; fold++) {
        mesh.quad(
          [xx - 0.062, yy - fold * 0.082, zz],
          [xx + 0.018, yy - fold * 0.082, zz],
          [xx + 0.056, yy - fold * 0.082 - 0.117, zz],
          [xx - 0.024, yy - fold * 0.082 - 0.117, zz],
          0xfff8e8
        );
      }
    }
  }
}

export const sakura: Scene = {
  lens: 1.103,
  horizon: 0.386,
  build(mesh, lights) {
    mesh.part(1);
    mesh.box([0, -2.553, 12], [41, 1.588, 24], 0xe8b8bb);
    for (let step = 0; step < 38; step++) {
      const zz = step * 0.538 + 2.44;
      mesh.box([0, -1.893 + step * 0.052, zz], [3.467, 0.511, 0.538], step % 2 ? 0xeeced3 : 0xe9c6cb);
    }
    for (let index = 0; index < 4; index++) gate(mesh, -1.198 + 0.364 * index, 7.184 + index * 3.766);
    for (const side of [-1, 1]) {
      for (let idx = 0; idx < 6; idx++) {
        const zz = 4.09 + idx * 3.273;
        tree(
          mesh,
          [side * (3.271 + random(idx + side * 0.37) * 0.927), -1.984, zz],
          5.376 + random(idx + 0.334) * 1.079,
          idx + side * 0.237,
          side === 1 ? 0xffb3ce : 0xfcacc1,
          0x683946,
          true
        );
        const xx = side * 1.971;
        const floor = -1.73 + idx * 0.296;
        mesh.part(2);
        mesh.box([xx, floor - 0.16, zz], [0.43, 1.77, 0.43], 0x937a7a);
        mesh.box([xx, floor + 0.697, zz], [0.659, 0.17, 0.662], 0x553744);
        mesh.box([xx, floor + 1.064, zz], [0.442, 0.64, 0.439], 0xffdf98);
        mesh.beam([xx, floor + 1.372, zz], [xx, floor + 1.662, zz], 0.557, 0x573548, 0.065, 4);
        for (const edge of [-1, 1]) mesh.box([xx + edge * 0.218, floor + 1.07, zz - 0.227], [0.063, 0.658, 0.05], 0x6b3e42);
        lights.sprite([xx, floor + 1.083, zz - 0.252], 0.896, 0xffb133, 0.496);
      }
    }
    leafFall(mesh, 332, false);
  },
  motion: `
    ${falling}
    if(part==11||part==13)pos.x+=.063*sin(time*.836+vertex.y+.051*vertex.z);
    pos.x+=.371*sin(time*.339);
    pos.z-=.746*sin(time*.367)+progress*.617;
    pos.y+=.034*sin(time*.732);
  `,
  fragment: foliage,
  backdrop: `
    vec3 sky=mix(vec3(1.,.784,.798),vec3(1.,.943,.904),sat(p.y*2.4));
    for(int hill=0;hill<3;hill++){
      float layer=float(hill);
      float peak=.193-.524*abs(p.x+.018)+.027*noise(vec2(p.x*66.,.22));
      float edge=layer<1.?peak:.17*cloud(vec2(p.x*7.71,layer*6.4))-.024*layer;
      float snow=layer<1.?smoothstep(.09,.17,p.y+.036*noise(p*48.)):0.;
      vec3 tint=mix(vec3(.729,.47,.668)+layer*vec3(.064,-.053,-.015),vec3(1.,.943,.96),snow);
      sky=mix(sky,tint,1.-smoothstep(edge-.003,edge,p.y));
    }
    vec2 sun=p-vec2(.091,.229);
    return sky+vec3(1.,.357,.154)*(.29*glow(sun,22.)+disc(sun,.064));
  `,
  surface: `
    float sun=sat(dot(n,normalize(vec3(.68,1.,-.53))));
    vec3 color=base*(.621+.389*sun);
    if(part==1){
      float seam=softStripe(local.x*.76+floor((local.z-2.171)/.538)*.513,.005);
      float stone=.126*noise(local.xz*14.)+.059*noise(local.xz*76.);
      color*=.763+.241*n.y+.117*sin(2.*local.z)+stone-.318*seam;
      color=mix(color,vec3(.992,.709,.827),smoothstep(.676,.782,cloud(local.xz*11.623)));
      if(abs(local.x)>1.74)color*=.523+.741*cloud(local.xz*1.384);
    }
    if(part==10||part==11)color=treeColor(base,n,part,key,local);
    if(part==12)color+=.14;
    if(part==13) {
      vec2 uv=(local.xy-key.xy);
      float petal=cos(5.*atan(uv.y,uv.x)+key.z*192.);
      float radius=length(uv);
      float spread=.051+.087*hash(key.xy);
      if(radius>spread*(.783+.215*petal)) discard;
      color=mix(vec3(.88,.279,.46),base,smoothstep(.004,.673*spread,radius));
      color+=vec3(.28,.517,.253)*exp(-square(radius*125.));
    }
    float mist=smoothstep(4.,23.,world.z);
    return mix(color,vec3(1.,.875,.928),mist*.924)+vec3(.212,.116,.089)*glow(p-vec2(.091,.229),19.);
  `,
};
