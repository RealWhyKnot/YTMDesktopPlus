import { safeStorage } from "electron";
import crypto from "crypto";
import log from "electron-log";
import type { StoreSchema } from "~shared/store/schema";
import type { AuthToken } from "~shared/integrations/companion-server/types";

export type AuthTokenStore = {
  get(key: "integrations.companionServerAuthTokens"): StoreSchema["integrations"]["companionServerAuthTokens"] | undefined;
  set(key: "integrations.companionServerAuthTokens", value: StoreSchema["integrations"]["companionServerAuthTokens"]): void;
};

export type AuthRequestLike = {
  headers: { authorization?: string | string[] | undefined };
  ip: string;
};

export type AuthReplyLike = {
  code(statusCode: number): unknown;
  send(payload: unknown): void;
};

const temporaryCodeMap = new Map<
  string,
  {
    appId: string;
    appVersion: string;
    appName: string;
  }
>();

let decryptedAuthTokens: { encrypted: string | null; tokens: AuthToken[] } | undefined;
const requestAuthCache = new WeakMap<AuthRequestLike, { token: string | undefined; encrypted: string | null; result: [true, string] | [false, null] }>();

export const LAST_USED_RESOLUTION_MS = 60 * 60 * 1000;
export const FAILED_AUTH_LIMIT = 20;
export const FAILED_AUTH_WINDOW_MS = 60 * 1000;
export const FAILED_AUTH_LOCKOUT_MS = 60 * 1000;

const failedAuthAttempts = new Map<string, { count: number; windowStart: number; lockedUntil: number }>();

function isAuthToken(value: unknown): value is AuthToken {
  return (
    typeof value === "object" &&
    value !== null &&
    "appId" in value &&
    typeof value.appId === "string" &&
    "appVersion" in value &&
    typeof value.appVersion === "string" &&
    "appName" in value &&
    typeof value.appName === "string" &&
    "id" in value &&
    typeof value.id === "string" &&
    "token" in value &&
    typeof value.token === "string" &&
    (!("lastUsed" in value) || value.lastUsed === undefined || typeof value.lastUsed === "number") &&
    "metadata" in value &&
    typeof value.metadata === "object" &&
    value.metadata !== null &&
    "version" in value.metadata &&
    typeof value.metadata.version === "number"
  );
}

export async function getAuthTokens(store: AuthTokenStore): Promise<AuthToken[]> {
  const encrypted = store.get("integrations.companionServerAuthTokens");
  const normalized = encrypted ?? null;
  if (decryptedAuthTokens?.encrypted !== normalized) {
    let tokens: AuthToken[];
    try {
      if (encrypted === undefined) throw new TypeError("Auth tokens are missing");
      const value: unknown = encrypted === null ? [] : JSON.parse((await safeStorage.decryptStringAsync(Buffer.from(encrypted, "hex"))).result);
      tokens = Array.isArray(value) ? value.filter(isAuthToken) : [];
    } catch {
      tokens = [];
    }
    if ((store.get("integrations.companionServerAuthTokens") ?? null) === normalized) {
      decryptedAuthTokens = { encrypted: normalized, tokens };
    }
    return tokens;
  }
  return decryptedAuthTokens.tokens;
}

function drawCode(): string {
  return `${crypto.randomInt(0, 10)}${crypto.randomInt(0, 10)}${crypto.randomInt(0, 10)}${crypto.randomInt(0, 10)}`;
}

async function getUnusedCode() {
  const firstCode = drawCode();
  if (!temporaryCodeMap.has(firstCode)) return firstCode;

  return new Promise<string | null>((resolve) => {
    const generateStart = Date.now();

    const interval = setInterval(() => {
      if (Date.now() - generateStart > 3 * 1000) {
        clearInterval(interval);
        resolve(null);
        return;
      }

      const code = drawCode();
      if (!temporaryCodeMap.has(code)) {
        clearInterval(interval);
        resolve(code);
      }
    }, 250);
  });
}

export async function getTemporaryAuthCode(appId: string, appVersion: string, appName: string) {
  const code = await getUnusedCode();
  if (code) {
    temporaryCodeMap.set(code, {
      appId,
      appVersion,
      appName,
    });
    setTimeout(() => {
      temporaryCodeMap.delete(code);
    }, 60 * 1000);
  }
  return code;
}

export function getIsTemporaryAuthCodeValidAndRemove(appId: string, code: string) {
  const data = temporaryCodeMap.get(code);
  if (data?.appId === appId) {
    temporaryCodeMap.delete(code);
    return data;
  }

  return false;
}

export async function createAuthToken(store: AuthTokenStore, appId: string, appVersion: string, appName: string): Promise<string> {
  const authTokens = [...(await getAuthTokens(store))];
  const currentTokenIndex = authTokens.findIndex((token) => token.appId === appId);
  if (currentTokenIndex > -1) {
    authTokens.splice(currentTokenIndex, 1);
  }

  const token = crypto.randomBytes(256).toString("hex");
  const tokenId = crypto.randomUUID();
  authTokens.push({
    appId,
    appName,
    appVersion,
    id: tokenId,
    token: crypto.createHash("sha256").update(token).digest("hex"),
    lastUsed: Date.now(),
    metadata: {
      version: 1,
    },
  });

  const encrypted = (await safeStorage.encryptStringAsync(JSON.stringify(authTokens))).toString("hex");
  store.set("integrations.companionServerAuthTokens", encrypted);

  return token;
}

