import { beforeEach, describe, expect, it, vi } from "vitest";
import { isBoolean } from "../../src/shared/validation";

type Listener = (event: unknown, ...args: unknown[]) => void;

const ipc = vi.hoisted(() => {
  const processType = (process as { type?: string }).type;
  (process as { type?: string }).type = "renderer";
  const listeners = new Map<string, Listener[]>();
  return {
    processType,
    listeners,
    emit: (channel: string, ...args: unknown[]) => {
      for (const listener of (listeners.get(channel) ?? []).slice()) listener({}, ...args);
    },
    electron: {
      ipcRenderer: {
        on: (channel: string, listener: Listener) => {
          listeners.set(channel, [...(listeners.get(channel) ?? []), listener]);
        },
        removeListener: (channel: string, listener: Listener) => {
          const current = listeners.get(channel);
          if (!current) return;
          const index = current.indexOf(listener);
          if (index !== -1) current.splice(index, 1);
        },
        send: vi.fn(),
        invoke: vi.fn(),
      },
    },
  };
});

vi.mock("electron", () => ipc.electron);

import { Store } from "../../src/renderer/store-ipc/store";

(process as { type?: string }).type = ipc.processType;

type TestSchema = { enabled: boolean };

beforeEach(() => {
  ipc.listeners.clear();
});

describe("renderer Store", () => {
  it("delivers validated state changes and removes only the unsubscribed listener", () => {
    const store = new Store<TestSchema>({ enabled: isBoolean });
    const firstCalls: [TestSchema, TestSchema][] = [];
    const secondCalls: [TestSchema, TestSchema][] = [];

    const unsubscribeFirst = store.onDidAnyChange((next, prev) => firstCalls.push([next, prev]));
    const unsubscribeSecond = store.onDidAnyChange((next, prev) => secondCalls.push([next, prev]));

    expect(ipc.listeners.get("settings:stateChanged")).toHaveLength(2);

    ipc.emit("settings:stateChanged", { enabled: true }, { enabled: false });
    unsubscribeFirst();
    expect(ipc.listeners.get("settings:stateChanged")).toHaveLength(1);

    ipc.emit("settings:stateChanged", { enabled: false }, { enabled: true });
    unsubscribeSecond();
    expect(ipc.listeners.get("settings:stateChanged")).toHaveLength(0);

    ipc.emit("settings:stateChanged", { enabled: true }, { enabled: false });

    expect(firstCalls).toEqual([[{ enabled: true }, { enabled: false }]]);
    expect(secondCalls).toEqual([
      [{ enabled: true }, { enabled: false }],
      [{ enabled: false }, { enabled: true }],
    ]);
  });

  it("rejects invalid settings state payloads", () => {
    const store = new Store<TestSchema>({ enabled: isBoolean });
    const unsubscribe = store.onDidAnyChange(() => undefined);

    expect(() => ipc.emit("settings:stateChanged", { enabled: "nope" }, { enabled: false })).toThrow(TypeError);
    unsubscribe();
  });
});
