import { Mesh } from "./mesh";

export type Scene = {
  lens: number;
  horizon: number;
  shared?: string;
  fragment?: string;
  backdrop: string;
  motion: string;
  surface: string;
  build: (solids: Mesh, lights: Mesh) => void;
};

export function geometry(scene: Scene) {
  const solids = new Mesh();
  const lights = new Mesh();
  scene.build(solids, lights);
  return { solids: solids.vertices, lights: lights.vertices };
}
