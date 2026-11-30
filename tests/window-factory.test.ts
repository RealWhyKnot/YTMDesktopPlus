import { afterEach, describe, expect, it, vi } from "vitest";

const BrowserWindow = vi.hoisted(() =>
  vi.fn(function fakeWindow(_options: object) {
    return { show: vi.fn(), webContents: { setWindowOpenHandler: vi.fn(), on: vi.fn() } };
  })
);

vi.mock("electron", () => ({ app: { isPackaged: false }, BrowserWindow, shell: { openExternal: vi.fn() } }));
vi.mock("../src/main/stall-watch", () => ({ stallTasks: { timeSync: <Result>(_label: string, run: () => Result) => run() } }));

import { createAppWindow, isDevServerUrl } from "../src/main/windows/window-factory";

describe("isDevServerUrl", () => {
  it("accepts the local Vite dev server", () => {
    expect(isDevServerUrl("http://localhost:5173/windows/main/index.html")).toBe(true);
    expect(isDevServerUrl("http://localhost/")).toBe(true);
  });

  it("refuses hosts that only start with localhost", () => {
    expect(isDevServerUrl("http://localhost.evil.com/")).toBe(false);
    expect(isDevServerUrl("http://localhost@evil.com/")).toBe(false);
    expect(isDevServerUrl("http://localhostevil.com/")).toBe(false);
    expect(isDevServerUrl("https://evil.com/?http://localhost")).toBe(false);
    expect(isDevServerUrl("file:///C:/app/index.html")).toBe(false);
    expect(isDevServerUrl("not a url")).toBe(false);
  });
});

describe("createAppWindow", () => {
  const lastWindow = () => {
    const created: unknown = BrowserWindow.mock.results.at(-1)?.value;
    if (!created || typeof created !== "object" || !("show" in created)) throw new Error("No window was created");
    return created;
  };
  const lastOptions = (): object => {
    const options = BrowserWindow.mock.lastCall?.[0];
    if (!options) throw new Error("No window options were passed");
    return options;
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("passes the caller's options through untouched outside a test run", () => {
    vi.stubEnv("YTMD_TEST", "");
    createAppWindow({ width: 640, height: 480 });

    expect("show" in lastOptions()).toBe(false);
    expect(lastWindow().show).not.toHaveBeenCalled();
  });

  it("creates a test run window hidden and shows it through the offscreen seam", () => {
    vi.stubEnv("YTMD_TEST", "1");
    vi.stubEnv("YTMD_TEST_VISIBLE", "");
    createAppWindow({ width: 640, height: 480 });

    expect(BrowserWindow).toHaveBeenLastCalledWith(expect.objectContaining({ show: false, width: 640 }));
    expect(lastWindow().show).toHaveBeenCalledTimes(1);
  });

  it("keeps a test run window hidden when the caller asks for that", () => {
    vi.stubEnv("YTMD_TEST", "1");
    vi.stubEnv("YTMD_TEST_VISIBLE", "");
    createAppWindow({ show: false });

    expect(BrowserWindow).toHaveBeenLastCalledWith(expect.objectContaining({ show: false }));
    expect(lastWindow().show).not.toHaveBeenCalled();
  });

  it("leaves a test run window alone when the run asks to see windows", () => {
    vi.stubEnv("YTMD_TEST", "1");
    vi.stubEnv("YTMD_TEST_VISIBLE", "1");
    createAppWindow({ width: 640 });

    expect("show" in lastOptions()).toBe(false);
    expect(lastWindow().show).not.toHaveBeenCalled();
  });
});
