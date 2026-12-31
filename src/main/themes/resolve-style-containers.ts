import type { ThemeTokens } from "~shared/themes/sdk";

import {
  findMatchingBrace,
  findMatchingDelimiter,
  findNextRuleEnd,
  findTopLevelChar,
  hasBraceToken,
  hasSyntaxNoiseOrUnbalanced,
  hasUnsafeControlOrEscape,
  isAtKeywordStart,
  isCssSpace,
  isFunctionPrefixBlocked,
  isTopLevelPosition,
  scanUnquotedUrl,
  selectorListMayMatchRoot,
  skipComment,
  skipString,
  startsWithAtRule,
  stepBlockStack,
  stripCommentsToSpace,
  trimCssSpace,
  trimOuterCommentsAndSpace,
} from "./css-scan";

const CUSTOM_PROPERTY_DECL = /(--[a-zA-Z0-9_\u0080-\uFFFF-]+)[ \t\n\r\f]*:/g;
const CUSTOM_PROPERTY_NAME = /--[a-zA-Z0-9_\u0080-\uFFFF-]+/g;
const ANY_PROPERTY_NAME = /^--[a-zA-Z0-9_\u0080-\uFFFF-]+$/;
const PLAIN_PROPERTY_NAME = /^--[a-zA-Z0-9_-]+$/;
const SIMPLE_STATIC_VALUE = /^[a-zA-Z0-9_-]+$/;
const MAX_RESOLVED_TOKEN_CHARS = 524288;
const MAX_VAR_STEPS = 64;
const MAX_VAR_DEPTH = 32;
const RESET_FALSE_KEYWORD = /^(?:initial|unset)$/i;
const CSS_WIDE_KEYWORD = /^(?:initial|unset|inherit|revert(?:-[a-z-]+)?)$/i;
const DYNAMIC_KEYWORD = /^(?:inherit|revert(?:-[a-z-]+)?)$/i;
const UNSUPPORTED_SUBSTITUTION_FN = new RegExp("(?:env|attr|if|first-valid|inherit|--[a-zA-Z0-9_\\u0080-\\uFFFF-]+)\\(", "yi");
const VAR_FN = /(?:^|[^a-zA-Z0-9_-])var\(/i;
const VAR_START_FN = new RegExp("var\\(", "yi");
const NESTED_AT_PROPERTY = /@property(?:[ \t\n\r\f/][^{;]*)/gi;
const IMPORTANT_WORD = /important$/i;

function hasUnsupportedOrComplexVar(value: string): boolean {
  let index = 0;
  while (index < value.length) {
    const ch = value[index];
    if (ch === '"' || ch === "'") {
      index = skipString(value, index);
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(value, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    if (!(index > 0 && isFunctionPrefixBlocked(value[index - 1]))) {
      UNSUPPORTED_SUBSTITUTION_FN.lastIndex = index;
      if (UNSUPPORTED_SUBSTITUTION_FN.test(value)) return true;
      VAR_START_FN.lastIndex = index;
      if (VAR_START_FN.test(value)) {
        const open = value.indexOf("(", index);
        const close = findMatchingDelimiter(value, open, ")");
        if (close === -1) return true;
        const inner = value.slice(open + 1, close);
        if (findTopLevelChar(inner, ",") !== -1) return true;
        if (!PLAIN_PROPERTY_NAME.test(trimCssSpace(inner))) return true;
        index = close + 1;
        continue;
      }
    }
    index++;
  }
  return false;
}

function parseDeclValue(rawVal: string): { isDynamic: true } | { isDynamic: false; value: string; isImportant: boolean } {
  const trimmed = trimOuterCommentsAndSpace(rawVal);
  let isImportant = false;
  let valueSlice = trimmed;

  if (IMPORTANT_WORD.test(trimmed)) {
    const wordStart = trimmed.length - "important".length;
    const beforeWord = trimOuterCommentsAndSpace(trimmed.slice(0, wordStart));
    const charBeforeWord = wordStart > 0 ? trimmed[wordStart - 1] : undefined;
    const hasValidSeparator = charBeforeWord === "!" || charBeforeWord === "/" || isCssSpace(charBeforeWord);
    if (hasValidSeparator && beforeWord.endsWith("!") && isTopLevelPosition(beforeWord, beforeWord.length - 1)) {
      isImportant = true;
      valueSlice = trimOuterCommentsAndSpace(beforeWord.slice(0, beforeWord.length - 1));
    }
  }

  if (hasSyntaxNoiseOrUnbalanced(valueSlice) || hasUnsupportedOrComplexVar(valueSlice)) {
    return { isDynamic: true };
  }
  return { isDynamic: false, value: valueSlice, isImportant };
}

function stripOuterParens(input: string): string {
  let text = trimOuterCommentsAndSpace(input);
  while (text.startsWith("(") && text.endsWith(")")) {
    const close = findMatchingDelimiter(text, 0, ")");
    if (close !== text.length - 1) break;
    text = trimOuterCommentsAndSpace(text.slice(1, -1));
  }
  return text;
}

function splitTopLevelKeyword(input: string, keyword: "and" | "or"): string[] {
  const parts: string[] = [];
  const stack: string[] = [];
  let start = 0;
  let index = 0;
  const target = keyword.toLowerCase();

  while (index < input.length) {
    const ch = input[index];
    if (ch === '"' || ch === "'") {
      index = skipString(input, index);
      continue;
    }
    if (ch === "/" && input[index + 1] === "*") {
      index = skipComment(input, index);
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(input, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    if (stack.length === 0 && input.slice(index, index + target.length).toLowerCase() === target) {
      const isPrevBoundary = index === 0 || isCssSpace(input[index - 1]) || (index >= 2 && input[index - 2] === "*" && input[index - 1] === "/");
      const afterIndex = index + target.length;
      const isNextBoundary = afterIndex >= input.length || isCssSpace(input[afterIndex]) || (input[afterIndex] === "/" && input[afterIndex + 1] === "*");
      if (isPrevBoundary && isNextBoundary) {
        parts.push(trimOuterCommentsAndSpace(input.slice(start, index)));
        index = afterIndex;
        start = index;
        continue;
      }
    }
    stepBlockStack(stack, ch);
    index++;
  }
  parts.push(trimOuterCommentsAndSpace(input.slice(start)));
  return parts;
}

function parseStyleQueryToken(rawExpr: string): { name: string; expected: string | undefined } | null {
  if (!/^style\(/i.test(rawExpr)) return null;
  const openIndex = rawExpr.indexOf("(");
  const closeIndex = findMatchingDelimiter(rawExpr, openIndex, ")");
  if (closeIndex !== rawExpr.length - 1) return null;

  const inner = trimOuterCommentsAndSpace(rawExpr.slice(openIndex + 1, closeIndex));
  if (inner === "") return null;

  const colonIndex = findTopLevelChar(inner, ":");
  if (colonIndex === -1) {
    return PLAIN_PROPERTY_NAME.test(inner) ? { name: inner, expected: undefined } : null;
  }

  const name = trimOuterCommentsAndSpace(inner.slice(0, colonIndex));
  if (!PLAIN_PROPERTY_NAME.test(name)) return null;
  const expected = trimOuterCommentsAndSpace(inner.slice(colonIndex + 1));
  if (!SIMPLE_STATIC_VALUE.test(expected) || CSS_WIDE_KEYWORD.test(expected)) return null;
  return { name, expected };
}

function resolveVarExpression(
  value: string,
  tokens: Readonly<ThemeTokens>,
  dynamicTokens: ReadonlySet<string>,
  visiting: Set<string>,
  isStandaloneRequired: boolean,
  cache: Map<string, string | null>,
  budget: { steps: number }
): string | null {
  if (value.length > MAX_RESOLVED_TOKEN_CHARS || hasUnsupportedOrComplexVar(value) || value.includes("\\")) return null;
  if (!VAR_FN.test(value)) return value;

  let out = "";
  let index = 0;
  let varCount = 0;
  let hasNonWhitespaceOutside = false;

  while (index < value.length) {
    const ch = value[index];
    if (ch === '"' || ch === "'") {
      const next = skipString(value, index);
      const segment = value.slice(index, next);
      if (out.length + segment.length > MAX_RESOLVED_TOKEN_CHARS) return null;
      out += segment;
      hasNonWhitespaceOutside = true;
      index = next;
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(value, index) : null;
    if (urlToken) {
      const segment = value.slice(index, urlToken.next);
      if (out.length + segment.length > MAX_RESOLVED_TOKEN_CHARS) return null;
      out += segment;
      hasNonWhitespaceOutside = true;
      index = urlToken.next;
      continue;
    }
    if (!(index > 0 && isFunctionPrefixBlocked(value[index - 1]))) {
      VAR_START_FN.lastIndex = index;
      if (VAR_START_FN.test(value)) {
        budget.steps++;
        if (budget.steps > MAX_VAR_STEPS || visiting.size >= MAX_VAR_DEPTH) return null;
        const open = value.indexOf("(", index);
        const close = findMatchingDelimiter(value, open, ")");
        if (close === -1) return null;
        const args = value.slice(open + 1, close);
        if (findTopLevelChar(args, ",") !== -1) return null;
        const refName = trimCssSpace(args);
        if (!PLAIN_PROPERTY_NAME.test(refName)) return null;
        if (visiting.has(refName) || dynamicTokens.has("*") || dynamicTokens.has(refName)) return null;

        let resolvedRef: string | null;
        if (cache.has(refName)) {
          resolvedRef = cache.get(refName) ?? null;
        } else {
          const refRaw = tokens[refName];
          if (refRaw === undefined || refRaw.length > MAX_RESOLVED_TOKEN_CHARS || CSS_WIDE_KEYWORD.test(refRaw)) {
            cache.set(refName, null);
            return null;
          }
          visiting.add(refName);
          resolvedRef = resolveVarExpression(refRaw, tokens, dynamicTokens, visiting, isStandaloneRequired, cache, budget);
          visiting.delete(refName);
          if (resolvedRef === null || CSS_WIDE_KEYWORD.test(trimCssSpace(resolvedRef))) {
            cache.set(refName, null);
            return null;
          }
          cache.set(refName, resolvedRef);
        }
        if (resolvedRef === null) return null;
        if (out.length + resolvedRef.length > MAX_RESOLVED_TOKEN_CHARS) return null;
        out += resolvedRef;
        varCount++;
        index = close + 1;
        continue;
      }
    }
    if (!isCssSpace(ch)) hasNonWhitespaceOutside = true;
    if (out.length + 1 > MAX_RESOLVED_TOKEN_CHARS) return null;
    out += ch ?? "";
    index++;
  }

  if (isStandaloneRequired && (varCount !== 1 || hasNonWhitespaceOutside)) return null;
  if (CSS_WIDE_KEYWORD.test(trimCssSpace(out))) return null;
  return out;
}

function evaluateStyleCondition(raw: string, tokens: Readonly<ThemeTokens>, dynamicTokens: ReadonlySet<string>): boolean | null {
  if (dynamicTokens.has("*")) return null;
  const expr = stripOuterParens(raw);
  if (expr === "") return null;

  const orParts = splitTopLevelKeyword(expr, "or");
  const andParts = splitTopLevelKeyword(expr, "and");
  if (orParts.length > 1 && andParts.length > 1) return null;

  if (orParts.length > 1) {
    let isAnyTrue = false;
    for (const part of orParts) {
      if (part === "" || /^not(?:[ \t\n\r\f]|\/\*)/i.test(part)) return null;
      const isPartMatch = evaluateStyleCondition(part, tokens, dynamicTokens);
      if (isPartMatch === null) return null;
      if (isPartMatch) isAnyTrue = true;
    }
    return isAnyTrue;
  }

  if (andParts.length > 1) {
    let isAllTrue = true;
    for (const part of andParts) {
      if (part === "" || /^not(?:[ \t\n\r\f]|\/\*)/i.test(part)) return null;
      const isPartMatch = evaluateStyleCondition(part, tokens, dynamicTokens);
      if (isPartMatch === null) return null;
      if (!isPartMatch) isAllTrue = false;
    }
    return isAllTrue;
  }

  if (/^not(?:[ \t\n\r\f]|\/\*)/i.test(expr)) {
    const inner = trimOuterCommentsAndSpace(expr.slice(3));
    if (inner === "" || /^not(?:[ \t\n\r\f]|\/\*)/i.test(inner)) return null;
    const isInnerMatch = evaluateStyleCondition(inner, tokens, dynamicTokens);
    return isInnerMatch === null ? null : !isInnerMatch;
  }

  const parsed = parseStyleQueryToken(expr);
  if (!parsed) return null;
  const { name, expected } = parsed;
  if (dynamicTokens.has(name)) return null;

  const rawActual = tokens[name];
  if (rawActual === undefined || RESET_FALSE_KEYWORD.test(rawActual)) return false;
  if (rawActual.length > MAX_RESOLVED_TOKEN_CHARS || DYNAMIC_KEYWORD.test(rawActual)) return null;

  const visiting = new Set<string>([name]);
  const cache = new Map<string, string | null>();
  const resolved = resolveVarExpression(rawActual, tokens, dynamicTokens, visiting, expected !== undefined, cache, { steps: 0 });
  if (resolved === null || CSS_WIDE_KEYWORD.test(trimCssSpace(resolved))) return null;

  if (expected === undefined) return true;
  if (resolved === "") return false;
  if (!SIMPLE_STATIC_VALUE.test(resolved)) return null;
  return resolved === expected;
}

export function evaluateStyleTokenPresence(name: string, tokens: ThemeTokens, dynamicTokens: ReadonlySet<string>): boolean | null {
  return evaluateStyleCondition(`style(${name})`, tokens, dynamicTokens);
}

function recordPropertyNames(text: string, target: Set<string>): void {
  for (const match of stripCommentsToSpace(text).matchAll(CUSTOM_PROPERTY_NAME)) target.add(match[0]);
}

function recordCustomProperties(body: string, target: Set<string>): void {
  const cleaned = stripCommentsToSpace(body);
  for (const match of cleaned.matchAll(CUSTOM_PROPERTY_DECL)) {
    if (match[1] !== undefined) target.add(match[1]);
  }
  for (const match of cleaned.matchAll(NESTED_AT_PROPERTY)) recordPropertyNames(match[0], target);
}

function scanRootBlock(body: string, out: Map<string, { value: string; isImportant: boolean }>, dynamic: Set<string>): void {
  let index = 0;
  let declStart = 0;
  const stack: string[] = [];

  const flushDecl = (raw: string) => {
    const trimmed = trimOuterCommentsAndSpace(raw);
    if (trimmed === "") return;
    const colon = findTopLevelChar(trimmed, ":");
    if (colon === -1) return;
    const name = trimOuterCommentsAndSpace(trimmed.slice(0, colon));
    if (!name.startsWith("--")) return;
    if (!PLAIN_PROPERTY_NAME.test(name)) {
      recordPropertyNames(name, dynamic);
      return;
    }
    const parsed = parseDeclValue(trimmed.slice(colon + 1));
    if (parsed.isDynamic) {
      dynamic.add(name);
      return;
    }
    const prev = out.get(name);
    if (prev && prev.isImportant && !parsed.isImportant) return;
    out.set(name, { value: parsed.value, isImportant: parsed.isImportant });
  };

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
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(body, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    if (stack.length === 0 && ch === ";") {
      flushDecl(body.slice(declStart, index));
      index++;
      declStart = index;
      continue;
    }
    if (stack.length === 0 && ch === "{") {
      const prefix = trimOuterCommentsAndSpace(body.slice(declStart, index));
      const close = findMatchingBrace(body, index);
      if (close === -1) {
        recordCustomProperties(body.slice(declStart), dynamic);
        return;
      }
      recordCustomProperties(body.slice(index + 1, close), dynamic);
      const colonIndex = findTopLevelChar(prefix, ":");
      const propCandidate = colonIndex === -1 ? "" : trimOuterCommentsAndSpace(prefix.slice(0, colonIndex));
      if (ANY_PROPERTY_NAME.test(propCandidate)) {
        dynamic.add(propCandidate);
        let peek = close + 1;
        while (peek < body.length) {
          if (isCssSpace(body[peek])) {
            peek++;
            continue;
          }
          if (body[peek] === "/" && body[peek + 1] === "*") {
            peek = skipComment(body, peek);
            continue;
          }
          break;
        }
        if (peek >= body.length) return;
        if (body[peek] === ";") {
          index = peek + 1;
          declStart = index;
          continue;
        }
      }
      if (prefix.includes("--")) {
        recordPropertyNames(prefix, dynamic);
      }
      recordCustomProperties(body.slice(declStart), dynamic);
      return;
    }
    stepBlockStack(stack, ch);
    index++;
  }
  if (declStart < body.length) flushDecl(body.slice(declStart));
}

export function analyzeRootCss(css: string): { tokens: ThemeTokens; dynamicTokens: Set<string> } {
  if (hasUnsafeControlOrEscape(css)) {
    return { tokens: {}, dynamicTokens: new Set(["*"]) };
  }

  const entries = new Map<string, { value: string; isImportant: boolean }>();
  const dynamicTokens = new Set<string>();
  let index = 0;

  while (index < css.length) {
    const ch = css[index];
    if (ch === undefined || isCssSpace(ch)) {
      index++;
      continue;
    }
    if (ch === "/" && css[index + 1] === "*") {
      index = skipComment(css, index);
      continue;
    }
    const delim = findNextRuleEnd(css, index, isAtKeywordStart(css, index));
    if (!delim) break;
    if (delim.char === ";") {
      index = delim.index + 1;
      continue;
    }
    const open = delim.index;
    const close = findMatchingBrace(css, open);
    const prelude = trimOuterCommentsAndSpace(css.slice(index, open));
    if (close === -1) {
      if (startsWithAtRule(prelude, "@property")) recordPropertyNames(prelude, dynamicTokens);
      recordCustomProperties(css.slice(open + 1), dynamicTokens);
      break;
    }
    const body = css.slice(open + 1, close);
    if (prelude.startsWith("@")) {
      if (startsWithAtRule(prelude, "@property")) {
        recordPropertyNames(prelude, dynamicTokens);
      }
      recordCustomProperties(body, dynamicTokens);
    } else if (prelude.toLowerCase() === ":root") {
      scanRootBlock(body, entries, dynamicTokens);
    } else {
      recordCustomProperties(body, dynamicTokens);
    }
    index = close + 1;
  }

  const tokens: ThemeTokens = {};
  for (const [name, entry] of entries) tokens[name] = entry.value;
  return { tokens, dynamicTokens };
}

export function findDynamicTokens(css: string): Set<string> {
  return analyzeRootCss(css).dynamicTokens;
}

function inspectContainerBody(body: string, shouldCheckRootSelectors: boolean): boolean {
  let index = 0;
  while (index < body.length) {
    const ch = body[index];
    if (ch === undefined || isCssSpace(ch)) {
      index++;
      continue;
    }
    if (ch === "/" && body[index + 1] === "*") {
      index = skipComment(body, index);
      continue;
    }
    const delim = findNextRuleEnd(body, index, isAtKeywordStart(body, index));
    if (delim?.char !== "{") return false;
    const open = delim.index;
    const close = findMatchingBrace(body, open);
    if (close === -1) return false;
    const prelude = trimOuterCommentsAndSpace(body.slice(index, open));
    const inner = body.slice(open + 1, close);

    if (prelude.startsWith("@")) {
      if (startsWithAtRule(prelude, "@container")) {
        if (!shouldCheckRootSelectors && !inspectContainerBody(inner, false)) return false;
        index = close + 1;
        continue;
      }
      if (startsWithAtRule(prelude, "@media") || startsWithAtRule(prelude, "@supports")) {
        if (!inspectContainerBody(inner, shouldCheckRootSelectors)) return false;
        index = close + 1;
        continue;
      }
      return false;
    }

    if (hasBraceToken(inner)) return false;
    if (shouldCheckRootSelectors && selectorListMayMatchRoot(prelude)) return false;
    index = close + 1;
  }
  return true;
}

function resolveRuleList(css: string, tokens: Readonly<ThemeTokens>, dynamicTokens: ReadonlySet<string>): string {
  let out = "";
  let index = 0;

  while (index < css.length) {
    const ch = css[index];
    if (ch === undefined) break;
    if (isCssSpace(ch)) {
      out += ch;
      index++;
      continue;
    }
    if (ch === "/" && css[index + 1] === "*") {
      const next = skipComment(css, index);
      out += css.slice(index, next);
      index = next;
      continue;
    }

    const delim = findNextRuleEnd(css, index, isAtKeywordStart(css, index));
    if (!delim) {
      out += css.slice(index);
      break;
    }
    if (delim.char === ";") {
      out += css.slice(index, delim.index + 1);
      index = delim.index + 1;
      continue;
    }

    const open = delim.index;
    const close = findMatchingBrace(css, open);
    if (close === -1) {
      out += css.slice(index);
      break;
    }

    const prelude = trimOuterCommentsAndSpace(css.slice(index, open));
    const body = css.slice(open + 1, close);

    if (startsWithAtRule(prelude, "@container")) {
      const queryPrelude = trimOuterCommentsAndSpace(prelude.slice("@container".length));
      const hasContainerName = !/^(?:\(|not(?:[ \t\n\r\f]|\/\*)|style\()/i.test(queryPrelude);
      const isMatched = hasContainerName ? null : evaluateStyleCondition(queryPrelude, tokens, dynamicTokens);

      if (isMatched === true) {
        const resolvedBody = resolveRuleList(body, tokens, dynamicTokens);
        if (inspectContainerBody(resolvedBody, true)) {
          out += resolvedBody;
        } else {
          out += `${css.slice(index, open + 1)}${resolvedBody}}`;
        }
      } else if (isMatched === false) {
        if (!inspectContainerBody(body, false)) {
          out += css.slice(index, close + 1);
        }
      } else {
        out += css.slice(index, close + 1);
      }
      index = close + 1;
      continue;
    }

    if (startsWithAtRule(prelude, "@media") || startsWithAtRule(prelude, "@supports") || startsWithAtRule(prelude, "@layer")) {
      out += `${css.slice(index, open + 1)}${resolveRuleList(body, tokens, dynamicTokens)}}`;
      index = close + 1;
      continue;
    }

    out += css.slice(index, close + 1);
    index = close + 1;
  }

  return out;
}

export function resolveStyleContainers(css: string, tokens: Readonly<ThemeTokens>, dynamicTokens: ReadonlySet<string> = new Set()): string {
  if (dynamicTokens.has("*") || hasUnsafeControlOrEscape(css)) return css;
  return resolveRuleList(css, tokens, dynamicTokens);
}
