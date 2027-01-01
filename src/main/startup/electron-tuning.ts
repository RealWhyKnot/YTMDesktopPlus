export const DISABLED_CHROMIUM_FEATURES = [
  "SpareRendererForSitePerProcess",
  "AutofillServerCommunication",
  "Translate",
  "MediaRouter",
  "LoadMediaRouterComponentExtension",
  "GlobalMediaControls",
  "OptimizationHints",
  "OptimizationGuideModelDownloading",
  "OptimizationHintsFetching",
  "OptimizationTargetPrediction",
  "InterestFeedContentSuggestions",
  "BackForwardCache",
  "Prerender2",
  "DIPS",
  "SharedStorageAPI",
  "CompressionDictionaryTransport",
  "CompressionDictionaryTransportBackend",
  "PrivacySandboxAdsAPIsOverride",
  "AttributionReportingCrossAppWeb",
  "BrowsingTopics",
  "Fledge",
  "InterestGroupStorage",
  "HeavyAdIntervention",
  "LiveCaption",
  "UseEcoQoSForBackgroundProcess",
] as const;

const V8_STARTUP_FLAGS: readonly string[] = [];

type SwitchEntry = readonly [name: string, value?: string];

const STARTUP_SWITCHES: readonly SwitchEntry[] = [
  ["disable-background-networking"],
  ["disable-component-update"],
  ["disable-sync"],
  ["disable-domain-reliability"],
  ["disable-client-side-phishing-detection"],
  ["disable-default-apps"],
  ["disable-speech-api"],
  ["disable-renderer-backgrounding"],
  ["disable-backgrounding-occluded-windows"],
  ["no-pings"],
  ["num-raster-threads", "1"],
  ["disk-cache-size", "268435456"],
  ["media-cache-size", "104857600"],
];

const DEFAULT_PRECONNECT_SOCKETS = 4;

export type StartupCommandLine = {
  hasSwitch(name: string): boolean;
  getSwitchValue(name: string): string;
  appendSwitch(name: string, value?: string): void;
};

export type AppStartupTarget = {
  commandLine: StartupCommandLine;
  disableHardwareAcceleration(): void;
};

export type AppStartupOptions = {
  disableHardwareAcceleration: boolean;
  enableSpeakerFill: boolean;
};

export type TunableSession = {
  setSpellCheckerEnabled?: (isEnabled: boolean) => void;
  preconnect?: (options: { url: string; numSockets?: number }) => void;
};

export type PreconnectTarget = {
  url: string;
  numSockets?: number;
};

export type TuneSessionOptions = {
  preconnectUrl?: string;
  preconnectSockets?: number;
  preconnectUrls?: readonly PreconnectTarget[];
};

export function applyElectronStartupSwitches(commandLine: StartupCommandLine): void {
  const existingFeatures = commandLine
    .getSwitchValue("disable-features")
    .split(",")
    .map((feature) => feature.trim())
    .filter((feature) => feature.length > 0);
  const mergedFeatures = [...new Set([...existingFeatures, ...DISABLED_CHROMIUM_FEATURES])];
  commandLine.appendSwitch("disable-features", mergedFeatures.join(","));

  for (const [name, value] of STARTUP_SWITCHES) {
    if (commandLine.hasSwitch(name)) continue;
    if (value === undefined) {
      commandLine.appendSwitch(name);
    } else {
      commandLine.appendSwitch(name, value);
    }
  }

  const existingJsFlags = commandLine
    .getSwitchValue("js-flags")
    .split(/\s+/)
    .map((flag) => flag.trim())
    .filter((flag) => flag.length > 0);
  const mergedJsFlags = [...new Set([...existingJsFlags, ...V8_STARTUP_FLAGS])];
  if (mergedJsFlags.length > 0) {
    commandLine.appendSwitch("js-flags", mergedJsFlags.join(" "));
  }
}

export function tuneSession(targetSession: TunableSession, options?: TuneSessionOptions): void {
  targetSession.setSpellCheckerEnabled?.(false);
  if (options?.preconnectUrl) {
    targetSession.preconnect?.({
      url: options.preconnectUrl,
      numSockets: options.preconnectSockets ?? DEFAULT_PRECONNECT_SOCKETS,
    });
  }
  if (options?.preconnectUrls) {
    for (const target of options.preconnectUrls) {
      targetSession.preconnect?.({
        url: target.url,
        numSockets: target.numSockets ?? DEFAULT_PRECONNECT_SOCKETS,
      });
    }
  }
}

export function configureLibuvThreadpool(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): void {
  if (platform !== "win32") return;
  const current = env.UV_THREADPOOL_SIZE?.trim();
  if (current !== undefined && current !== "") return;
  env.UV_THREADPOOL_SIZE = "1";
}

export function configureElectronStartup(targetApp: AppStartupTarget, options: AppStartupOptions): void {
  applyElectronStartupSwitches(targetApp.commandLine);
  if (options.disableHardwareAcceleration) {
    targetApp.disableHardwareAcceleration();
  }
  if (options.enableSpeakerFill) {
    targetApp.commandLine.appendSwitch("try-supported-channel-layouts");
  }
}
