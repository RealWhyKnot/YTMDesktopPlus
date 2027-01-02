import { stripAtProperties, stripRootDeclarations, stripTitleOnlyFontFaces, type BundledCss } from "./css-bundle";
import {
  findMatchingBrace,
  findNextRuleEnd,
  findTopLevelChar,
  hasUnsafeControlOrEscape,
  isAtKeywordStart,
  isCssSpace,
  scanUnquotedUrl,
  skipComment,
  skipString,
  stepBlockStack,
  stripCommentsToSpace,
  trimOuterCommentsAndSpace,
} from "./css-scan";
import { analyzeRootCss, evaluateStyleTokenPresence, resolveStyleContainers } from "./resolve-style-containers";

export const SLEEVE_PREVIEW_TOKENS = new Set(["--ytmd-sleeve", "--ytmd-inset", "--ytmd-mark", "--ytmd-cut", "--ytmd-foil", "--ytmd-lift"]);

const APP_EXCLUDED_SCENE_TOKENS = new Set([
  "--ytmd-scene",
  "--ytmd-light",
  "--ytmd-foreground",
  "--ytmd-contour",
  "--ytmd-cycle",
  "--ytmd-tile",
  "--ytmd-pan",
  "--ytmd-sway",
  "--ytmd-rise",
  "--ytmd-flow",
  "--ytmd-path",
  "--ytmd-backlight",
  "--ytmd-width",
  "--ytmd-height",
  "--ytmd-align",
  "--ytmd-origin",
  ...SLEEVE_PREVIEW_TOKENS,
]);

const APP_SCENE_SENTINELS = new Map<string, string>([
  ["--ytmd-scene", "1"],
  ["--ytmd-sleeve", "1"],
]);

const PLAYHEAD_DYNAMIC_PROPERTIES = new Set(["--ytmd-position", "--ytmd-elapsed"]);
const CUSTOM_PROPERTY_TOKEN = /--[a-zA-Z0-9_\u0080-\uFFFF-]+/g;
const PLAIN_CUSTOM_PROPERTY = /^--[a-zA-Z0-9_\u0080-\uFFFF-]+$/;

function hasUnbalancedDelimiters(css: string): boolean {
  const stack: string[] = [];
  let index = 0;
  while (index < css.length) {
    const ch = css[index];
    if (ch === '"' || ch === "'") {
      index = skipString(css, index);
      continue;
    }
    if (ch === "/" && css[index + 1] === "*") {
      index = skipComment(css, index);
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(css, index) : null;
    if (urlToken) {
      if (!urlToken.isValid) return true;
      index = urlToken.next;
      continue;
    }
    if (ch === "{") stack.push("}");
    else if (ch === "(") stack.push(")");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === ")" || ch === "]") {
      if (stack.pop() !== ch) return true;
    }
    index++;
  }
  return stack.length !== 0;
}

function hasUnsafeSource(sources: readonly string[]): boolean {
  return sources.some((src) => src !== "" && (hasUnsafeControlOrEscape(src) || hasUnbalancedDelimiters(src)));
}

function splitDeclarations(body: string): string[] {
  const parts: string[] = [];
  const stack: string[] = [];
  let start = 0;
  let index = 0;
  while (index < body.length) {
    const ch = body[index];
    if (ch === '"' || ch === "'") {
      index = skipString(body, index);
      continue;
    }
    if (ch === "/" && body[index + 1] === "*") {
      index = skipComment(body, index);
      continue;
    }
    if (stack.length === 0 && ch === ";") {
      parts.push(body.slice(start, index));
      start = index + 1;
    } else {
      stepBlockStack(stack, ch);
    }
    index++;
  }
  if (start < body.length) parts.push(body.slice(start));
  return parts;
}

function addTokensFrom(text: string, target: Set<string>): void {
  for (const match of text.matchAll(CUSTOM_PROPERTY_TOKEN)) target.add(match[0]);
}

function collectReferencedTokens(sources: readonly string[]): Set<string> {
  const referenced = new Set<string>();
  for (const raw of sources) {
    if (!raw) continue;
    const css = stripCommentsToSpace(raw);
    let index = 0;
    while (index < css.length) {
      const ch = css[index];
      if (ch === undefined || isCssSpace(ch)) {
        index++;
        continue;
      }
      const delim = findNextRuleEnd(css, index, isAtKeywordStart(css, index));
      if (!delim) {
        addTokensFrom(css.slice(index), referenced);
        break;
      }
      if (delim.char === ";") {
        addTokensFrom(css.slice(index, delim.index + 1), referenced);
        index = delim.index + 1;
        continue;
      }
      const open = delim.index;
      const close = findMatchingBrace(css, open);
      if (close === -1) {
        addTokensFrom(css.slice(index), referenced);
        break;
      }
      const prelude = trimOuterCommentsAndSpace(css.slice(index, open));
      if (prelude.toLowerCase() === ":root") {
        for (const rawDecl of splitDeclarations(css.slice(open + 1, close))) {
          const trimmed = trimOuterCommentsAndSpace(rawDecl);
          if (trimmed === "") continue;
          const colon = findTopLevelChar(trimmed, ":");
          if (colon !== -1 && PLAIN_CUSTOM_PROPERTY.test(trimOuterCommentsAndSpace(trimmed.slice(0, colon)))) {
            addTokensFrom(trimmed.slice(colon + 1), referenced);
          } else {
            addTokensFrom(trimmed, referenced);
          }
        }
      } else {
        addTokensFrom(css.slice(index, close + 1), referenced);
      }
      index = close + 1;
    }
  }
  return referenced;
}

