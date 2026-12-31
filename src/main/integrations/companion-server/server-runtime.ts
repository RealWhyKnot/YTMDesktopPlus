import http from "node:http";
import { Server as SocketIOServer, type DefaultEventsMap, type RemoteSocket } from "socket.io";
import { WebSocketServer } from "ws";
import log from "electron-log";

import type { MemoryStoreSchema, StoreSchema } from "~shared/store/schema";
import type { MemoryStore } from "../../memory-store";
import type { ConfigStore } from "../../store/cached-conf";
import { getAuthTokens } from "./api-shared/auth";
import { isDefinedAPIError } from "./api-shared/errors";
import { socketServer } from "./api-shared/socket-server";
import { isAllowedHost, isAllowedOrigin } from "./host-check";
import { registerCompanionAPIv1, type CompanionYtmView } from "./api/v1";

const MAX_JSON_BODY_BYTES = 64 * 1024;
const MAX_RATE_BUCKETS = 2048;
const GLOBAL_RATE_LIMIT = { max: 100, timeWindow: 60 * 1000 };

export type CompanionRequest = {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  ip: string;
  body: unknown;
  socket: { readonly destroyed: boolean };
};

export type CompanionReply = {
  code(statusCode: number): CompanionReply;
  header(name: string, value: string): CompanionReply;
  send(payload?: unknown): void;
  readonly isSent: boolean;
};

export type RouteRateLimit = {
  max: number;
  timeWindow: number;
  keyGenerator?: (request: CompanionRequest) => string | Promise<string>;
};

export type CompanionRoute = {
  method: "GET" | "POST";
  path: string;
  rateLimit?: RouteRateLimit;
  parseBody?: (value: unknown) => unknown;
  preHandler?: (request: CompanionRequest, reply: CompanionReply) => unknown;
  handler: (request: CompanionRequest, reply: CompanionReply) => void | Promise<void>;
};

export type CompanionInjectOptions = {
  method: string;
  url: string;
  headers?: Record<string, string>;
  payload?: unknown;
  remoteAddress?: string;
};

export type CompanionInjectResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  json(): unknown;
};

export type CompanionHttpServer = {
  readonly server: http.Server;
  readonly io: SocketIOServer;
  listen(options: { host: string; port: number }): Promise<string>;
  close(): Promise<void>;
  ready(): Promise<void>;
  inject(options: CompanionInjectOptions): Promise<CompanionInjectResponse>;
};

export type CompanionServerRuntimeDeps = {
  isAllowLan: boolean;
  isCorsWildcard: boolean;
  getYtmView: () => CompanionYtmView | null;
  getStore: () => ConfigStore<StoreSchema>;
  getMemoryStore: () => MemoryStore<MemoryStoreSchema>;
  isCurrentServer: (server: CompanionHttpServer) => boolean;
};

export type CompanionRouterRegistrar = {
  addRoute(route: CompanionRoute): void;
  onPreClose(listener: () => void): void;
  onClose(listener: () => void): void;
  readonly io: SocketIOServer;
};

type RateEntry = {
  count: number;
  resetAt: number;
};

class RateLimiter {
  private readonly buckets = new Map<string, RateEntry>();

  consume(key: string, max: number, timeWindow: number, now = Date.now()): boolean {
    if (this.buckets.size > 512) {
      for (const [entryKey, entry] of this.buckets) {
        if (entry.resetAt <= now) this.buckets.delete(entryKey);
      }
    }
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= MAX_RATE_BUCKETS) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) this.buckets.delete(oldestKey);
      }
      this.buckets.set(key, { count: 1, resetAt: now + timeWindow });
      return true;
    }
    if (existing.count >= max) return false;
    existing.count += 1;
    return true;
  }

  clear(): void {
    this.buckets.clear();
  }
}

function normalizeHeaders(headers: Record<string, string> | undefined): http.IncomingHttpHeaders {
  const normalized: http.IncomingHttpHeaders = {};
  if (!headers) return normalized;
  for (const [key, value] of Object.entries(headers)) {
    normalized[key.toLowerCase()] = value;
  }
  return normalized;
}

function pathnameOf(rawUrl: string | undefined): string {
  if (!rawUrl) return "/";
  const queryIndex = rawUrl.indexOf("?");
  return queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
}

function readJsonBody(request: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let isSettled = false;
    request.on("data", (chunk: Buffer) => {
      if (isSettled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        isSettled = true;
        chunks.length = 0;
        reject(new HttpBodyError(413, "Request body is too large"));
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (isSettled) return;
      isSettled = true;
      if (totalBytes === 0) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks, totalBytes).toString("utf8")));
      } catch {
        reject(new HttpBodyError(400, "Invalid JSON payload"));
      }
    });
    request.on("error", (error: Error) => {
      if (isSettled) return;
      isSettled = true;
      reject(error);
    });
  });
}

