export const BACKGROUND_MODES = ["2d", "3d"] as const;
export type BackgroundMode = (typeof BACKGROUND_MODES)[number];

export function isBackgroundMode(value: unknown): value is BackgroundMode {
  return BACKGROUND_MODES.some((mode) => mode === value);
}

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
