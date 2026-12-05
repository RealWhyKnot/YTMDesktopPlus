import { EventEmitter } from "node:events";
import type { MessagePortMain } from "electron";
import { vi } from "vitest";

export type FakeMessagePort = EventEmitter & {
  postMessage: ReturnType<typeof vi.fn<MessagePortMain["postMessage"]>>;
  start: ReturnType<typeof vi.fn<() => void>>;
  close: ReturnType<typeof vi.fn<() => void>>;
};

export function fakeMessagePort(): FakeMessagePort {
  return Object.assign(new EventEmitter(), {
    postMessage: vi.fn<MessagePortMain["postMessage"]>(),
    start: vi.fn<() => void>(),
    close: vi.fn<() => void>(),
  });
}
