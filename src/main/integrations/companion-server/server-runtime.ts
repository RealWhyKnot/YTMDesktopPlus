import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import FastifyIO from "fastify-socket.io/dist/index";
import { type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { type RemoteSocket, type DefaultEventsMap } from "socket.io";
import { WebSocketServer } from "ws";
import type Conf from "conf";
import log from "electron-log";

import type { MemoryStoreSchema, StoreSchema } from "~shared/store/schema";
import type { MemoryStore } from "../../memory-store";
import { CompanionServerAPIv1, type CompanionYtmView } from "./api/v1";
import { getAuthTokens } from "./api-shared/auth";
import { isDefinedAPIError } from "./api-shared/errors";
import { socketServer } from "./api-shared/socket-server";
import { isAllowedHost, isAllowedOrigin } from "./host-check";

export type CompanionServerRuntimeDeps = {
  isAllowLan: boolean;
  isCorsWildcard: boolean;
  getYtmView: () => CompanionYtmView | null;
  getStore: () => Conf<StoreSchema>;
  getMemoryStore: () => MemoryStore<MemoryStoreSchema>;
  isCurrentServer: (server: FastifyInstance) => boolean;
};

export function buildCompanionServer(deps: CompanionServerRuntimeDeps): FastifyInstance {
  const { isAllowLan, isCorsWildcard } = deps;
  const server: FastifyInstance = Fastify().withTypeProvider<TypeBoxTypeProvider>();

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
    getYtmView: deps.getYtmView,
    getStore: deps.getStore,
    getMemoryStore: deps.getMemoryStore,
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
      if (!deps.isCurrentServer(server)) return;
      socketServer(server).on("connection", (socket) => socket.disconnect());
    })
    .catch((error: unknown) => log.warn("createServer failed", error));

  return server;
}

export async function revokeCompanionSockets(
  server: FastifyInstance,
  store: Conf<StoreSchema>,
  isActiveServer: (target: FastifyInstance) => boolean
): Promise<void> {
  if (!server.server.listening) return;
  const validTokenIds = new Set(getAuthTokens(store).map((authToken) => authToken.id));
  const namespaces = socketServer(server)._nsps.keys();
  const sockets: RemoteSocket<DefaultEventsMap, { tokenId: string }>[] = [];

  for (const namespace of namespaces) {
    if (!isActiveServer(server)) return;
    const namespacedSockets = await socketServer(server).of(namespace).fetchSockets();
    sockets.push(...namespacedSockets);
  }

  if (!isActiveServer(server)) return;
  for (const socket of sockets) {
    if (!validTokenIds.has(socket.data.tokenId)) {
      socket.disconnect(true);
    }
  }
}
