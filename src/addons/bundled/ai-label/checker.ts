import { isRecord } from "~shared/unknown";
import { isAiLabel, type AiLabel } from "./label";
import type { LabelCache } from "./cache";
import type { Track } from "./rules";

export const CHECK_TIMING = {
  gapMs: 1000,
  timeoutMs: 15_000,
  backoffBaseMs: 60_000,
  backoffMaxMs: 15 * 60_000,
  rateLimitedMs: 5 * 60_000,
  unknownRetryMs: 10 * 60_000,
} as const;

export type CheckTarget = Pick<Track, "videoId" | "artist">;

type Pending = { target: CheckTarget; isPinned: boolean; waiters: ((label: AiLabel) => void)[] };

type CheckerOptions = {
  check: (videoId: string, timeoutMs: number) => Promise<unknown>;
  cache: LabelCache;
  onLabel: (videoId: string, label: AiLabel) => void;
  log: { warn(...params: unknown[]): void; info(...params: unknown[]): void };
};

type Outcome = { kind: "label"; label: AiLabel } | { kind: "failed"; status: number | null; reason: string };

function readOutcome(result: unknown): Outcome {
  if (isRecord(result) && result.kind === "label" && isAiLabel(result.label)) return { kind: "label", label: result.label };
  if (isRecord(result) && result.kind === "http-error" && typeof result.status === "number")
    return { kind: "failed", status: result.status, reason: `http ${result.status}` };
  return { kind: "failed", status: null, reason: "unexpected reply" };
}

export type Checker = ReturnType<typeof createChecker>;

export function createChecker(options: CheckerOptions) {
  const queue: Pending[] = [];
  const unknownUntil = new Map<string, number>();
  let active: Pending | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let backoffUntil = 0;
  let failures = 0;
  let lastStartedAt = Number.NEGATIVE_INFINITY;
  let isDisposed = false;

  const known = (videoId: string): AiLabel | null => {
    const cached = options.cache.get(videoId);
    if (cached) return cached.label;
    const retryAt = unknownUntil.get(videoId);
    if (retryAt === undefined) return null;
    if (retryAt > Date.now()) return "unknown";
    unknownUntil.delete(videoId);
    return null;
  };

  const settle = (pending: Pending, label: AiLabel) => {
    for (const waiter of pending.waiters.splice(0)) waiter(label);
  };

  const failOpenPinned = () => {
    for (let index = queue.length - 1; index >= 0; index--) {
      const pending = queue[index];
      if (!pending?.isPinned) continue;
      queue.splice(index, 1);
      settle(pending, "unknown");
    }
  };

  const fail = (videoId: string, status: number | null, reason: string) => {
    failures++;
    let delay = Math.min(CHECK_TIMING.backoffMaxMs, CHECK_TIMING.backoffBaseMs * 2 ** (failures - 1));
    if (status === 429) delay = Math.max(delay, CHECK_TIMING.rateLimitedMs);
    backoffUntil = Date.now() + delay;
    options.log.warn(`AI label check for ${videoId} failed (${reason}); pausing checks for ${Math.round(delay / 1000)}s`);
    failOpenPinned();
  };

  const withTimeout = async (task: Promise<unknown>) => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        task,
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(() => reject(new Error("timed out")), CHECK_TIMING.timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  };

  const run = async (pending: Pending) => {
    const { videoId, artist } = pending.target;
    let label: AiLabel = "unknown";
    try {
      const outcome = readOutcome(await withTimeout(options.check(videoId, CHECK_TIMING.timeoutMs)));
      if (isDisposed) return;
      if (outcome.kind === "label") {
        failures = 0;
        label = outcome.label;
        if (label === "unknown") unknownUntil.set(videoId, Date.now() + CHECK_TIMING.unknownRetryMs);
        else options.cache.set(videoId, label, artist);
      } else {
        fail(videoId, outcome.status, outcome.reason);
      }
    } catch (error) {
      if (!isDisposed) fail(videoId, null, error instanceof Error ? error.message : String(error));
    } finally {
      active = null;
      settle(pending, label);
      if (!isDisposed) {
        if (label !== "unknown") options.onLabel(videoId, label);
        pump();
      }
    }
  };

  const pump = () => {
    if (isDisposed || active || timer || queue.length === 0) return;
    const now = Date.now();
    if (backoffUntil > now) failOpenPinned();
    const wait = Math.max(backoffUntil, lastStartedAt + CHECK_TIMING.gapMs) - now;
    if (queue.length === 0) return;
    if (wait > 0) {
      timer = setTimeout(() => {
        timer = null;
        pump();
      }, wait);
      return;
    }
    const next = queue.shift();
    if (!next) return;
    const label = known(next.target.videoId);
    if (label !== null) {
      settle(next, label);
      pump();
      return;
    }
    active = next;
    lastStartedAt = now;
    void run(next).catch((error: unknown) => options.log.warn("AI label check crashed", error));
  };

  return {
    want(targets: CheckTarget[]) {
      if (isDisposed) return;
      const wanted = new Map<string, CheckTarget>();
      for (const target of targets) if (!wanted.has(target.videoId) && known(target.videoId) === null) wanted.set(target.videoId, target);
      const pinned = queue.filter((pending) => pending.isPinned);
      const kept = new Set(pinned.map((pending) => pending.target.videoId));
      if (active) kept.add(active.target.videoId);
      const fresh = [...wanted.values()].filter((target) => !kept.has(target.videoId)).map((target) => ({ target, isPinned: false, waiters: [] }));
      queue.splice(0, queue.length, ...pinned, ...fresh);
      pump();
    },
    resolve(target: CheckTarget): Promise<AiLabel> {
      const label = known(target.videoId);
      if (label !== null || isDisposed) return Promise.resolve(label ?? "unknown");
      if (backoffUntil > Date.now()) return Promise.resolve("unknown");
      return new Promise<AiLabel>((resolve) => {
        if (active?.target.videoId === target.videoId) {
          active.waiters.push(resolve);
          return;
        }
        const index = queue.findIndex((pending) => pending.target.videoId === target.videoId);
        const pending = index >= 0 ? queue.splice(index, 1)[0] : undefined;
        const entry = pending ?? { target, isPinned: true, waiters: [] };
        entry.isPinned = true;
        entry.waiters.push(resolve);
        queue.unshift(entry);
        pump();
      });
    },
    get pendingCount() {
      return queue.length + (active ? 1 : 0);
    },
    dispose() {
      isDisposed = true;
      if (timer) clearTimeout(timer);
      timer = null;
      for (const pending of queue.splice(0)) settle(pending, "unknown");
      if (active) settle(active, "unknown");
    },
  };
}
