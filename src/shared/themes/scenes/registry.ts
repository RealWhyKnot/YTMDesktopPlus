import { renderAbyss, renderAurora, renderDrift, renderEmber, renderPitch } from "./dark-worlds";
import { renderBlueprint, renderDaylight, renderMillennium, renderPlacard, renderSakura } from "./light-worlds";
import { renderNeonDrive } from "./neon-drive";
import { renderChristmas, renderHalloween, renderNewYear } from "./seasonal-holidays";
import { renderAutumn, renderSpring, renderSummer, renderWinter } from "./seasonal-nature";
import { renderCassette, renderCathode, renderGraphite, renderVelvet, renderVitrine } from "./studio-worlds";
import type { SceneFrame, SceneId, SceneRenderer } from "./types";

export const SCENE_RENDERERS = {
  abyss: renderAbyss,
  aurora: renderAurora,
  blueprint: renderBlueprint,
  cassette: renderCassette,
  cathode: renderCathode,
  daylight: renderDaylight,
  drift: renderDrift,
  ember: renderEmber,
  graphite: renderGraphite,
  millennium: renderMillennium,
  "neon-drive": renderNeonDrive,
  pitch: renderPitch,
  placard: renderPlacard,
  sakura: renderSakura,
  velvet: renderVelvet,
  vitrine: renderVitrine,
  winter: renderWinter,
  spring: renderSpring,
  summer: renderSummer,
  autumn: renderAutumn,
  halloween: renderHalloween,
  christmas: renderChristmas,
  "new-year": renderNewYear,
} as const satisfies Record<SceneId, SceneRenderer>;

export function renderThemeScene(ctx: CanvasRenderingContext2D, sceneId: SceneId, frame: SceneFrame): void {
  const renderer = SCENE_RENDERERS[sceneId];
  renderer(ctx, frame);
}
