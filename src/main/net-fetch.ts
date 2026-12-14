import * as electron from "electron";

type OptionalElectronNet = {
  net?: { fetch?: typeof electron.net.fetch };
  app?: { isReady?: () => boolean };
};

export function mainFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  if (typeof process.versions.electron === "string") {
    const runtime: OptionalElectronNet = electron;
    const netFetch = runtime.net?.fetch;
    const isReady = runtime.app?.isReady;
    if (typeof netFetch === "function" && (typeof isReady !== "function" || isReady())) {
      return netFetch(typeof input === "string" || input instanceof URL ? input.toString() : input, init);
    }
  }
  return globalThis.fetch(input, init);
}
