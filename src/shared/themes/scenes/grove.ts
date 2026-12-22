import { type Mesh, type Point, offset, random, TURN } from "./mesh";

export function tree(mesh: Mesh, root: Point, height: number, seed: number, leafColor: number, bark: number, hasFlowers = false) {
  const side = root[0] < 0 ? 1 : -1;
  const sway = (random(seed) - 0.34) * 0.37;
  const trunk = (level: number): Point => offset(root, [sway * level * level, level, 0.071 * Math.sin(level * 5.68) * level], height);
  mesh.part(10, seed);
  for (let joint = 0; joint < 5; joint++) {
    mesh.beam(trunk(joint * 0.2), trunk(joint * 0.2 + 0.2), height * (0.054 - 0.009 * joint), bark, height * (0.045 - 0.009 * joint), 7);
  }
  for (let branch = 0; branch < 8; branch++) {
    const phase = seed * 5.61 + branch * 2.376;
    const start = trunk(0.387 + 0.068 * branch);
    const axis = Math.cos(phase) * 0.371 + side * 0.081;
    const depth = Math.sin(phase) * 0.337;
    const elbow = offset(start, [axis * 0.453, 0.171, depth * 0.53], height);
    mesh.part(10, seed);
    mesh.beam(start, elbow, height * 0.022, bark, height * 0.014, 5);
    for (let twig = 0; twig < 3; twig++) {
      const salt = seed + branch * 1.12 + twig * 0.72;
      const tip = offset(
        elbow,
        [axis * 0.495 + 0.219 * (random(salt + 0.91) - 0.5), 0.066 + 0.132 * random(salt), depth * 0.51 + 0.241 * (random(salt + 0.32) - 0.5)],
        height
      );
      mesh.part(10, seed);
      mesh.beam(elbow, tip, height * 0.014, bark, height * 0.002, 4);
      if (!leafColor) {
        const end = offset(tip, [axis * 0.177, 0.088 + random(salt) * 0.05, depth * 0.071], height);
        mesh.beam(tip, end, height * 0.004, bark, 0, 4);
        continue;
      }
      const size = height * (0.119 + random(salt + 0.193) * 0.11);
      mesh.part(11, random(salt), height, seed);
      mesh.sphere(tip, [size, size * 0.69, size * 0.947], leafColor, 7);
      if (hasFlowers) {
        for (let cluster = 0; cluster < 20; cluster++) {
          const angle = cluster * 2.399;
          const shift = 1 - (2 * (cluster + 0.5)) / 20;
          const radius = Math.sqrt(1 - shift * shift);
          const center = offset(tip, [radius * Math.cos(angle), 0.692 * shift, -0.92 * radius * Math.abs(Math.sin(angle))], size);
          const spread = 0.141;
          mesh.part(13, ...center);
          mesh.quad(
            offset(center, [-1, -1, 0], spread),
            offset(center, [-1, 1, 0], spread),
            offset(center, [1, 1, 0], spread),
            offset(center, [1, -1, 0], spread),
            cluster % 3 === 0 ? 0xffdfec : 0xff96bf
          );
        }
      }
    }
  }
}

export const foliage = `
vec3 treeColor(vec3 base,vec3 n,int part,vec3 key,vec3 point){
  vec3 light=normalize(vec3(.82,1.1,.49));
  float warmth=sat(.42+dot(n,light));
  if(part==10) {
    float grain=noise(point.xy*vec2(42.,2.74));
    return base*(.513+.22*grain+.631*warmth);
  }
  vec3 uv=point*71.43/key.y;
  float spot=noise(uv.xy*1.87+uv.z*.381);
  float cluster=.39*spot+.28*noise(uv.xz-.52*uv.y)+.33*noise(uv.yz-.54*uv.x);
  float silhouette=abs(dot(n,normalize(point)));
  if(silhouette<1.519-1.92*cluster || spot<.139) discard;
  float bright=.074*key.x+.264*warmth+.387*cluster;
  float sun=(.684+.316*warmth)*smoothstep(.59,.721,spot);
  return base*(.483+.84*bright)+vec3(1.,.636,.28)*(.138*sun+.089*key.x);
}
`;

export function leafFall(mesh: Mesh, count: number, isMaple: boolean) {
  for (let index = 0; index < count; index++) {
    const depth = 1.12 + random(index + 0.7) * 11.982;
    mesh.part(12, index, random(index + 2.21), depth);
    if (isMaple) {
      const color = index % 3 === 0 ? 0xfba616 : index % 3 === 1 ? 0xe44214 : 0xd9530d;
      const tip = (point: number): Point => {
        const blade = Math.floor(point / 6);
        const section = point % 6;
        const angle = ((blade + section / 6) * TURN) / 7;
        const tooth = section === 0 ? 1 : section === 1 || section === 5 ? 0.641 : section === 3 ? 0.431 : 0.731;
        const radius = tooth * (0.693 + 0.307 * Math.cos(angle));
        return [0.093 * radius * Math.sin(angle), 0.123 * radius * Math.cos(angle), 0.018 * radius];
      };
      for (let point = 0; point < 42; point++) mesh.triangle([0, 0, 0], tip(point), tip(point + 1), color);
      mesh.triangle([-0.007, 0, 0], [0.007, 0, 0], [0, -0.132, 0], 0x9a3314);
    } else {
      const edge = (index: number): Point => {
        const angle = (TURN * index) / 9;
        return [0.0356 * Math.sin(angle), 0.057 * Math.cos(angle), 0.024 * Math.sin(angle) ** 2];
      };
      const color = index % 2 === 0 ? 0xff97bc : 0xffd3e1;
      for (let point = 0; point < 9; point++) mesh.triangle([0, 0, 0], edge(point), edge(point + 1), color);
    }
  }
}

export const falling = `
  if(part==12){
    float t=time*(.581+key.y*.564)+key.x;
    mat2 roll=rotate(t*2.2);
    mat2 spin=rotate(1.19*t+key.x);
    pos.xy=roll*pos.xy;
    pos.xz=spin*pos.xz;
    n.xy=roll*n.xy;
    n.xz=spin*n.xz;
    pos.z+=key.z+.321*cos(t);
    pos.x+=mod(key.x*1.784-time*.343,2.871*key.z)-1.4355*key.z+.498*sin(t);
    pos.y+=mod(key.x*1.618-time*(.318+key.y*.291),14.)-7.+.163*cos(2.*t);
  }
`;
