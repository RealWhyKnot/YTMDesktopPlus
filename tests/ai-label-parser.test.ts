import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("ignores an AI word on a badge without the info icon", () => {
    const textOnly = withBadge({ style: "BADGE_STYLE_TYPE_SIMPLE", label: "AI" }, false);
    expect(parseAiLabel(textOnly)).toBe("not-ai");
  });
});

describe("AI label page check", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubPage(response: Response) {
    const fetch = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(response));
    vi.stubGlobal("window", { yt: { config_: { INNERTUBE_CONTEXT: { client: { clientName: "WEB_REMIX", hl: "de", gl: "DE" } } } } });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  it("asks the WEB client anonymously in English and returns only the label", async () => {
    const fetch = stubPage(new Response(JSON.stringify(readFixture("web-next-ai")), { status: 200 }));
    await expect(runPageScript(script, { videoId: "6af5POHr0Ww" })).resolves.toEqual({ kind: "label", label: "ai" });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("/youtubei/v1/next?prettyPrint=false");
    expect(init?.credentials).toBe("omit");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const body: unknown = JSON.parse(typeof init?.body === "string" ? init.body : "null");
    expect(body).toMatchObject({ videoId: "6af5POHr0Ww", context: { client: { clientName: "WEB", hl: "en", gl: "DE" } } });
  });

  it("passes an HTTP failure back so the caller can back off", async () => {
    stubPage(new Response("slow down", { status: 429 }));
    await expect(runPageScript(script, { videoId: "dQw4w9WgXcQ" })).resolves.toEqual({ kind: "http-error", status: 429 });
  });

  it("refuses a malformed video id before touching the network", async () => {
    const fetch = stubPage(new Response("{}", { status: 200 }));
    await expect(runPageScript(script, { videoId: "../../x" })).rejects.toThrow("invalid video id");
    expect(fetch).not.toHaveBeenCalled();
  });
});