export type ScopedThemeCss = {
  ytmUserCss: string;
  sharedForYtm: string;
  sharedForApp: string;
  ytmForPage: string;
};

type Sheets = { css: string; rawParts: readonly string[]; bundles: readonly BundledCss[] };

const scopes = new WeakMap<BundledCss, { sources: readonly BundledCss[]; css: ScopedThemeCss }>();

export function scopeThemeCss(
  base: { appCss: string; ytmTokensCss: string },
  rawYtmUserCss: string,
  shared: Sheets,
  app: Sheets,
  ytm: Sheets,
  shouldCache: boolean
): ScopedThemeCss {
  const sources = [...shared.bundles, ...app.bundles, ...ytm.bundles];
  const key = shouldCache ? sources[0] : undefined;
  const previous = key && scopes.get(key);
  if (previous?.sources.length === sources.length && sources.every((source, index) => source === previous.sources[index])) return previous.css;

  const sharedParts = shared.rawParts;
  const appParts = app.rawParts;
  const ytmParts = ytm.rawParts;
  const ytmAllParts = [base.appCss, base.ytmTokensCss, rawYtmUserCss, ...sharedParts, ...ytmParts].filter(Boolean);
  const ytmCascade = hasUnsafeSource(ytmAllParts) ? { tokens: {}, dynamicTokens: new Set<string>(["*"]) } : analyzeRootCss(ytmAllParts.join("\n"));
  let ytmUserCss = resolveStyleContainers(rawYtmUserCss, ytmCascade.tokens, ytmCascade.dynamicTokens);
  if (evaluateStyleTokenPresence("--ytmd-cycle", ytmCascade.tokens, ytmCascade.dynamicTokens) === true) {
    ytmUserCss = stripAtProperties(ytmUserCss, PLAYHEAD_DYNAMIC_PROPERTIES);
  }
  let sharedForYtm = shared.css;
  let ytmForPage = ytm.css;
  if (!ytmCascade.dynamicTokens.has("*")) {
    const ytmReferenced = collectReferencedTokens([ytmUserCss, ...sharedParts, ...ytmParts]);
    const removableSleeveTokens = new Set(
      [...SLEEVE_PREVIEW_TOKENS].filter(
        (token) => evaluateStyleTokenPresence(token, ytmCascade.tokens, ytmCascade.dynamicTokens) !== null && !ytmReferenced.has(token)
      )
    );
    if (removableSleeveTokens.size > 0) {
      sharedForYtm = stripRootDeclarations(shared.css, removableSleeveTokens);
      if ([...removableSleeveTokens].some((name) => ytmParts.some((part) => part.includes(name))))
        ytmForPage = stripRootDeclarations(ytm.css, removableSleeveTokens);
    }
  }
  let sharedForApp = shared.css;
  const appAllParts = [base.appCss, ...sharedParts, ...appParts].filter(Boolean);
  const appUsageCss = appAllParts.join("\n");
  const appCascade = hasUnsafeSource(appAllParts) ? { tokens: {}, dynamicTokens: new Set<string>(["*"]) } : analyzeRootCss(appUsageCss);
  if (!appCascade.dynamicTokens.has("*")) {
    const appReferenced = collectReferencedTokens([...sharedParts, ...appParts]);
    const removableAppTokens = new Set(
      [...APP_EXCLUDED_SCENE_TOKENS].filter((token) => {
        if (appReferenced.has(token)) return false;
        if (!APP_SCENE_SENTINELS.has(token)) return true;
        return evaluateStyleTokenPresence(token, appCascade.tokens, appCascade.dynamicTokens) !== null;
      })
    );
    if (removableAppTokens.size > 0) sharedForApp = stripRootDeclarations(shared.css, removableAppTokens, APP_SCENE_SENTINELS);
    const hasAppScene = evaluateStyleTokenPresence("--ytmd-scene", appCascade.tokens, appCascade.dynamicTokens) === true;
    const hasAppSleeve = evaluateStyleTokenPresence("--ytmd-sleeve", appCascade.tokens, appCascade.dynamicTokens) === true;
    if (hasAppScene || hasAppSleeve) sharedForApp = stripTitleOnlyFontFaces(sharedForApp, appUsageCss);
  }
  const css = { ytmUserCss, sharedForYtm, sharedForApp, ytmForPage };
  if (key) scopes.set(key, { sources, css });
  return css;
}
