export const SCENE_IDS = [
  "abyss",
  "aurora",
  "blueprint",
  "cassette",
  "cathode",
  "daylight",
  "drift",
  "ember",
  "graphite",
  "millennium",
  "neon-drive",
  "pitch",
  "placard",
  "sakura",
  "velvet",
  "vitrine",
  "winter",
  "spring",
  "summer",
  "autumn",
  "halloween",
  "christmas",
  "new-year",
] as const;

export type SceneId = (typeof SCENE_IDS)[number];

const SCENE_ID_SET = new Set<string>(SCENE_IDS);

export function isSceneId(value: string | null | undefined): value is SceneId {
  return typeof value === "string" && SCENE_ID_SET.has(value);
}

export type SceneFrame = {
  width: number;
  height: number;
  elapsed: number;
  progress: number;
  isPlaying: boolean;
  isReducedMotion: boolean;
};

export type SceneRenderer = (ctx: CanvasRenderingContext2D, frame: SceneFrame) => void;

export type Vec3 = {
  x: number;
  y: number;
  z: number;
};

export type Camera3D = {
  x: number;
  y: number;
  z: number;
  fov: number;
  pitch: number;
  yaw: number;
  roll: number;
  cx: number;
  cy: number;
  near: number;
};

export type ProjectedPoint = {
  x: number;
  y: number;
  z: number;
  scale: number;
};
