import type { AddonManifest } from "~shared/addons/sdk";

export const volumeBoostManifest: AddonManifest = {
  id: "volume-boost",
  name: "Volume boost",
  version: "1.0.0",
  author: "WhyKnot",
  description: "Takes the volume slider past 100%. The boosted part of the bar changes colour, and a limiter keeps loud tracks from clipping.",
  defaultEnabled: false,
};
