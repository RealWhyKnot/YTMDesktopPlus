import type { AddonManifest } from "~shared/addons/sdk";
import type { BundledAddonDefinition } from "../../main/addons/managed-addon";
import { roomsManifest } from "./rooms/manifest";
import { mobileBridgeManifest } from "./mobile-bridge/manifest";
import { volumeBoostManifest } from "./volume-boost/manifest";
import { blendManifest } from "./blend/manifest";
import { lyricsManifest } from "./lyrics/manifest";
import { aiLabelManifest } from "./ai-label/manifest";

function lazyBundledAddon(manifest: AddonManifest, load: () => Promise<BundledAddonDefinition>): BundledAddonDefinition {
  return {
    manifest,
    async activate(ctx) {
      const addon = await load();
      return addon.activate(ctx);
    },
  };
}

export const BUNDLED_ADDONS: BundledAddonDefinition[] = [
  lazyBundledAddon(roomsManifest, async () => (await import("./rooms")).roomsAddon),
  lazyBundledAddon(mobileBridgeManifest, async () => (await import("./mobile-bridge")).mobileBridgeAddon),
  lazyBundledAddon(volumeBoostManifest, async () => (await import("./volume-boost")).volumeBoostAddon),
  lazyBundledAddon(blendManifest, async () => (await import("./blend")).blendAddon),
  lazyBundledAddon(lyricsManifest, async () => (await import("./lyrics")).lyricsAddon),
  lazyBundledAddon(aiLabelManifest, async () => (await import("./ai-label")).aiLabelAddon),
];
