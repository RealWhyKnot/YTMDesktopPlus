import type { Integration } from "../integration";
import type { FastifyInstance } from "fastify";
import type { CompanionYtmView } from "./api/v1";
import { type MemoryStoreSchema, type StoreSchema } from "~shared/store/schema";
import Conf from "conf";
import { type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { type RemoteSocket, type DefaultEventsMap } from "socket.io";
import { MemoryStore } from "../../memory-store";
import log from "electron-log";
import { isDefinedAPIError } from "./api-shared/errors";
import { getAuthTokens } from "./api-shared/auth";
import { isAllowedHost, isAllowedOrigin } from "./host-check";

export class CompanionServer implements Integration {
  private fastifyServerValue: FastifyInstance | null = null;
  private enableGeneration = 0;
  private transitionQueue: Promise<void> = Promise.resolve();
  private storeValue: Conf<StoreSchema> | undefined;
  private get store(): Conf<StoreSchema> {
    const value = this.storeValue;
    if (value === undefined) throw new Error("Integration store has not been provided");
    return value;
  }
  private set store(value: Conf<StoreSchema>) {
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

  private isActiveServer(server: FastifyInstance): boolean {
    return this.fastifyServerValue === server && server.server.listening;
  }

  private async createServer(isAllowLan: boolean, generation: number) {
    const [{ default: Fastify }, { default: cors }, { default: FastifyIO }, { CompanionServerAPIv1 }, { socketServer }, { WebSocketServer }] =
      await Promise.all([
        import("fastify"),
        import("@fastify/cors"),
        import("fastify-socket.io/dist/index"),
        import("./api/v1"),
        import("./api-shared/socket-server"),
        import("ws"),
      ]);

    if (this.enableGeneration !== generation) return null;

    const isCorsWildcard = this.store.get("integrations.companionServerCORSWildcardEnabled", false);
    const server: FastifyInstance = Fastify().withTypeProvider<TypeBoxTypeProvider>();
    this.fastifyServerValue = server;
    server.addHook("onRequest", async (request, reply) => {
      if (!isAllowedHost(request.headers.host, isAllowLan)) {
        return reply.code(403).send({
          error: "INVALID_HOST",
        });
      }
    });
    server.register(cors, {
      origin: isCorsWildcard ? "*" : false,
    });
    server.register(FastifyIO, {
      transports: ["websocket"],
      allowUpgrades: false,

      wsEngine: WebSocketServer,
      allowRequest: (request, callback) => {
        callback(null, isAllowedHost(request.headers.host, isAllowLan) && isAllowedOrigin(request.headers.origin, request.headers.host, isCorsWildcard));
      },

      cors: {
        origin: isCorsWildcard ? "*" : false,
      },
    });
    server.register(CompanionServerAPIv1, {
      prefix: "/api/v1",
      getYtmView: () => {
        return this.ytmView;
      },
      getStore: () => {
        return this.store;
      },
      getMemoryStore: () => {
        return this.memoryStore;
      },
    });
    server.setErrorHandler((error, _request, reply) => {
      if (!isDefinedAPIError(error)) {
        const statusCode = error instanceof Error && "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : undefined;
        if (!statusCode || statusCode >= 500) {
          log.error(error);
          reply.send(new Error("An internal server error occurred"));
          return;
        }
      }

      reply.send(error);
    });
    server.get("/metadata", (_request, reply) => {
      reply.send({
        apiVersions: ["v1"],
      });
    });

    void Promise.resolve(server.ready())
      .then(() => {
        if (this.fastifyServerValue !== server) return;
        socketServer(server).on("connection", (socket) => socket.disconnect());
      })
      .catch((error: unknown) => log.warn("createServer failed", error));

    return { server, socketServer };
  }

  public provide(store: Conf<StoreSchema>, memoryStore: MemoryStore<MemoryStoreSchema>, ytmView: CompanionYtmView | null): void {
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
        const { server, socketServer } = created;
        await server.listen({
          host: isAllowLan ? "0.0.0.0" : "127.0.0.1",
          port: this.listenPort,
        });
        if (this.enableGeneration !== generation || this.fastifyServerValue !== server) {
          await server.close();
          return;
        }
        const revokeSockets = async () => {
          const currentServer = this.fastifyServerValue;
          if (!currentServer?.server.listening) return;
          const validTokenIds = getAuthTokens(this.store).map((authToken) => authToken.id);
          const namespaces = socketServer(currentServer)._nsps.keys();
          let sockets: RemoteSocket<DefaultEventsMap, { tokenId: string }>[] = [];

          for (const namespace of namespaces) {
            if (!this.isActiveServer(currentServer)) return;
            const namespacedSockets = await socketServer(currentServer).of(namespace).fetchSockets();
            sockets = sockets.concat(namespacedSockets);
          }

          if (!this.isActiveServer(currentServer)) return;
          for (const socket of sockets) {
            if (!validTokenIds.includes(socket.data.tokenId)) {
              socket.disconnect(true);
            }
          }
        };
        this.storeListener = this.store.onDidChange("integrations.companionServerAuthTokens", () => {
          void revokeSockets().catch((error: unknown) => log.error("Companion token revocation failed", error));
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
      if (unsubscribe) {
        unsubscribe();
      }
      if (server) {
        await server.close();
      }
    });
  }
}
