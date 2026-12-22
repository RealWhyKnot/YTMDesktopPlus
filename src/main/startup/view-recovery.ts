export const LOAD_RETRY_DELAYS_MS = [2000, 5000, 10_000, 20_000, 30_000] as const;
export const CRASH_WINDOW_MS = 60_000;
export const MAX_CRASHES_IN_WINDOW = 3;

const LAST_RETRY_DELAY_MS = 30_000;
const TRANSIENT_NET_ERRORS = new Set([-7, -15, -21, -324, -331, -337, -352, -356]);

export function isTransientLoadError(errorCode: number): boolean {
  const isConnectionError = errorCode <= -100 && errorCode > -200;
  const isDnsError = errorCode <= -800 && errorCode > -900;
  return isConnectionError || isDnsError || TRANSIENT_NET_ERRORS.has(errorCode);
}

export function createLoadRetry(reload: (url: string) => void) {
  let attempts = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const schedule = (errorCode: number, url: string): number | null => {
    cancel();
    if (!isTransientLoadError(errorCode)) return null;
    const delay = LOAD_RETRY_DELAYS_MS[attempts] ?? LAST_RETRY_DELAY_MS;
    attempts++;
    timer = setTimeout(() => {
      timer = null;
      reload(url);
    }, delay);
    return delay;
  };

  return { schedule, cancel };
}

export function createCrashLimiter(now: () => number = Date.now) {
  let crashes: number[] = [];
  return {
    canRecover(): boolean {
      const time = now();
      crashes = [...crashes.filter((crashedAt) => time - crashedAt < CRASH_WINDOW_MS), time];
      return crashes.length <= MAX_CRASHES_IN_WINDOW;
    },
  };
}
