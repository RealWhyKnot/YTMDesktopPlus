import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getIPCPaths } from "../src/main/integrations/discord-presence/minimal-discord-client";
import { requireValue } from "./helpers/require-value";

function withPlatform<T>(platform: string, run: () => T): T {
  const original = requireValue(Object.getOwnPropertyDescriptor(process, "platform"));
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
  try {
    return run();
  } finally {
    Object.defineProperty(process, "platform", original);
  }
}

describe("getIPCPaths", () => {
  let runtimeDir = "";
  const originalRuntimeDir = process.env.XDG_RUNTIME_DIR;

  function runtimeDirContaining(...subdirectories: string[]): string {
    runtimeDir = mkdtempSync(path.join(tmpdir(), "ytmd-ipc-"));
    for (const subdirectory of subdirectories) {
      mkdirSync(path.join(runtimeDir, subdirectory), { recursive: true });
    }
    process.env.XDG_RUNTIME_DIR = runtimeDir;
    return runtimeDir;
  }

  afterEach(() => {
    if (originalRuntimeDir === undefined) delete process.env.XDG_RUNTIME_DIR;
    else process.env.XDG_RUNTIME_DIR = originalRuntimeDir;
    if (runtimeDir) rmSync(runtimeDir, { recursive: true, force: true });
    runtimeDir = "";
  });

  it("reaches a flatpak discord and skips layouts that are not installed", () => {
    const dir = runtimeDirContaining(path.join("app", "com.discordapp.Discord"));

    const paths = withPlatform("linux", getIPCPaths);

    expect(paths.slice(0, 2)).toEqual([`${dir}/discord-ipc-0`, `${dir}/app/com.discordapp.Discord/discord-ipc-0`]);
    expect(paths.some((candidate) => candidate.includes("snap.discord"))).toBe(false);
    expect(paths).toHaveLength(20);
  });

  it("reaches a snap discord", () => {
    const dir = runtimeDirContaining("snap.discord");

    expect(withPlatform("linux", getIPCPaths).slice(0, 2)).toEqual([`${dir}/discord-ipc-0`, `${dir}/snap.discord/discord-ipc-0`]);
  });

  it("falls back to the shared runtime dir alone", () => {
    const dir = runtimeDirContaining();

    expect(withPlatform("linux", getIPCPaths)).toEqual(Array.from({ length: 10 }, (_unused, id) => `${dir}/discord-ipc-${id}`));
  });

  it("uses named pipes on windows", () => {
    expect(withPlatform("win32", getIPCPaths)).toEqual(Array.from({ length: 10 }, (_unused, id) => String.raw`\\?\pipe\discord-ipc-${id}`));
  });
});

describe("test client IPC paths", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["YTMD_TEST", "1"],
    ["YTMD_TEST_PROFILE", String.raw`C:\profiles\smoke`],
  ])("offer no discord socket when %s is set", (variable, value) => {
    vi.stubEnv(variable, value);

    expect(withPlatform("win32", getIPCPaths)).toEqual([]);
    expect(withPlatform("linux", getIPCPaths)).toEqual([]);
  });
});
