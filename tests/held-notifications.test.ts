import { afterEach, describe, expect, it, vi } from "vitest";
import { HELD_NOTIFICATION_LIMIT, holdNotificationInTestRun } from "../src/main/test-seams";

vi.mock("electron", () => ({ app: { isPackaged: false } }));

const held = (): unknown => Reflect.get(globalThis, "__ytmdHeldNotifications");

describe("holdNotificationInTestRun", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lets a normal launch show its notifications", () => {
    vi.stubEnv("YTMD_TEST", "");
    expect(holdNotificationInTestRun({ title: "Skipped an AI song" })).toBe(false);
  });

  it("lets a visible test run show its notifications", () => {
    vi.stubEnv("YTMD_TEST", "1");
    vi.stubEnv("YTMD_TEST_VISIBLE", "1");
    expect(holdNotificationInTestRun({ title: "Skipped an AI song" })).toBe(false);
  });

  it("keeps a hidden test run's notifications off the desktop and keeps their click handlers", () => {
    vi.stubEnv("YTMD_TEST", "1");
    vi.stubEnv("YTMD_TEST_VISIBLE", "");
    const onClick = vi.fn();
    expect(holdNotificationInTestRun({ title: "Skipped an AI song", body: "Song", onClick })).toBe(true);
    const list = held();
    if (!Array.isArray(list)) throw new Error("held notifications are not exposed");
    const last: unknown = list.at(-1);
    const click: unknown = typeof last === "object" && last !== null ? Reflect.get(last, "onClick") : undefined;
    if (typeof click !== "function") throw new Error("held notification lost its click handler");
    Reflect.apply(click, undefined, []);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("keeps only the most recent held notifications", () => {
    vi.stubEnv("YTMD_TEST", "1");
    vi.stubEnv("YTMD_TEST_VISIBLE", "");
    for (let index = 0; index < HELD_NOTIFICATION_LIMIT + 5; index++) holdNotificationInTestRun({ title: `notice ${index}` });
    const list = held();
    expect(Array.isArray(list) ? list.length : -1).toBe(HELD_NOTIFICATION_LIMIT);
  });
});
