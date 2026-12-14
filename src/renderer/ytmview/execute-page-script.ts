import { ipcRenderer, webFrame, type IpcRendererEvent } from "electron";
import type { Guard } from "~shared/validation";

type PageScriptFn = (...args: unknown[]) => unknown;

const MAX_COMPILED_SCRIPTS = 64;
const compiledScripts = new Map<string, Promise<PageScriptFn>>();

export function executePageScript(source: string): Promise<PageScriptFn> {
  const cached = compiledScripts.get(source);
  if (cached !== undefined) return cached;

  const pending: Promise<PageScriptFn> = webFrame
    .executeJavaScript(source)
    .then((script: unknown) => {
      if (typeof script !== "function") throw new TypeError("Expected a callable page script");
      return (...args: unknown[]): unknown => Reflect.apply(script, undefined, args);
    })
    .catch((error: unknown) => {
      if (compiledScripts.get(source) === pending) compiledScripts.delete(source);
      throw error;
    });

  if (compiledScripts.size >= MAX_COMPILED_SCRIPTS) {
    const oldest = compiledScripts.keys().next().value;
    if (oldest !== undefined) compiledScripts.delete(oldest);
  }
  compiledScripts.set(source, pending);
  return pending;
}

export async function readPageValue<T>(source: string, guard: Guard<T>): Promise<T> {
  const value = (await executePageScript(source))();
  if (!guard(value)) throw new TypeError("Invalid page script result");
  return value;
}

export function onAsyncMessage(channel: string, listener: (event: IpcRendererEvent, ...args: unknown[]) => Promise<void>): void {
  ipcRenderer.on(channel, (event, ...args: unknown[]) => {
    void listener(event, ...args).catch((error: unknown) => console.warn(`IPC handler failed: ${channel}`, error));
  });
}
