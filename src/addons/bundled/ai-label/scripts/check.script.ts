import { parseAiLabel } from "../label";

const FALLBACK_WEB_CLIENT_VERSION = "2.20261120.01.00";
const REGION = "US";
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 60_000;

function webClientVersion(): string {
  const yt: unknown = Reflect.get(window, "yt");
  const config: unknown = typeof yt === "object" && yt !== null ? Reflect.get(yt, "config_") : undefined;
  const musicVersion: unknown = typeof config === "object" && config !== null ? Reflect.get(config, "INNERTUBE_CLIENT_VERSION") : undefined;
  const match = typeof musicVersion === "string" ? /^1\.(\d{8})\.\d+\.\d+$/.exec(musicVersion) : null;
  return match?.[1] ? `2.${match[1]}.01.00` : FALLBACK_WEB_CLIENT_VERSION;
}

export async function runScript(request: unknown) {
  const videoId: unknown = typeof request === "object" && request !== null ? Reflect.get(request, "videoId") : undefined;
  const timeoutMs: unknown = typeof request === "object" && request !== null ? Reflect.get(request, "timeoutMs") : undefined;
  if (typeof videoId !== "string" || !/^[\w-]{6,20}$/.test(videoId)) throw new Error("invalid video id");
  if (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs < MIN_TIMEOUT_MS || timeoutMs > MAX_TIMEOUT_MS)
    throw new Error("invalid timeout");
  const context = { client: { clientName: "WEB", clientVersion: webClientVersion(), hl: "en", gl: REGION } };
  const response = await fetch("/youtubei/v1/next?prettyPrint=false", {
    signal: AbortSignal.timeout(timeoutMs),
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ context, videoId }),
  });
  if (!response.ok) return { kind: "http-error", status: response.status };
  const body: unknown = await response.json();
  return { kind: "label", label: parseAiLabel(body) };
}
