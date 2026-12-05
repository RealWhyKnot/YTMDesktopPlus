import { describe, expect, it, vi } from "vitest";
import {
  applyElectronStartupSwitches,
  configureElectronStartup,
  DISABLED_CHROMIUM_FEATURES,
  tuneSession,
  type StartupCommandLine,
  type TunableSession,
} from "../src/main/startup/electron-tuning";

function makeCommandLine(initialSwitches: Record<string, string | undefined> = {}) {
  const switches = new Map<string, string>(Object.entries(initialSwitches).map(([name, value]) => [name, value ?? ""]));
  const appendSwitch = vi.fn((name: string, value?: string) => {
    switches.set(name, value ?? "");
  });
  const commandLine: StartupCommandLine = {
    hasSwitch: (name) => switches.has(name),
    getSwitchValue: (name) => switches.get(name) ?? "",
    appendSwitch,
  };
  return { commandLine, switches, appendSwitch };
}

describe("applyElectronStartupSwitches", () => {
  it("applies all expected startup switches and disabled Chromium features", () => {
    const { commandLine, switches, appendSwitch } = makeCommandLine();

    applyElectronStartupSwitches(commandLine);

    const disabledFeatures = switches.get("disable-features")?.split(",") ?? [];
    for (const feature of DISABLED_CHROMIUM_FEATURES) {
      expect(disabledFeatures).toContain(feature);
    }
    expect(disabledFeatures).not.toContain("HardwareMediaKeyHandling");
    expect(disabledFeatures).not.toContain("CalculateNativeWinOcclusion");

    expect(appendSwitch).toHaveBeenCalledWith("disable-background-networking");
    expect(appendSwitch).toHaveBeenCalledWith("disable-component-update");
    expect(appendSwitch).toHaveBeenCalledWith("disable-sync");
    expect(appendSwitch).toHaveBeenCalledWith("disable-domain-reliability");
    expect(appendSwitch).toHaveBeenCalledWith("disable-client-side-phishing-detection");
    expect(appendSwitch).toHaveBeenCalledWith("disable-default-apps");
    expect(appendSwitch).toHaveBeenCalledWith("disable-speech-api");
    expect(appendSwitch).toHaveBeenCalledWith("no-pings");
    expect(appendSwitch).toHaveBeenCalledWith("disk-cache-size", "104857600");
    expect(appendSwitch).toHaveBeenCalledWith("media-cache-size", "52428800");
    expect(switches.get("js-flags")).toBe("--optimize-for-size");
  });

  it("preserves and deduplicates existing disable-features entries", () => {
    const { commandLine, switches } = makeCommandLine({
      "disable-features": "CustomFeature, Translate, CustomFeature , ,MediaRouter",
    });

    applyElectronStartupSwitches(commandLine);

    const disabledFeatures = switches.get("disable-features")?.split(",") ?? [];
    const remaining = DISABLED_CHROMIUM_FEATURES.filter((feature) => feature !== "Translate" && feature !== "MediaRouter");
    expect(disabledFeatures).toEqual(["CustomFeature", "Translate", "MediaRouter", ...remaining]);
    expect(new Set(disabledFeatures).size).toBe(disabledFeatures.length);
  });

  it("does not overwrite switches that are already present", () => {
    const { commandLine, switches, appendSwitch } = makeCommandLine({
      "disk-cache-size": "209715200",
      "disable-sync": "",
    });

    applyElectronStartupSwitches(commandLine);

    expect(switches.get("disk-cache-size")).toBe("209715200");
    expect(appendSwitch).not.toHaveBeenCalledWith("disk-cache-size", "104857600");
    expect(appendSwitch).not.toHaveBeenCalledWith("disable-sync");
    expect(appendSwitch).toHaveBeenCalledWith("media-cache-size", "52428800");
  });

  it("merges and deduplicates existing js-flags entries", () => {
    const { commandLine, switches } = makeCommandLine({
      "js-flags": "--max-old-space-size=512 --optimize-for-size",
    });

    applyElectronStartupSwitches(commandLine);

    expect(switches.get("js-flags")).toBe("--max-old-space-size=512 --optimize-for-size");
  });
});

describe("tuneSession", () => {
  it("disables the spellchecker and skips preconnect when no URL is provided", () => {
    const setSpellCheckerEnabled = vi.fn();
    const preconnect = vi.fn();
    const targetSession: TunableSession = { setSpellCheckerEnabled, preconnect };

    tuneSession(targetSession);

    expect(setSpellCheckerEnabled).toHaveBeenCalledWith(false);
    expect(preconnect).not.toHaveBeenCalled();
  });

  it("preconnects with default socket count when a preconnect URL is provided", () => {
    const setSpellCheckerEnabled = vi.fn();
    const preconnect = vi.fn();
    const targetSession: TunableSession = { setSpellCheckerEnabled, preconnect };

    tuneSession(targetSession, { preconnectUrl: "https://music.youtube.com" });

    expect(setSpellCheckerEnabled).toHaveBeenCalledWith(false);
    expect(preconnect).toHaveBeenCalledWith({ url: "https://music.youtube.com", numSockets: 4 });
  });

  it("uses the custom preconnect socket count when specified", () => {
    const setSpellCheckerEnabled = vi.fn();
    const preconnect = vi.fn();
    const targetSession: TunableSession = { setSpellCheckerEnabled, preconnect };

    tuneSession(targetSession, { preconnectUrl: "https://music.youtube.com", preconnectSockets: 2 });

    expect(preconnect).toHaveBeenCalledWith({ url: "https://music.youtube.com", numSockets: 2 });
  });

  it("handles minimal session mocks without spellchecker or preconnect methods", () => {
    const targetSession: TunableSession = {};

    expect(() => tuneSession(targetSession, { preconnectUrl: "https://music.youtube.com" })).not.toThrow();
  });
});

describe("configureElectronStartup", () => {
  it("applies startup switches and conditional hardware acceleration and speaker fill flags", () => {
    const { commandLine, appendSwitch } = makeCommandLine();
    const disableHardwareAcceleration = vi.fn();

    configureElectronStartup({ commandLine, disableHardwareAcceleration }, { disableHardwareAcceleration: true, enableSpeakerFill: true });

    expect(disableHardwareAcceleration).toHaveBeenCalledOnce();
    expect(appendSwitch).toHaveBeenCalledWith("try-supported-channel-layouts");
    expect(appendSwitch).toHaveBeenCalledWith("no-pings");
  });

  it("skips hardware acceleration disable and speaker fill when disabled", () => {
    const { commandLine, appendSwitch } = makeCommandLine();
    const disableHardwareAcceleration = vi.fn();

    configureElectronStartup({ commandLine, disableHardwareAcceleration }, { disableHardwareAcceleration: false, enableSpeakerFill: false });

    expect(disableHardwareAcceleration).not.toHaveBeenCalled();
    expect(appendSwitch).not.toHaveBeenCalledWith("try-supported-channel-layouts");
  });
});
