import type { AddonManifest } from "~shared/addons/sdk";

export const lyricsManifest: AddonManifest = {
  id: "lyrics",
  name: "Synced lyrics",
  version: "1.0.0",
  author: "WhyKnot",
  description: "Shows the Lyrics tab in large type and highlights each line as it's sung. Click a line to jump to it.",
  defaultEnabled: true,
};
