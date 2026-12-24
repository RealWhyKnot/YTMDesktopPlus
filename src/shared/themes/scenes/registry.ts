import { abyss } from "./abyss";
import { aurora, drift } from "./alpine";
import type { Art } from "./art";
import { cassette } from "./cassette";
import { daylight, summer } from "./coast";
import { halloween, newYear } from "./holidays";
import { blueprint, cathode, vitrine } from "./instruments";
import { neonDrive } from "./neon-drive";
import { pitch, ember } from "./night";
import { autumn, sakura } from "./orchard";
import { graphite, millennium, placard } from "./records";
import { winter, christmas } from "./snow";
import { spring } from "./spring";
import type { SceneId } from "./types";
import { velvet } from "./velvet";

export const scenes = {
  abyss,
  aurora,
  autumn,
  blueprint,
  cassette,
  cathode,
  christmas,
  daylight,
  drift,
  ember,
  graphite,
  halloween,
  millennium,
  "neon-drive": neonDrive,
  "new-year": newYear,
  pitch,
  placard,
  sakura,
  spring,
  summer,
  velvet,
  vitrine,
  winter,
} satisfies Record<SceneId, (art: Art) => void>;
