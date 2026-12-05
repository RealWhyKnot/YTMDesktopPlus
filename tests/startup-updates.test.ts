import log from "electron-log";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LAUNCH_UPDATE_POLL_MS, LAUNCH_UPDATE_TIMEOUT_MS, waitForLaunchUpdateCheck } from "../src/main/startup/addons-and-updates";

describe("waitForLaunchUpdateCheck", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("clears the poll interval and timeout timer once the check finishes", async () => {
    vi.useFakeTimers();
    const context = { isAppLaunchUpdateCheck: true };
    const check = vi.fn();

    const pending = waitForLaunchUpdateCheck(context, check);
    expect(check).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(2);

    await vi.advanceTimersByTimeAsync(LAUNCH_UPDATE_POLL_MS);
    context.isAppLaunchUpdateCheck = false;
    await vi.advanceTimersByTimeAsync(LAUNCH_UPDATE_POLL_MS);
    await pending;

    expect(vi.getTimerCount()).toBe(0);
  });

  it("times out, clears isAppLaunchUpdateCheck, and removes all timers if the updater never settles", async () => {
    vi.useFakeTimers();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const context = { isAppLaunchUpdateCheck: true };

    const pending = waitForLaunchUpdateCheck(context, () => undefined);
    await vi.advanceTimersByTimeAsync(LAUNCH_UPDATE_TIMEOUT_MS);
    await pending;

    expect(context.isAppLaunchUpdateCheck).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(warnSpy).toHaveBeenCalledWith("Launch update check timed out; continuing startup");
  });

  it("resolves immediately without leaving timers when the check finishes synchronously", async () => {
    vi.useFakeTimers();
    const context = { isAppLaunchUpdateCheck: true };

    await waitForLaunchUpdateCheck(context, () => {
      context.isAppLaunchUpdateCheck = false;
    });

    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears isAppLaunchUpdateCheck and logs a warning if checkForUpdates throws synchronously", async () => {
    vi.useFakeTimers();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const context = { isAppLaunchUpdateCheck: true };
    const boom = new Error("updater unavailable");

    await waitForLaunchUpdateCheck(context, () => {
      throw boom;
    });

    expect(context.isAppLaunchUpdateCheck).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(warnSpy).toHaveBeenCalledWith("Auto-update check failed to start", boom);
  });
});
