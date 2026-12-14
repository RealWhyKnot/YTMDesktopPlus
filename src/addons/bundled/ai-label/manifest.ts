import type { AddonManifest } from "~shared/addons/sdk";

export const aiLabelManifest: AddonManifest = {
  id: "ai-label",
  name: "AI song labels",
  version: "1.0.0",
  author: "WhyKnot",
  description: "Shows when YouTube Music labels a song as AI-generated, and can skip those songs for you.",
  defaultEnabled: false,
};
