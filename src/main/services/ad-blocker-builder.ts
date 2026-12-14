import { FiltersEngine, adsAndTrackingLists } from "@ghostery/adblocker-electron";
import { ENGINE_CONFIG, fetchFilterList, filterNetworkFilterList, writeCacheFile } from "../integrations/ad-blocker/cache";

export type AdBlockerBuilderResult = { ok: true } | { ok: false; error: string };

export type BuilderParentPort = {
  postMessage(message: AdBlockerBuilderResult): void;
};

export async function buildAdBlockerCacheFile(
  cachePath: string,
  fetchList: (url: string) => Promise<Response> = fetchFilterList,
  urls: readonly string[] = adsAndTrackingLists
): Promise<void> {
  const responses = await Promise.all(
    urls.map(async (url) => {
      const response = await fetchList(url);
      if (!response.ok) throw new Error(`Filter list request failed (${response.status}): ${url}`);
      return filterNetworkFilterList(await response.text());
    })
  );
  const engine = FiltersEngine.parse(responses.join("\n"), ENGINE_CONFIG);
  await writeCacheFile(cachePath, engine.serialize());
}

const builderProcess: { parentPort?: BuilderParentPort } = process;

if (builderProcess.parentPort) {
  const parent = builderProcess.parentPort;
  const cachePath = process.argv[2];
  if (!cachePath) {
    parent.postMessage({ ok: false, error: "Ad blocker cache path argument is missing" });
    process.exit(1);
  }
  void buildAdBlockerCacheFile(cachePath)
    .then(() => {
      parent.postMessage({ ok: true });
      process.exit(0);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      parent.postMessage({ ok: false, error: message });
      process.exit(1);
    });
}
