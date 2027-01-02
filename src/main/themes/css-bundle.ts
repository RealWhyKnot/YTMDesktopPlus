import fs from "fs";
import path from "path";
import { isContainedRelativePath } from "./validate-manifest";
import { preprocessCss, tokenizeCss, type CssToken, type CssTokenType } from "./css-tokenizer";
import {
  findMatchingBrace,
  findNextRuleEnd,
  findTopLevelChar,
  isAtKeywordStart,
  isCssSpace,
  scanUnquotedUrl,
  skipComment,
  skipString,
  startsWithAtRule,
  stepBlockStack,
  stripCommentsToSpace,
  trimCssSpace,
  trimOuterCommentsAndSpace,
} from "./css-scan";

export type BundledCss = {
  css: string;
  warnings: string[];
  dependencies?: string[];
};

export type BundleThemeCssOptions = {
  inlineAssets?: boolean;
};

const MAX_INLINE_BYTES = 4 * 1024 * 1024;

const MIME_BY_EXTENSION = new Map([
  [".woff2", "font/woff2"],
  [".woff", "font/woff"],
  [".ttf", "font/ttf"],
  [".otf", "font/otf"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".svg", "image/svg+xml"],
]);

const URL_FUNCTIONS = new Set(["url", "src"]);
const IMAGE_LIST_FUNCTIONS = new Set(["image-set", "-webkit-image-set", "image", "cross-fade", "-webkit-cross-fade"]);
const DYNAMIC_FUNCTIONS = new Set(["var", "env", "attr"]);
const CLOSER: Partial<Record<CssTokenType, CssTokenType>> = { function: ")", "(": ")", "[": "]", "{": "}" };

type Resolution = { kind: "keep" } | { kind: "replace"; url: string } | { kind: "remove" };

export function canInlineAsset(filePath: string): boolean {
  const mime = MIME_BY_EXTENSION.get(path.extname(filePath).toLowerCase());
  if (!mime) return false;
  const stats = fs.statSync(filePath);
  return stats.isFile() && stats.size <= MAX_INLINE_BYTES;
}

export function inlineAsset(filePath: string): string | null {
  const mime = MIME_BY_EXTENSION.get(path.extname(filePath).toLowerCase());
  if (!mime) return null;
  const stats = fs.statSync(filePath);
  if (!stats.isFile() || stats.size > MAX_INLINE_BYTES) return null;
  return `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

const trimControls = (value: string) => {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) <= 0x20) start++;
  while (end > start && value.charCodeAt(end - 1) <= 0x20) end--;
  return value.slice(start, end);
};

const quoteCss = (value: string) => `"${value.replace(/[\\"]/g, (char) => `\\${char}`).replace(/\n/g, "\\a ")}"`;

