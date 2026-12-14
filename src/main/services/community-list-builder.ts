import {
  FETCH_TIMEOUT_MS,
  fetchCommunityFeeds,
  readCommunityCache,
  writeCommunityCache,
  type CommunityFetch,
  type CommunityLog,
} from "../../addons/bundled/ai-label/community";
import type { CommunityWorkerMessage, CommunityWorkerSuccess } from "../../addons/bundled/ai-label/community-worker";
import { mainFetch } from "../net-fetch";

export type CommunityBuilderParentPort = {
  postMessage(message: CommunityWorkerMessage): void;
};

const workerLog: CommunityLog = {
  info: () => undefined,
  warn: () => undefined,
};

export async function buildCommunityListCacheFile(file: string, fetcher: CommunityFetch = mainFetch): Promise<CommunityWorkerSuccess> {
  const existing = await readCommunityCache(file, workerLog);
  const initialSources = existing?.sources ?? { zoundhub: [], lovedMusic: [], soulOverAiChannels: [] };
  const initialEtags = existing?.etags ?? {};
  const previousUpdatedAt = existing?.updatedAt ?? 0;

  const batch = await fetchCommunityFeeds({
    fetcher,
    etags: initialEtags,
    sources: initialSources,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    log: workerLog,
  });

  const updatedAt = batch.errors.length === 0 ? Date.now() : previousUpdatedAt;
  const shouldPersist = batch.shouldPersist || batch.errors.length === 0;
  if (shouldPersist) {
    await writeCommunityCache(file, { updatedAt, etags: batch.etags, sources: batch.sources }, workerLog);
  }

  return {
    hasSourceChanges: batch.hasSourceChanges,
    updatedAt,
    etags: batch.etags,
    errors: batch.errors,
    outcomes: batch.outcomes,
  };
}

const builderProcess: { parentPort?: CommunityBuilderParentPort } = process;

if (builderProcess.parentPort) {
  const parent = builderProcess.parentPort;
  const cachePath = process.argv[2];
  if (!cachePath) {
    parent.postMessage({ ok: false, error: "Community list cache path argument is missing" });
    process.exit(1);
  }
  void buildCommunityListCacheFile(cachePath)
    .then((result) => {
      parent.postMessage({ ok: true, result });
      process.exit(0);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      parent.postMessage({ ok: false, error: message });
      process.exit(1);
    });
}
