import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHECK_TIMING } from "../src/addons/bundled/ai-label/checker";
import { parseAiLabel } from "../src/addons/bundled/ai-label/label";
import { isRecord } from "../src/shared/unknown";
import { readPageScript, runPageScript } from "./helpers/page-script";

const script = await readPageScript("src/addons/bundled/ai-label/scripts/check.script.ts");

const readFixture = (name: string): unknown => JSON.parse(readFileSync(`tests/fixtures/ai-label/${name}.json`, "utf8"));

function withBadge(badge: Record<string, unknown>, isSectionKept: boolean): unknown {
  const fixture = readFixture("web-next-ai");
  if (!isRecord(fixture)) throw new Error("fixture is not an object");
  const text = JSON.stringify(fixture).replace(/"badges":\[[^\]]*\]/, `"badges":[${JSON.stringify({ metadataBadgeRenderer: badge })}]`);
  const changed: unknown = JSON.parse(text);
  if (!isRecord(changed)) throw new Error("fixture is not an object");
  return isSectionKept ? changed : { ...changed, engagementPanels: [] };
}

describe("AI label parser", () => {
  it("reads the AI badge from a labeled WEB next response", () => {
    expect(parseAiLabel(readFixture("web-next-ai"))).toBe("ai");
  });

  it("reads an unlabeled response as not AI and ignores the channel's own badges", () => {
    expect(parseAiLabel(readFixture("web-next-not-ai"))).toBe("not-ai");
  });

  it.each([null, undefined, "text", 42, [], {}, { contents: {} }, { contents: { twoColumnWatchNextResults: { results: { results: { contents: "x" } } } } }])(
    "treats malformed input %j as unknown",
    (input) => {
      expect(parseAiLabel(input)).toBe("unknown");
    }
  );

  it("trusts the info icon plus the how-this-was-made section when the label is in another language", () => {
    const translated = withBadge(
      { icon: { iconType: "INFO" }, style: "BADGE_STYLE_TYPE_SIMPLE", label: "IA", accessibilityData: { label: "IA : contenu créé avec l'IA" } },
      true
    );
    expect(parseAiLabel(translated)).toBe("ai");
  });

  it("reports an info badge it cannot read as unknown instead of guessing", () => {
    const strange = withBadge({ icon: { iconType: "INFO" }, style: "BADGE_STYLE_TYPE_SIMPLE", label: "Promo" }, false);
    expect(parseAiLabel(strange)).toBe("unknown");
  });

  it.each([
    ["no title", { videoPrimaryInfoRenderer: { badges: [] } }],
    ["badges that are not a list", { videoPrimaryInfoRenderer: { title: { runs: [] }, badges: { metadataBadgeRenderer: {} } } }],
  ])("treats a primary info block with %s as an unknown layout, not as unlabeled", (_name, item) => {
    expect(parseAiLabel({ contents: { twoColumnWatchNextResults: { results: { results: { contents: [item] } } } } })).toBe("unknown");
  });

  it("ignores an AI word on a badge without the info icon", () => {
    const textOnly = withBadge({ style: "BADGE_STYLE_TYPE_SIMPLE", label: "AI" }, false);
    expect(parseAiLabel(textOnly)).toBe("not-ai");
  });
});

describe("AI label page check", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sessionContext = {
    client: { clientName: "WEB_REMIX", clientVersion: "1.20261125.03.00", hl: "de", gl: "DE", visitorData: "visitor-token", rolloutToken: "rollout" },
    user: { onBehalfOfUser: "brand-account" },
    request: { consistencyTokenJars: [{ encryptedTokenJarContents: "jar" }] },
  };

  function stubPage(response: Response, config: Record<string, unknown> = { INNERTUBE_CONTEXT: sessionContext, INNERTUBE_CLIENT_VERSION: "1.20261125.03.00" }) {
    const fetch = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(response));
    vi.stubGlobal("window", { yt: { config_: config } });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  const sentBody = (fetch: ReturnType<typeof stubPage>): unknown => {
    const init = fetch.mock.calls[0]?.[1];
    return JSON.parse(typeof init?.body === "string" ? init.body : "null");
  };

  const request = (videoId: string) => ({ videoId, timeoutMs: CHECK_TIMING.timeoutMs });

  it("asks the WEB client anonymously in English and returns only the label", async () => {
    const fetch = stubPage(new Response(JSON.stringify(readFixture("web-next-ai")), { status: 200 }));
    await expect(runPageScript(script, request("6af5POHr0Ww"))).resolves.toEqual({ kind: "label", label: "ai" });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("/youtubei/v1/next?prettyPrint=false");
    expect(init?.credentials).toBe("omit");
    expect(init?.referrerPolicy).toBe("no-referrer");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends a fixed minimal context with nothing from the signed-in session", async () => {
    const fetch = stubPage(new Response(JSON.stringify(readFixture("web-next-ai")), { status: 200 }));
    await runPageScript(script, request("6af5POHr0Ww"));
    expect(sentBody(fetch)).toStrictEqual({
      videoId: "6af5POHr0Ww",
      context: { client: { clientName: "WEB", clientVersion: "2.20261125.01.00", hl: "en", gl: "US" } },
    });
  });

  it.each([
    ["missing", {}],
    ["in an unknown format", { INNERTUBE_CLIENT_VERSION: "7.0" }],
  ])("falls back to the built-in WEB version when the page's version is %s", async (_name, config) => {
    const fetch = stubPage(new Response(JSON.stringify(readFixture("web-next-ai")), { status: 200 }), config);
    await runPageScript(script, request("6af5POHr0Ww"));
    const clientVersion = /"clientVersion":"([^"]*)"/.exec(JSON.stringify(sentBody(fetch)))?.[1];
    expect(clientVersion).toMatch(/^2\.\d{8}\.01\.00$/);
    expect(clientVersion).not.toBe("2.20261125.01.00");
  });

  it("aborts the page request when the checker stops waiting", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    stubPage(new Response(JSON.stringify(readFixture("web-next-ai")), { status: 200 }));
    await runPageScript(script, request("6af5POHr0Ww"));
    expect(timeout).toHaveBeenCalledWith(CHECK_TIMING.timeoutMs);
    timeout.mockRestore();
  });

  it("passes an HTTP failure back so the caller can back off", async () => {
    stubPage(new Response("slow down", { status: 429 }));
    await expect(runPageScript(script, request("dQw4w9WgXcQ"))).resolves.toEqual({ kind: "http-error", status: 429 });
  });

  it("refuses a malformed video id or time limit before touching the network", async () => {
    const fetch = stubPage(new Response("{}", { status: 200 }));
    await expect(runPageScript(script, request("../../x"))).rejects.toThrow("invalid video id");
    await expect(runPageScript(script, { videoId: "dQw4w9WgXcQ", timeoutMs: 0 })).rejects.toThrow("invalid timeout");
    expect(fetch).not.toHaveBeenCalled();
  });
});
