import { describe, expect, it, vi } from "vitest";

const BrowserWindow = vi.hoisted(() =>
  vi.fn(function fakeWindow() {
    return { webContents: { setWindowOpenHandler: vi.fn(), on: vi.fn() } };
  })
);

vi.mock("electron", () => ({ BrowserWindow, shell: { openExternal: vi.fn() } }));
vi.mock("../src/main/stall-watch", () => ({ stallTasks: { timeSync: <T>(_label: string, run: () => T) => run() } }));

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
  it("creates windows hidden so callers decide how they appear", () => {
    createAppWindow({ width: 640, height: 480 });
    expect(BrowserWindow).toHaveBeenLastCalledWith(expect.objectContaining({ show: false, width: 640 }));
  });

  it("still lets a caller ask for a visible window", () => {
    createAppWindow({ show: true });
    expect(BrowserWindow).toHaveBeenLastCalledWith(expect.objectContaining({ show: true }));
  });
});