export function bundleThemeCss(css: string, themeDir: string, options?: BundleThemeCssOptions): BundledCss {
  const isInliningAssets = options?.inlineAssets !== false;
  const warnings: string[] = [];
  const dependencies = new Set<string>();
  const seen = new Set<string>();
  const warn = (message: string) => {
    if (seen.has(message)) return;
    seen.add(message);
    warnings.push(message);
  };

  const resolveReference = (value: string): Resolution => {
    const raw = trimControls(value.replace(/[\t\n\r]/g, ""));
    if (raw === "") return { kind: "keep" };
    if (/^data:/i.test(raw)) return { kind: "keep" };
    if (raw.startsWith("#")) return { kind: "keep" };
    if (/^[\\/]{2}/.test(raw) || (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[a-z]:/i.test(raw))) {
      warn(`remote url was removed: ${raw.slice(0, 80)}`);
      return { kind: "remove" };
    }

    const reference = raw.split(/[?#]/)[0] ?? "";
    if (!isContainedRelativePath(reference)) {
      warn(`url must stay inside the theme folder: ${reference.slice(0, 80)}`);
      return { kind: "remove" };
    }

    const absolute = path.resolve(themeDir, reference);
    if (path.relative(themeDir, absolute).startsWith("..")) {
      warn(`url must stay inside the theme folder: ${reference.slice(0, 80)}`);
      return { kind: "remove" };
    }

    try {
      const dataUrl = isInliningAssets ? inlineAsset(absolute) : canInlineAsset(absolute) ? "" : null;
      if (dataUrl === null) {
        warn(`file could not be embedded: ${reference.slice(0, 80)}`);
        return { kind: "remove" };
      }
      dependencies.add(absolute);
      return isInliningAssets ? { kind: "replace", url: dataUrl } : { kind: "keep" };
    } catch {
      warn(`file is missing: ${reference.slice(0, 80)}`);
      return { kind: "remove" };
    }
  };

  const source = preprocessCss(css);
  const tokens = tokenizeCss(source);
  const tokenAt = (index: number): CssToken => {
    const token = tokens[index];
    if (token === undefined) throw new Error(`Missing CSS token at ${index}`);
    return token;
  };
  const text = (token: CssToken) => source.slice(token.start, token.end);
  const significant = (token: CssToken) => token.type !== "whitespace" && token.type !== "comment";
  const isDynamic = (token: CssToken) => token.type === "function" && DYNAMIC_FUNCTIONS.has(token.value.toLowerCase());

  const blockEnd = (open: number): number => {
    const firstCloser = CLOSER[tokenAt(open).type];
    if (firstCloser === undefined) throw new Error(`CSS token at ${open} does not open a block`);
    const stack: CssTokenType[] = [firstCloser];
    for (let i = open + 1; i < tokens.length; i++) {
      const closer = CLOSER[tokenAt(i).type];
      if (closer) stack.push(closer);
      else if (tokenAt(i).type === stack[stack.length - 1]) {
        stack.pop();
        if (stack.length === 0) return i;
      }
    }
    return tokens.length;
  };

  const atRuleEnd = (start: number, limit: number): number => {
    for (let i = start + 1; i < limit; i++) {
      const type = tokenAt(i).type;
      if (type === ";") return i + 1;
      if (type === "}") return i;
      if (type === "{") return Math.min(blockEnd(i) + 1, limit);
      if (CLOSER[type]) i = blockEnd(i);
    }
    return limit;
  };

  const urlFunction = (open: number, close: number): string => {
    const isTerminated = close < tokens.length;
    let first: CssToken | undefined;
    let significantCount = 0;
    let hasDynamic = false;
    for (let i = open + 1; i < close; i++) {
      const token = tokenAt(i);
      if (!significant(token)) continue;
      first ??= token;
      significantCount++;
      if (isDynamic(token)) hasDynamic = true;
    }
    if (first === undefined) return isTerminated ? source.slice(tokenAt(open).start, tokenAt(close).end) : "url()";
    if (significantCount === 1 && first.type === "string" && !first.unterminated) {
      const resolution = resolveReference(first.value);
      if (resolution.kind === "remove") return "none";
      if (resolution.kind === "replace") return `url(${quoteCss(resolution.url)})`;
      return isTerminated ? source.slice(tokenAt(open).start, tokenAt(close).end) : `url(${quoteCss(first.value)})`;
    }
    if (hasDynamic) warn("a url built from var(), env() or attr() was removed");
    else warn("a url that could not be read was removed");
    return "none";
  };

  const hasDynamicInRange = (from: number, to: number): boolean => {
    for (let i = from; i < to; i++) {
      if (isDynamic(tokenAt(i))) return true;
    }
    return false;
  };

  const emit = (from: number, to: number, isImageList: boolean): { text: string; blocked: boolean; open: CssTokenType[] } => {
    let out = "";
    let isBlocked = false;
    const open: CssTokenType[] = [];
    for (let i = from; i < to; i++) {
      const token = tokenAt(i);
      if (token.type === "at-keyword" && token.value.toLowerCase() === "import") {
        warn("@import was removed: a theme may not pull in stylesheets");
        out += " ";
        i = atRuleEnd(i, to) - 1;
        continue;
      }
      if (token.type === "function" && URL_FUNCTIONS.has(token.value.toLowerCase())) {
        const close = Math.min(blockEnd(i), to);
        out += urlFunction(i, close);
        i = close;
        continue;
      }
      if (token.type === "function" && IMAGE_LIST_FUNCTIONS.has(token.value.toLowerCase())) {
        const close = Math.min(blockEnd(i), to);
        if (hasDynamicInRange(i + 1, close)) {
          warn("a url built from var(), env() or attr() was removed");
          out += "none";
        } else {
          const body = emit(i + 1, close, true);
          if (body.blocked) out += "none";
          else out += text(token) + body.text + (close < tokens.length ? text(tokenAt(close)) : [...body.open].reverse().join("") + ")");
        }
        i = close;
        continue;
      }
      if (token.type === "url") {
        const resolution = resolveReference(token.value);
        if (resolution.kind === "remove") out += "none";
        else if (resolution.kind === "replace") out += `url(${quoteCss(resolution.url)})`;
        else out += token.unterminated ? `url(${quoteCss(token.value)})` : text(token);
        continue;
      }
      if (token.type === "bad-url") {
        warn("a url that could not be read was removed");
        out += "none";
        continue;
      }
      if (isImageList && open.length === 0 && token.type === "string") {
        const resolution = resolveReference(token.value);
        if (resolution.kind === "remove") isBlocked = true;
        else if (resolution.kind === "replace") out += quoteCss(resolution.url);
        else out += token.unterminated ? quoteCss(token.value) : text(token);
        continue;
      }

      if (token.type === "comment" && token.unterminated) out += `${text(token)}*/`;
      else if (token.type === "string" && token.unterminated) out += quoteCss(token.value);
      else out += text(token);

      const closer = CLOSER[token.type];
      if (closer) open.push(closer);
      else if (open.length > 0 && token.type === open[open.length - 1]) open.pop();
    }
    return { text: out, blocked: isBlocked, open };
  };

  const result = emit(0, tokens.length, false);
  let output = result.text + [...result.open].reverse().join("");
  if (output !== "" && !/\s$/.test(output)) output += "\n";
  return dependencies.size > 0 ? { css: output, warnings, dependencies: [...dependencies] } : { css: output, warnings };
}

export function bundleThemeFile(themeDir: string, relativePath: string, options?: BundleThemeCssOptions): BundledCss {
  const absolute = path.resolve(themeDir, relativePath);
  if (path.relative(themeDir, absolute).startsWith("..")) {
    return { css: "", warnings: [`stylesheet must stay inside the theme folder: ${relativePath}`] };
  }
  try {
    return bundleThemeCss(fs.readFileSync(absolute, "utf8"), themeDir, options);
  } catch {
    return { css: "", warnings: [`stylesheet is missing: ${relativePath}`] };
  }
}

export function hasBundleDirectives(css: string): boolean {
  return /@import|url\(|src\(/i.test(css);
}

function splitTopLevelDeclarations(body: string): string[] {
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
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(body, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    if (stack.length === 0 && ch === ";") {
      parts.push(body.slice(start, index));
      index++;
      start = index;
      continue;
    }
    stepBlockStack(stack, ch);
    index++;
  }
  if (start < body.length) parts.push(body.slice(start));
  return parts;
}

export function stripRootDeclarations(css: string, names: ReadonlySet<string>, sentinels?: ReadonlyMap<string, string>): string {
  if (names.size === 0 || css === "") return css;
  let out = "";
  let index = 0;
  let isChanged = false;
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
    if (prelude.toLowerCase() !== ":root") {
      out += css.slice(index, close + 1);
      index = close + 1;
      continue;
    }
    const body = css.slice(open + 1, close);
    const kept: string[] = [];
    let isBlockChanged = false;
    for (const rawDecl of splitTopLevelDeclarations(body)) {
      const trimmed = trimOuterCommentsAndSpace(rawDecl);
      if (trimmed === "") continue;
      const colon = findTopLevelChar(trimmed, ":");
      if (colon === -1) {
        kept.push(trimmed);
        continue;
      }
      const rawProp = trimOuterCommentsAndSpace(trimmed.slice(0, colon));
      const prop = rawProp.startsWith("--") ? rawProp : rawProp.toLowerCase();
      if (!names.has(prop)) {
        kept.push(trimmed);
        continue;
      }
      isBlockChanged = true;
      const sentinel = sentinels?.get(prop);
      if (sentinel !== undefined) {
        const rawVal = trimOuterCommentsAndSpace(trimmed.slice(colon + 1));
        const cleanedVal = trimCssSpace(stripCommentsToSpace(rawVal));
        const isImportant = /\s*!\s*important$/i.test(cleanedVal);
        const bareVal = isImportant ? trimCssSpace(cleanedVal.replace(/\s*!\s*important$/i, "")) : cleanedVal;
        const isKeepRaw = bareVal === "" || /^(?:initial|unset|inherit|revert(?:-[a-z-]+)?)$/i.test(bareVal);
        kept.push(isKeepRaw ? trimmed : `${prop}: ${sentinel}${isImportant ? " !important" : ""}`);
      }
    }
    if (isBlockChanged) {
      isChanged = true;
      out += kept.length > 0 ? `${css.slice(index, open + 1)} ${kept.join("; ")}; }` : "";
    } else {
      out += css.slice(index, close + 1);
    }
    index = close + 1;
  }
  return isChanged ? out : css;
}

function normalizeFamilyName(raw: string): string {
  const trimmed = trimCssSpace(raw);
  const isQuoted = (trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"));
  return (isQuoted ? trimmed.slice(1, -1).trim() : trimmed).replace(/\s+/g, " ").toLowerCase();
}

function parseFamilyList(value: string): string[] {
  const families: string[] = [];
  const stack: string[] = [];
  let start = 0;
  let index = 0;
  while (index < value.length) {
    const ch = value[index];
    if (ch === '"' || ch === "'") {
      index = skipString(value, index);
      continue;
    }
    if (stack.length === 0 && ch === ",") {
      const name = normalizeFamilyName(value.slice(start, index));
      if (name !== "") families.push(name);
      start = index + 1;
    } else {
      stepBlockStack(stack, ch);
    }
    index++;
  }
  const tail = normalizeFamilyName(value.slice(start));
  if (tail !== "") families.push(tail);
  return families;
}

export function stripTitleOnlyFontFaces(css: string, usageCss: string): string {
  if (!/@font-face/i.test(css)) return css;
  const titleFamilies = new Set<string>();
  const outsideChunks: string[] = [];
  let scan = 0;
  while (scan < usageCss.length) {
    const ch = usageCss[scan];
    if (ch === undefined || isCssSpace(ch)) {
      scan++;
      continue;
    }
    if (ch === "/" && usageCss[scan + 1] === "*") {
      scan = skipComment(usageCss, scan);
      continue;
    }
    const delim = findNextRuleEnd(usageCss, scan, isAtKeywordStart(usageCss, scan));
    if (!delim) {
      outsideChunks.push(stripCommentsToSpace(usageCss.slice(scan)));
      break;
    }
    if (delim.char === ";") {
      outsideChunks.push(stripCommentsToSpace(usageCss.slice(scan, delim.index + 1)));
      scan = delim.index + 1;
      continue;
    }
    const open = delim.index;
    const close = findMatchingBrace(usageCss, open);
    if (close === -1) {
      outsideChunks.push(stripCommentsToSpace(usageCss.slice(scan)));
      break;
    }
    const prelude = trimOuterCommentsAndSpace(usageCss.slice(scan, open));
    if (startsWithAtRule(prelude, "@font-face")) {
      scan = close + 1;
      continue;
    }
    if (prelude.toLowerCase() === ":root") {
      const body = usageCss.slice(open + 1, close);
      for (const rawDecl of splitTopLevelDeclarations(body)) {
        const trimmed = trimOuterCommentsAndSpace(rawDecl);
        if (trimmed === "") continue;
        const colon = findTopLevelChar(trimmed, ":");
        if (colon === -1) {
          outsideChunks.push(stripCommentsToSpace(trimmed));
          continue;
        }
        const rawProp = trimOuterCommentsAndSpace(trimmed.slice(0, colon));
        if (rawProp === "--font-title") {
          const val = trimCssSpace(stripCommentsToSpace(trimmed.slice(colon + 1))).replace(/\s*!\s*important$/i, "");
          for (const family of parseFamilyList(val)) titleFamilies.add(family);
        } else {
          outsideChunks.push(stripCommentsToSpace(trimmed));
        }
      }
      scan = close + 1;
      continue;
    }
    outsideChunks.push(stripCommentsToSpace(usageCss.slice(scan, close + 1)));
    scan = close + 1;
  }
  const outsideCss = outsideChunks.join("\n");
  if (/--font-title(?![a-zA-Z0-9_-])/.test(outsideCss)) return css;
  const normalizedOutside = outsideCss.replace(/\s+/g, " ").toLowerCase();
  const removable = new Set([...titleFamilies].filter((family) => !normalizedOutside.includes(family)));
  if (removable.size === 0) return css;

  let out = "";
  let index = 0;
  let isChanged = false;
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
    if (startsWithAtRule(prelude, "@font-face")) {
      const body = css.slice(open + 1, close);
      let family = "";
      for (const rawDecl of splitTopLevelDeclarations(body)) {
        const trimmed = trimOuterCommentsAndSpace(rawDecl);
        const colon = findTopLevelChar(trimmed, ":");
        if (colon === -1) continue;
        if (trimOuterCommentsAndSpace(trimmed.slice(0, colon)).toLowerCase() === "font-family") {
          family = normalizeFamilyName(stripCommentsToSpace(trimmed.slice(colon + 1)));
        }
      }
      if (family !== "" && removable.has(family)) {
        isChanged = true;
        index = close + 1;
        continue;
      }
    }
    out += css.slice(index, close + 1);
    index = close + 1;
  }
  return isChanged ? out : css;
}

export function stripAtProperties(css: string, names: ReadonlySet<string>): string {
  if (names.size === 0 || !/@property/i.test(css)) return css;
  let out = "";
  let index = 0;
  let isChanged = false;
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
    if (startsWithAtRule(prelude, "@property")) {
      const propName = trimOuterCommentsAndSpace(prelude.slice("@property".length));
      if (names.has(propName)) {
        isChanged = true;
        index = close + 1;
        continue;
      }
    }
    out += css.slice(index, close + 1);
    index = close + 1;
  }
  return isChanged ? out : css;
}
