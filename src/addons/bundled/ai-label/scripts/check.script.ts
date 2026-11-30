import { parseAiLabel } from "../label";

const WEB_CLIENT_VERSION = "2.20261120.01.00";
const TIMEOUT_MS = 10_000;

export async function runScript(request: unknown) {
  const videoId: unknown = typeof request === "object" && request !== null ? Reflect.get(request, "videoId") : undefined;
  if (typeof videoId !== "string" || !/^[\w-]{6,20}$/.test(videoId)) throw new Error("invalid video id");
  const yt: unknown = Reflect.get(window, "yt");
  const config: unknown = typeof yt === "object" && yt !== null ? Reflect.get(yt, "config_") : undefined;
  const base: unknown = typeof config === "object" && config !== null ? Reflect.get(config, "INNERTUBE_CONTEXT") : undefined;
  if (typeof base !== "object" || base === null) throw new Error("innertube config unavailable");
  const context: unknown = JSON.parse(JSON.stringify(base));
  const client: unknown = typeof context === "object" && context !== null ? Reflect.get(context, "client") : undefined;
  if (typeof client !== "object" || client === null) throw new Error("innertube client config unavailable");
  Object.assign(client, { clientName: "WEB", clientVersion: WEB_CLIENT_VERSION, hl: "en" });
  const response = await fetch("/youtubei/v1/next?prettyPrint=false", {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ context, videoId }),
  });
  if (!response.ok) return { kind: "http-error", status: response.status };
  const body: unknown = await response.json();
  return { kind: "label", label: parseAiLabel(body) };
}
