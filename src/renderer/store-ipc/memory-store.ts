import { ipcRenderer } from "electron";
import { partialObjectOf, type GuardMap } from "~shared/validation";

if (process.type !== "renderer") {
  throw new Error("This module can only be used from the renderer process");
}

type StateCallback<TSchema> = (newState: Partial<TSchema>, oldState: Partial<TSchema>) => void;

export type MemoryStoreOptions = {
  lazySubscribe?: boolean;
};

export class MemoryStore<TSchema extends Record<string, unknown>> {
  private state: Partial<TSchema> | null = null;
  private readonly guards: GuardMap<TSchema>;
  private callbacks: StateCallback<TSchema>[] = [];
  private isSubscribed = false;
  private readyPromise: Promise<Partial<TSchema>> | null = null;
  private resolveReady: ((state: Partial<TSchema>) => void) | null = null;

  constructor(guards: GuardMap<TSchema>, options?: MemoryStoreOptions) {
    this.guards = guards;
    const isState = partialObjectOf(guards);
    ipcRenderer.on("memoryStore:state", (_event, state: unknown) => {
      if (!isState(state)) throw new TypeError("Invalid memory state");
      this.state = state;
      if (this.resolveReady !== null) {
        const resolve = this.resolveReady;
        this.resolveReady = null;
        resolve(state);
      }
    });
    ipcRenderer.on("memoryStore:stateChanged", (_event, key: string, value: unknown) => {
      if (this.state === null) return;
      if (value !== undefined && Object.hasOwn(this.guards, key)) {
        const guard = this.guards[key];
        if (guard !== undefined && !guard(value)) throw new TypeError(`Invalid memory value: ${key}`);
      }
      const oldState = this.state;
      const state: Partial<TSchema> = { ...oldState, [key]: value };
      this.state = state;
      for (const callback of this.callbacks.slice()) {
        callback(this.state, oldState);
      }
    });
    if (!options?.lazySubscribe) this.ensureSubscribed();
  }

  private ensureSubscribed() {
    if (this.isSubscribed) return;
    this.isSubscribed = true;
    ipcRenderer.send("memoryStore:subscribe");
  }

  public ready(): Promise<Partial<TSchema>> {
    this.ensureSubscribed();
    if (this.state !== null) return Promise.resolve(this.state);
    this.readyPromise ??= new Promise((resolve) => {
      this.resolveReady = resolve;
    });
    return this.readyPromise;
  }

  public set(key: string, value?: unknown) {
    ipcRenderer.send("memoryStore:set", key, value);
  }

  public async get<K extends keyof TSchema>(key: K): Promise<TSchema[K] | undefined> {
    this.ensureSubscribed();
    if (this.state !== null) return this.state[key];
    const value: unknown = await ipcRenderer.invoke("memoryStore:get", key);
    if (value === undefined) return value;
    if (!this.guards[key](value)) throw new TypeError(`Invalid memory value: ${String(key)}`);
    return value;
  }

  public onStateChanged(callback: StateCallback<TSchema>) {
    this.ensureSubscribed();
    this.callbacks.push(callback);
    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index !== -1) this.callbacks.splice(index, 1);
    };
  }
}