async function touchAuthToken(store: AuthTokenStore, id: string, now: number): Promise<void> {
  const previousEncrypted = store.get("integrations.companionServerAuthTokens") ?? null;
  const tokens = await getAuthTokens(store);
  const current = tokens.find((token) => token.id === id);
  if (!current || (typeof current.lastUsed === "number" && now - current.lastUsed < LAST_USED_RESOLUTION_MS)) return;

  const updated = tokens.map((token) => (token.id === id ? { ...token, lastUsed: now } : token));
  try {
    const encrypted = (await safeStorage.encryptStringAsync(JSON.stringify(updated))).toString("hex");
    if ((store.get("integrations.companionServerAuthTokens") ?? null) !== previousEncrypted) return;
    store.set("integrations.companionServerAuthTokens", encrypted);
    decryptedAuthTokens = { encrypted, tokens: updated };
  } catch (error) {
    log.warn("Could not record when a companion token was last used", error);
  }
}

export async function isAuthValid(store: AuthTokenStore, token?: string): Promise<[true, string] | [false, null]> {
  if (!token) return [false, null];
  const authTokens = await getAuthTokens(store);
  const candidate = Buffer.from(crypto.createHash("sha256").update(token).digest("hex"), "utf8");
  for (const authToken of authTokens) {
    const expected = Buffer.from(authToken.token, "utf8");
    if (candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected)) {
      await touchAuthToken(store, authToken.id, Date.now());
      return [true, authToken.id];
    }
  }
  return [false, null];
}

function isLoopbackAddress(ip: string) {
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1" || ip.startsWith("127.") || ip.startsWith("::ffff:127.");
}

export function isAuthLockedOut(ip: string, now = Date.now()) {
  const entry = failedAuthAttempts.get(ip);
  return entry !== undefined && entry.lockedUntil > now;
}

export function recordFailedAuth(ip: string, now = Date.now()) {
  if (!ip || isLoopbackAddress(ip)) return;

  for (const [key, entry] of failedAuthAttempts) {
    if (entry.lockedUntil <= now && now - entry.windowStart >= FAILED_AUTH_WINDOW_MS) failedAuthAttempts.delete(key);
  }

  let entry = failedAuthAttempts.get(ip);
  if (!entry || now - entry.windowStart >= FAILED_AUTH_WINDOW_MS) {
    entry = { count: 0, windowStart: now, lockedUntil: entry?.lockedUntil ?? 0 };
    failedAuthAttempts.set(ip, entry);
  }

  entry.count++;
  if (entry.count >= FAILED_AUTH_LIMIT) {
    entry.lockedUntil = now + FAILED_AUTH_LOCKOUT_MS;
  }
}

export function clearFailedAuth(ip: string) {
  failedAuthAttempts.delete(ip);
}

function readAuthHeader(request: AuthRequestLike): string | undefined {
  const header = request.headers.authorization;
  return typeof header === "string" ? header : undefined;
}

async function resolveRequestAuth(store: AuthTokenStore, request: AuthRequestLike, authToken: string | undefined): Promise<[true, string] | [false, null]> {
  const encrypted = store.get("integrations.companionServerAuthTokens") ?? null;
  const cached = requestAuthCache.get(request);
  if (cached && cached.token === authToken && cached.encrypted === encrypted) {
    return cached.result;
  }
  const result = await isAuthValid(store, authToken);
  requestAuthCache.set(request, { token: authToken, encrypted: store.get("integrations.companionServerAuthTokens") ?? null, result });
  return result;
}

export async function rateLimitKey(store: AuthTokenStore, request: AuthRequestLike): Promise<string> {
  const authToken = readAuthHeader(request);
  if (!authToken) return `ip:${request.ip}`;
  const [isValidSession, tokenId] = await resolveRequestAuth(store, request, authToken);
  return isValidSession ? `token:${tokenId}` : `ip:${request.ip}`;
}

export async function isAuthValidMiddleware(store: AuthTokenStore, request: AuthRequestLike, response: AuthReplyLike, next: () => void): Promise<void> {
  if (isAuthLockedOut(request.ip)) {
    response.code(429);
    response.send({
      error: "TOO_MANY_FAILED_ATTEMPTS",
    });
    return;
  }

  const authToken = readAuthHeader(request);
  if (!authToken) {
    recordFailedAuth(request.ip);
    response.code(401);
    response.send({
      error: "UNAUTHORIZED",
    });
    return;
  }

  const [isValidSession, tokenId] = await resolveRequestAuth(store, request, authToken);

  if (isValidSession) {
    Object.assign(request, { authId: tokenId });
    next();
  } else {
    recordFailedAuth(request.ip);
    response.code(401);
    response.send({
      error: "UNAUTHORIZED",
    });
  }
}
