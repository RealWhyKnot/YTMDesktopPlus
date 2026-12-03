import { LOVED_MUSIC_URL, SOUL_OVER_AI_URL, ZOUNDHUB_URL, type CommunityFetch } from "../../src/addons/bundled/ai-label/community";

export const VALID_CHANNEL = "UC1234567890123456789012";
export const REMOVED_CHANNEL = "UCaaaaaaaaaaaaaaaaaaaaaa";

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

export type FeedHandlers = Partial<{
  zoundhub: (requestOptions?: RequestInit) => Response | Promise<Response>;
  lovedMusic: (requestOptions?: RequestInit) => Response | Promise<Response>;
  soulOverAi: (requestOptions?: RequestInit) => Response | Promise<Response>;
}>;

export function makeFeedFetch(handlers: FeedHandlers) {
  const calls: { url: string; requestOptions?: RequestInit }[] = [];
  const fetcher: CommunityFetch = async (input, requestOptions) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, requestOptions });
    if (url === ZOUNDHUB_URL) {
      return handlers.zoundhub
        ? handlers.zoundhub(requestOptions)
        : jsonResponse({ artists: [{ name: "The Velvet Sundown", rating: 5 }] }, 200, { ETag: '"zh-1"' });
    }
    if (url === LOVED_MUSIC_URL) return handlers.lovedMusic ? handlers.lovedMusic(requestOptions) : jsonResponse({ artists: [{ name: "Xania Monet" }] });
    if (url === SOUL_OVER_AI_URL) {
      return handlers.soulOverAi ? handlers.soulOverAi(requestOptions) : jsonResponse([{ removed: false, youtube: VALID_CHANNEL }], 200, { ETag: '"soa-1"' });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  return { fetcher, calls };
}
