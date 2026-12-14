import type { Integration } from "../integration";
import type { CompanionYtmView } from "./api/v1";
import type { CompanionHttpServer } from "./server-runtime";
import { type MemoryStoreSchema, type StoreSchema } from "~shared/store/schema";
import type { ConfigStore } from "../../store/cached-conf";
import { MemoryStore } from "../../memory-store";
import log from "electron-log";

type ServerRuntimeModule = typeof import("./server-runtime");

export class CompanionServer implements Integration {
  private fastifyServerValue: CompanionHttpServer | null = null;
  private runtimeModule: ServerRuntimeModule | null = null;
  private enableGeneration = 0;
  private transitionQueue: Promise<void> = Promise.resolve();
  private storeValue: ConfigStore<StoreSchema> | undefined;
  private get store(): ConfigStore<StoreSchema> {
    const value = this.storeValue;
    if (value === undefined) throw new Error("Integration store has not been provided");
    return value;
  }
  private set store(value: ConfigStore<StoreSchema>) {
    this.storeValue = value;
  }
  private memoryStoreValue: MemoryStore<MemoryStoreSchema> | undefined;
  private get memoryStore(): MemoryStore<MemoryStoreSchema> {
    const value = this.memoryStoreValue;
    if (value === undefined) throw new Error("Integration memoryStore has not been provided");
    return value;
  }
  private set memoryStore(value: MemoryStore<MemoryStoreSchema>) {
    this.memoryStoreValue = value;
  }
  private ytmView: CompanionYtmView | null = null;
  private storeListener: (() => void) | null = null;

  private listenPort: number;
  constructor(listenPort = 9863) {
    this.listenPort = listenPort;
  }

  private lanEnabled() {
    return this.store.get("integrations.companionServerLANEnabled", false);
  }

  private isActiveServer(server: CompanionHttpServer): boolean {
    return this.fastifyServerValue === server && server.server.listening;
  }

  private async createServer(isAllowLan: boolean, generation: number) {
    const runtime = (this.runtimeModule ??= await import("./server-runtime"));

    if (this.enableGeneration !== generation) return null;

    const isCorsWildcard = this.store.get("integrations.companionServerCORSWildcardEnabled", false);
    const server = runtime.buildCompanionServer({
      isAllowLan,
      isCorsWildcard,
      getYtmView: () => this.ytmView,
      getStore: () => this.store,
      getMemoryStore: () => this.memoryStore,
      isCurrentServer: (candidate) => this.fastifyServerValue === candidate,
    });
    this.fastifyServerValue = server;
    return { server, runtime };
  }

  public provide(store: ConfigStore<StoreSchema>, memoryStore: MemoryStore<MemoryStoreSchema>, ytmView: CompanionYtmView | null): void {
    this.store = store;
    this.memoryStore = memoryStore;
    this.ytmView = ytmView;
  }

  private enqueueTransition(operation: () => Promise<void>): Promise<void> {
    const next = this.transitionQueue.then(operation);
    this.transitionQueue = next.catch((error: unknown) => {
      log.debug("Companion server transition settled with error", error);
    });
    return next;
  }

  public enable(): Promise<void> {
    const generation = ++this.enableGeneration;
    return this.enqueueTransition(async () => {
      if (this.enableGeneration !== generation) return;
      if (!this.memoryStore.get("safeStorageAvailable")) {
        log.info("Refusing to enable Companion Server Integration with reason: safeStorage unavailable");
        return;
      }

      if (!this.fastifyServerValue?.server.listening) {
        const isAllowLan = this.lanEnabled();
        const created = await this.createServer(isAllowLan, generation);
        if (!created) return;
        const { server, runtime } = created;
        await server.listen({
          host: isAllowLan ? "0.0.0.0" : "127.0.0.1",
          port: this.listenPort,
        });
        if (this.enableGeneration !== generation || this.fastifyServerValue !== server) {
          await server.close();
          return;
        }
        this.storeListener = this.store.onDidChange("integrations.companionServerAuthTokens", () => {
          const currentServer = this.fastifyServerValue;
          if (!currentServer) return;
          void runtime
            .revokeCompanionSockets(currentServer, this.store, (candidate) => this.isActiveServer(candidate))
            .catch((error: unknown) => log.error("Companion token revocation failed", error));
        });
      }
    });
  }

  public disable(): Promise<void> {
    this.enableGeneration++;
    return this.enqueueTransition(async () => {
      const server = this.fastifyServerValue;
      this.fastifyServerValue = null;
      const unsubscribe = this.storeListener;
      this.storeListener = null;
      unsubscribe?.();
      if (server) {
        await server.close();
      }
    });
  }

  public getYTMScripts(): { name: string; script: string }[] {
    return [];
  }
}
