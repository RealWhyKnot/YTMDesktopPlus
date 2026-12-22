import { abyss } from "./abyss";
import { autumn } from "./autumn";
import { blueprint } from "./blueprint";
import { cassette } from "./cassette";
import { cathode } from "./cathode";
import { daylight } from "./daylight";
import { ember } from "./ember";
import { graphite } from "./graphite";
import { halloween } from "./halloween";
import { drift } from "./highlands";
import { millennium } from "./millennium";
import { neonDrive } from "./neon-drive";
import { newYear } from "./new-year";
import { aurora } from "./northern-lights";
import { pitch } from "./pitch";
import { placard } from "./placard";
import { sakura } from "./sakura";
import type { Scene } from "./scene";
import { christmas, winter } from "./snow";
import { spring } from "./spring";
import { summer } from "./summer";
import type { SceneId } from "./types";
import { velvet } from "./velvet";
import { vitrine } from "./vitrine";

export const SCENE_RENDERERS = {
  abyss,
  aurora,
  blueprint,
  cassette,
  cathode,
  daylight,
  drift,
  ember,
  graphite,
  millennium,
  "neon-drive": neonDrive,
  pitch,
  placard,
  sakura,
  velvet,
  vitrine,
  winter,
  spring,
  summer,
  autumn,
  halloween,
  christmas,
  "new-year": newYear,
} satisfies Record<SceneId, Scene>;
