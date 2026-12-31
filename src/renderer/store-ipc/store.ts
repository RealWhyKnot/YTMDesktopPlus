import { ipcRenderer } from "electron";
import { objectOf, type Guard, type GuardMap } from "~shared/validation";

if (process.type !== "renderer") {
  throw new Error("This module can only be used from the renderer process");
}

export class Store<TSchema extends Record<string, unknown>> {
  private readonly guards: GuardMap<TSchema>;
  private readonly isState: Guard<TSchema>;
  private lastValidatedState: TSchema | null = null;

  constructor(guards: GuardMap<TSchema>) {
    this.guards = guards;
    this.isState = objectOf(guards);
  }

  private assertState(value: unknown): asserts value is TSchema {
    if (this.lastValidatedState !== null && value === this.lastValidatedState) return;
    if (!this.isState(value)) throw new TypeError("Invalid settings state");
  }

  public set(key: string, value?: unknown) {
    ipcRenderer.send("settings:set", key, value);
  }

  public setMany(entries: [string, unknown][]) {
    ipcRenderer.send("settings:setMany", entries);
  }

  public async get<K extends keyof TSchema>(key: K): Promise<TSchema[K]> {
    const value: unknown = await ipcRenderer.invoke("settings:get", key);
    if (!this.guards[key](value)) throw new TypeError(`Invalid settings value: ${String(key)}`);
    return value;
  }

  public async getAll(): Promise<TSchema> {
    const value: unknown = await ipcRenderer.invoke("settings:getAll");
    this.assertState(value);
    this.lastValidatedState = value;
    return value;
  }

  public reset(key: keyof TSchema) {
    ipcRenderer.send("settings:reset", key);
  }

  public onDidAnyChange(callback: (newState: TSchema, oldState: TSchema) => void) {
    const listener = (_event: Electron.IpcRendererEvent, newState: unknown, oldState: unknown) => {
      this.assertState(newState);
      this.assertState(oldState);
      this.lastValidatedState = newState;
      callback(newState, oldState);
    };
    ipcRenderer.on("settings:stateChanged", listener);
    return () => {
      ipcRenderer.removeListener("settings:stateChanged", listener);
    };
  }
}
