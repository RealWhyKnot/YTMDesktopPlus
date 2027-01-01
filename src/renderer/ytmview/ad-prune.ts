import type { AdPruneContract } from "~shared/ad-contract";

export function installAdPrune(isEnabled: boolean, contract: AdPruneContract): void {
  type PruneState = { enabled: boolean; count: number; reported: boolean; unknown: string[] };
  type PruneWindow = {
    __ytmdAdPrune?: PruneState;
    ytmd?: {
      sendAdBlockEvent?: (kind: string, detail?: unknown) => void;
      reportContractMiss?: (what: string, detail?: unknown) => void;
    };
  };
  const pruneWindow: PruneWindow = window as typeof window & PruneWindow;

  if (pruneWindow.__ytmdAdPrune) {
    pruneWindow.__ytmdAdPrune.enabled = isEnabled;
    return;
  }

  const adKeys = contract.keys;
  const adKeySet = new Set<string>(adKeys);
  const markers = contract.markers;
  const unknownAdKey = new RegExp(contract.unknownKeyPattern);
  const unknownSet = new Set<string>();
  const nativeParse = JSON.parse;

  const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

  const pruneObject = (record: Record<string, unknown>, removed: string[] | null): string[] | null => {
    for (const key of adKeys) {
      if (!(key in record)) continue;
      if (!Reflect.deleteProperty(record, key)) throw new TypeError(`Cannot delete property '${key}'`);
      removed ??= [];
      removed.push(key);
    }
    return removed;
  };

  const auditObject = (record: Record<string, unknown>): void => {
    for (const marker of markers) {
      if (!(marker in record)) return;
    }

    for (const key in record) {
      if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
      if (!unknownAdKey.test(key) || adKeySet.has(key) || unknownSet.has(key)) continue;
      unknownSet.add(key);
      state.unknown.push(key);
      pruneWindow.ytmd?.reportContractMiss?.(`player response ad key ${key}`);
    }
  };

  let activeNativeParse = nativeParse;
  const wrappedParse = function (text: string, reviver?: (this: unknown, key: string, value: unknown) => unknown): unknown {
    const result: unknown = activeNativeParse(text, reviver);
    if (!isPruneEnabled || !isRecord(result)) return result;

    try {
      const nestedRaw = result.playerResponse;
      const nested = isRecord(nestedRaw) ? nestedRaw : null;
      let removed = pruneObject(result, null);
      if (nested !== null) removed = pruneObject(nested, removed);

      if (removed !== null) {
        state.count++;
        if (!state.reported) {
          state.reported = true;
          pruneWindow.ytmd?.sendAdBlockEvent?.("pruned", removed);
        }
      }

      auditObject(result);
      if (nested !== null) auditObject(nested);
    } catch (error) {
      console.warn("ad-prune: operation failed", error);
    }

    return result;
  };

  let isPruneEnabled = false;
  let isHookedInChain = false;
  const syncHook = (isNext: boolean): void => {
    isPruneEnabled = isNext;
    if (isNext) {
      if (!isHookedInChain) {
        activeNativeParse = JSON.parse;
        JSON.parse = wrappedParse;
        isHookedInChain = true;
      }
    } else if (JSON.parse === wrappedParse) {
      JSON.parse = activeNativeParse;
      isHookedInChain = false;
    }
  };

  const state: PruneState = {
    enabled: false,
    count: 0,
    reported: false,
    unknown: [],
  };
  Object.defineProperty(state, "enabled", {
    enumerable: true,
    configurable: true,
    get: () => isPruneEnabled,
    set: (isNext: boolean) => {
      syncHook(isNext);
    },
  });
  pruneWindow.__ytmdAdPrune = state;
  syncHook(isEnabled);
}