class HttpBodyError extends Error {
  override name = "HttpBodyError";
  readonly statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function errorPayload(error: unknown): { statusCode: number; body: Record<string, unknown> } {
  if (isDefinedAPIError(error)) {
    return {
      statusCode: error.statusCode,
      body: {
        statusCode: error.statusCode,
        code: error.code,
        error: http.STATUS_CODES[error.statusCode] ?? "Error",
        message: error.message,
      },
    };
  }
  if (error instanceof HttpBodyError) {
    return {
      statusCode: error.statusCode,
      body: {
        statusCode: error.statusCode,
        error: http.STATUS_CODES[error.statusCode] ?? "Error",
        message: error.message,
      },
    };
  }
  const statusCode = error instanceof Error && "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : undefined;
  if (!statusCode || statusCode >= 500) {
    log.error(error);
    return {
      statusCode: 500,
      body: {
        statusCode: 500,
        error: "Internal Server Error",
        message: "An internal server error occurred",
      },
    };
  }
  return {
    statusCode,
    body: {
      statusCode,
      error: http.STATUS_CODES[statusCode] ?? "Error",
      message: error instanceof Error ? error.message : String(error),
    },
  };
}

export function buildCompanionServer(deps: CompanionServerRuntimeDeps): CompanionHttpServer {
  const { isAllowLan, isCorsWildcard } = deps;
  const routes = new Map<string, CompanionRoute>();
  const preCloseListeners: (() => void)[] = [];
  const closeListeners: (() => void)[] = [];
  const rateLimiter = new RateLimiter();

  const applyCors = (reply: CompanionReply, method: string): boolean => {
    if (isCorsWildcard) {
      reply.header("access-control-allow-origin", "*");
      if (method === "OPTIONS") {
        reply.header("access-control-allow-methods", "GET, POST, OPTIONS");
        reply.header("access-control-allow-headers", "Content-Type, Authorization");
        reply.code(204).send();
        return true;
      }
    }
    return false;
  };

  const dispatch = async (request: CompanionRequest, reply: CompanionReply): Promise<void> => {
    if (!isAllowedHost(typeof request.headers.host === "string" ? request.headers.host : undefined, isAllowLan)) {
      reply.code(403).send({ error: "INVALID_HOST" });
      return;
    }

    if (applyCors(reply, request.method)) return;

    const path = pathnameOf(request.url);
    const route = routes.get(`${request.method}:${path}`);
    if (!route) {
      reply.code(404).send({
        statusCode: 404,
        error: "Not Found",
        message: `Route ${request.method}:${path} not found`,
      });
      return;
    }

    if (route.rateLimit) {
      const limitKey = `${route.path}:${route.rateLimit.keyGenerator ? await route.rateLimit.keyGenerator(request) : request.ip}`;
      if (!rateLimiter.consume(limitKey, route.rateLimit.max, route.rateLimit.timeWindow)) {
        reply.code(429).send({
          statusCode: 429,
          error: "Too Many Requests",
          message: "Rate limit exceeded",
        });
        return;
      }
    } else if (!rateLimiter.consume(`global:${request.ip}`, GLOBAL_RATE_LIMIT.max, GLOBAL_RATE_LIMIT.timeWindow)) {
      reply.code(429).send({
        statusCode: 429,
        error: "Too Many Requests",
        message: "Rate limit exceeded",
      });
      return;
    }

    if (route.preHandler) {
      await route.preHandler(request, reply);
      if (reply.isSent) return;
    }

    if (route.parseBody) {
      const parsed = route.parseBody(request.body);
      if (parsed === null) {
        reply.code(400).send({
          statusCode: 400,
          error: "Bad Request",
          message: "Invalid request body",
        });
        return;
      }
      request.body = parsed;
    }

    await route.handler(request, reply);
  };

  const httpServer = http.createServer((req, res) => {
    let statusCode = 200;
    const responseHeaders = new Map<string, string>();
    let isSent = false;

    const reply: CompanionReply = {
      code(nextStatus: number) {
        statusCode = nextStatus;
        return reply;
      },
      header(name: string, value: string) {
        responseHeaders.set(name.toLowerCase(), value);
        return reply;
      },
      send(payload?: unknown) {
        if (isSent) return;
        isSent = true;
        if (payload === undefined) {
          res.writeHead(statusCode, Object.fromEntries(responseHeaders));
          res.end();
          return;
        }
        const serialized = typeof payload === "string" ? payload : JSON.stringify(payload);
        if (!responseHeaders.has("content-type")) {
          responseHeaders.set("content-type", typeof payload === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8");
        }
        res.writeHead(statusCode, Object.fromEntries(responseHeaders));
        res.end(serialized);
      },
      get isSent() {
        return isSent;
      },
    };

    const run = async () => {
      const method = (req.method ?? "GET").toUpperCase();
      const body = method === "POST" || method === "PUT" || method === "PATCH" ? await readJsonBody(req) : undefined;
      const companionRequest: CompanionRequest = {
        method,
        url: req.url ?? "/",
        headers: req.headers,
        ip: req.socket.remoteAddress ?? "127.0.0.1",
        body,
        socket: req.socket,
      };
      await dispatch(companionRequest, reply);
    };

    void run().catch((error: unknown) => {
      if (isSent) return;
      const formatted = errorPayload(error);
      reply.code(formatted.statusCode).send(formatted.body);
    });
  });

  const io = new SocketIOServer(httpServer, {
    serveClient: false,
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

  io.on("connection", (socket) => socket.disconnect());

  const registrar: CompanionRouterRegistrar = {
    addRoute(route) {
      routes.set(`${route.method}:${route.path}`, route);
    },
    onPreClose(listener) {
      preCloseListeners.push(listener);
    },
    onClose(listener) {
      closeListeners.push(listener);
    },
    io,
  };

  registrar.addRoute({
    method: "GET",
    path: "/metadata",
    handler: (_request, reply) => {
      reply.send({ apiVersions: ["v1"] });
    },
  });

  registerCompanionAPIv1(registrar, {
    prefix: "/api/v1",
    getYtmView: deps.getYtmView,
    getStore: deps.getStore,
    getMemoryStore: deps.getMemoryStore,
  });

  const instance: CompanionHttpServer = {
    server: httpServer,
    io,
    ready: () => Promise.resolve(),
    listen({ host, port }) {
      return new Promise<string>((resolve, reject) => {
        const onError = (error: Error) => {
          httpServer.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          httpServer.off("error", onError);
          const address = httpServer.address();
          const boundPort = typeof address === "object" && address !== null ? address.port : port;
          resolve(`http://${host}:${boundPort}`);
        };
        httpServer.once("error", onError);
        httpServer.once("listening", onListening);
        httpServer.listen(port, host);
      });
    },
    async close() {
      for (const listener of preCloseListeners) listener();
      for (const listener of closeListeners) listener();
      rateLimiter.clear();
      await io.close().catch((error: unknown) => log.warn("Companion socket server could not close", error));
      if (httpServer.listening) {
        await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      }
    },
    async inject(options) {
      let statusCode = 200;
      const responseHeaders = new Map<string, string>();
      let rawBody = "";
      let isSent = false;

      const reply: CompanionReply = {
        code(nextStatus: number) {
          statusCode = nextStatus;
          return reply;
        },
        header(name: string, value: string) {
          responseHeaders.set(name.toLowerCase(), value);
          return reply;
        },
        send(payload?: unknown) {
          if (isSent) return;
          isSent = true;
          if (payload === undefined) {
            rawBody = "";
            return;
          }
          if (typeof payload === "string") {
            rawBody = payload;
            if (!responseHeaders.has("content-type")) responseHeaders.set("content-type", "text/plain; charset=utf-8");
          } else {
            rawBody = JSON.stringify(payload);
            if (!responseHeaders.has("content-type")) responseHeaders.set("content-type", "application/json; charset=utf-8");
          }
        },
        get isSent() {
          return isSent;
        },
      };

      const companionRequest: CompanionRequest = {
        method: options.method.toUpperCase(),
        url: options.url,
        headers: normalizeHeaders(options.headers),
        ip: options.remoteAddress ?? "127.0.0.1",
        body: options.payload,
        socket: { destroyed: false },
      };

      try {
        await dispatch(companionRequest, reply);
      } catch (error) {
        if (!reply.isSent) {
          const formatted = errorPayload(error);
          reply.code(formatted.statusCode).send(formatted.body);
        }
      }

      return {
        statusCode,
        headers: Object.fromEntries(responseHeaders),
        body: rawBody,
        json(): unknown {
          return JSON.parse(rawBody);
        },
      };
    },
  };

  return instance;
}

export async function revokeCompanionSockets(
  server: CompanionHttpServer,
  store: ConfigStore<StoreSchema>,
  isActiveServer: (target: CompanionHttpServer) => boolean
): Promise<void> {
  if (!server.server.listening) return;
  const validTokenIds = new Set((await getAuthTokens(store)).map((authToken) => authToken.id));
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
