export const UPDATE_NOTICE_TIMEOUT_MS = 15_000;

export function fetchUpdateNotice(fetchImpl: (url: string, init: { signal: AbortSignal }) => Promise<Response>, url: string): Promise<Response> {
  return fetchImpl(url, { signal: AbortSignal.timeout(UPDATE_NOTICE_TIMEOUT_MS) });
}

export function createSingleFlight(): (start: () => Promise<void>) => Promise<void> {
  let current: Promise<void> | null = null;
  return (start) => {
    if (current) return current;
    const run = start().finally(() => {
      if (current === run) current = null;
    });
    current = run;
    return run;
  };
}

export function createPeriodicTimer() {
  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    start(callback: () => void, intervalMs: number): void {
      if (timer !== null) clearInterval(timer);
      timer = setInterval(callback, intervalMs);
    },
    stop(): void {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
