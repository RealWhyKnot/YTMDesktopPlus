import { existsSync } from "node:fs";
import path from "node:path";
import type { UtilityProcess } from "electron";
import { isRecord } from "~shared/unknown";

export type CommunitySourceOutcome = "updated" | "304" | "failed";

export type CommunityWorkerEtags = {
  zoundhub?: string;
  soulOverAi?: string;
};

export type CommunityWorkerSuccess = {
  hasSourceChanges: boolean;
  updatedAt: number;
  etags: CommunityWorkerEtags;
  errors: string[];
  outcomes: {
    zoundhub: CommunitySourceOutcome;
    lovedMusic: CommunitySourceOutcome;
    soulOverAi: CommunitySourceOutcome;
  };
};

export type CommunityWorkerMessage = { ok: true; result: CommunityWorkerSuccess } | { ok: false; error: string };

const WORKER_FILE_NAME = "community-list-builder.cjs";

function isSourceOutcome(value: unknown): value is CommunitySourceOutcome {
  return value === "updated" || value === "304" || value === "failed";
}

function parseEtags(value: unknown): CommunityWorkerEtags | null {
  if (!isRecord(value)) return null;
  if (value.zoundhub !== undefined && typeof value.zoundhub !== "string") return null;
  if (value.soulOverAi !== undefined && typeof value.soulOverAi !== "string") return null;
  return {
    ...(typeof value.zoundhub === "string" && value.zoundhub !== "" ? { zoundhub: value.zoundhub } : {}),
    ...(typeof value.soulOverAi === "string" && value.soulOverAi !== "" ? { soulOverAi: value.soulOverAi } : {}),
  };
}

function parseWorkerSuccess(value: unknown): CommunityWorkerSuccess | null {
  if (!isRecord(value)) return null;
  if (typeof value.hasSourceChanges !== "boolean") return null;
  if (typeof value.updatedAt !== "number" || !Number.isFinite(value.updatedAt)) return null;
  const etags = parseEtags(value.etags);
  if (etags === null) return null;
  if (!Array.isArray(value.errors) || !value.errors.every((entry): entry is string => typeof entry === "string")) return null;
  if (!isRecord(value.outcomes)) return null;
  const { zoundhub, lovedMusic, soulOverAi } = value.outcomes;
  if (!isSourceOutcome(zoundhub) || !isSourceOutcome(lovedMusic) || !isSourceOutcome(soulOverAi)) return null;
  return {
    hasSourceChanges: value.hasSourceChanges,
    updatedAt: value.updatedAt,
    etags,
    errors: value.errors,
    outcomes: { zoundhub, lovedMusic, soulOverAi },
  };
}

function resolveWorkerPath(): string | null {
  if (typeof process.versions.electron !== "string") return null;
  const candidate = path.join(__dirname, WORKER_FILE_NAME);
  return existsSync(candidate) ? candidate : null;
}

export function canUseCommunityWorker(): boolean {
  return resolveWorkerPath() !== null;
}

export async function runCommunityWorker(file: string, signal: AbortSignal, timeoutMs: number): Promise<CommunityWorkerSuccess | null> {
  const workerPath = resolveWorkerPath();
  if (workerPath === null) return null;
  const isAborted = () => signal.aborted;
  if (isAborted()) return null;

  const { utilityProcess } = await import("electron");
  if (isAborted()) return null;

  return new Promise<CommunityWorkerSuccess | null>((resolve) => {
    let isSettled = false;
    let child: UtilityProcess | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: CommunityWorkerSuccess | null) => {
      if (isSettled) return;
      isSettled = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      signal.removeEventListener("abort", onAbort);
      resolve(result);
    };

    const onAbort = () => {
      child?.kill();
      finish(null);
    };

    signal.addEventListener("abort", onAbort, { once: true });

    let spawned: UtilityProcess;
    try {
      spawned = utilityProcess.fork(workerPath, [file], { serviceName: "YTMDesktop+ Community List Updater" });
      child = spawned;
    } catch {
      finish(null);
      return;
    }

    timer = setTimeout(() => {
      spawned.kill();
      finish(null);
    }, timeoutMs);

    spawned.once("message", (message: unknown) => {
      if (isRecord(message) && message.ok === true) {
        finish(parseWorkerSuccess(message.result));
      } else {
        finish(null);
      }
    });

    spawned.once("exit", () => {
      finish(null);
    });
  });
}
