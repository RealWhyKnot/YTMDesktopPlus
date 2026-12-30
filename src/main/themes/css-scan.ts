const PLAIN_TYPE_SELECTOR = /^([a-zA-Z][a-zA-Z0-9-]*)(?=$|[.#:[])/;

export function isCssSpace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";
}

export function trimCssSpace(input: string): string {
  let start = 0;
  while (start < input.length && isCssSpace(input[start])) start++;
  let end = input.length;
  while (end > start && isCssSpace(input[end - 1])) end--;
  return input.slice(start, end);
}

export function isNonPrintableCode(code: number): boolean {
  return code <= 0x08 || code === 0x0b || (code >= 0x0e && code <= 0x1f) || code === 0x7f;
}

function isIdentChar(ch: string | undefined): boolean {
  if (ch === undefined) return false;
  return /[a-zA-Z0-9_-]/.test(ch) || ch.charCodeAt(0) >= 0x80;
}

export function isFunctionPrefixBlocked(prev: string | undefined): boolean {
  return isIdentChar(prev) || prev === "#" || prev === "@";
}

export function isAtKeywordStart(css: string, index: number): boolean {
  if (css[index] !== "@") return false;
  const next = css[index + 1];
  if (next === undefined) return false;
  if (/[a-zA-Z_]/.test(next) || next.charCodeAt(0) >= 0x80) return true;
  if (next === "-") {
    const after = css[index + 2];
    return after !== undefined && (/[a-zA-Z_-]/.test(after) || after.charCodeAt(0) >= 0x80);
  }
  return false;
}

export function startsWithAtRule(prelude: string, name: string): boolean {
  if (!prelude.toLowerCase().startsWith(name)) return false;
  return !isIdentChar(prelude[name.length]);
}

export function scanString(css: string, start: number): { next: number; isClosed: boolean } {
  const quote = css[start];
  let index = start + 1;
  while (index < css.length) {
    const ch = css[index];
    if (ch === "\\") {
      const next = css[index + 1];
      if (next === undefined) return { next: css.length, isClosed: false };
      if (next === "\r" && css[index + 2] === "\n") {
        index += 3;
        continue;
      }
      if (/[0-9a-fA-F]/.test(next)) {
        let hexEnd = index + 1;
        while (hexEnd < css.length && hexEnd - (index + 1) < 6 && /[0-9a-fA-F]/.test(css[hexEnd] ?? "")) {
          hexEnd++;
        }
        if (css[hexEnd] === "\r" && css[hexEnd + 1] === "\n") {
          hexEnd += 2;
        } else if (isCssSpace(css[hexEnd])) {
          hexEnd += 1;
        }
        index = hexEnd;
        continue;
      }
      index += 2;
      continue;
    }
    if (ch === "\n" || ch === "\r" || ch === "\f") return { next: index, isClosed: false };
    if (ch === quote) return { next: index + 1, isClosed: true };
    index++;
  }
  return { next: css.length, isClosed: false };
}

export function skipString(css: string, start: number): number {
  return scanString(css, start).next;
}

export function skipComment(css: string, start: number): number {
  const end = css.indexOf("*/", start + 2);
  return end === -1 ? css.length : end + 2;
}

export function scanUnquotedUrl(css: string, start: number): { next: number; isValid: boolean } | null {
  if (start > 0 && isFunctionPrefixBlocked(css[start - 1])) return null;
  if (css.slice(start, start + 4).toLowerCase() !== "url(") return null;

  let index = start + 4;
  while (index < css.length && isCssSpace(css[index])) index++;
  const first = css[index];
  if (first === '"' || first === "'") return null;

  let isValid = true;
  let hasEndedContent = false;
  while (index < css.length) {
    const ch = css[index];
    if (ch === "\\") {
      isValid = false;
      index += css[index + 1] === "\r" && css[index + 2] === "\n" ? 3 : 2;
      continue;
    }
    if (ch === ")") return { next: index + 1, isValid };
    if (isCssSpace(ch)) {
      hasEndedContent = true;
    } else if (hasEndedContent || ch === '"' || ch === "'" || ch === "(" || (ch !== undefined && isNonPrintableCode(ch.charCodeAt(0)))) {
      isValid = false;
    }
    index++;
  }
  return { next: css.length, isValid: false };
}

export function stepBlockStack(stack: string[], ch: string | undefined): void {
  if (ch === "(") stack.push(")");
  else if (ch === "[") stack.push("]");
  else if (ch === "{") stack.push("}");
  else if (stack.length > 0 && ch === stack[stack.length - 1]) stack.pop();
}

export function hasUnsafeControlOrEscape(css: string): boolean {
  if (css.includes("\\") || css.includes("<!--") || css.includes("-->")) return true;
  for (let i = 0; i < css.length; i++) {
    if (isNonPrintableCode(css.charCodeAt(i))) return true;
  }
  let index = 0;
  while (index < css.length) {
    const ch = css[index];
    if (ch === '"' || ch === "'") {
      const scanned = scanString(css, index);
      if (!scanned.isClosed) return true;
      index = scanned.next;
      continue;
    }
    if (ch === "/" && css[index + 1] === "*") {
      const end = css.indexOf("*/", index + 2);
      if (end === -1) return true;
      index = end + 2;
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(css, index) : null;
    if (urlToken) {
      if (!urlToken.isValid) return true;
      index = urlToken.next;
      continue;
    }
    if (ch === "@" && isAtKeywordStart(css, index)) {
      const rest = css.slice(index, index + 12);
      if (
        startsWithAtRule(rest, "@import") ||
        startsWithAtRule(rest, "@namespace") ||
        startsWithAtRule(rest, "@charset") ||
        startsWithAtRule(rest, "@function")
      ) {
        return true;
      }
    }
    index++;
  }
  return false;
}

function findTrailingCommentStart(input: string, start: number, end: number): number {
  let index = start;
  let lastCommentStart = -1;
  let lastCommentEnd = -1;
  while (index < end) {
    const ch = input[index];
    if (ch === '"' || ch === "'") {
      index = skipString(input, index);
      continue;
    }
    if (ch === "/" && input[index + 1] === "*") {
      const next = skipComment(input, index);
      lastCommentStart = index;
      lastCommentEnd = next;
      index = next;
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(input, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    index++;
  }
  return lastCommentEnd === end ? lastCommentStart : -1;
}

export function trimOuterCommentsAndSpace(input: string): string {
  let start = 0;
  while (start < input.length) {
    const ch = input[start];
    if (isCssSpace(ch)) {
      start++;
      continue;
    }
    if (ch === "/" && input[start + 1] === "*") {
      start = skipComment(input, start);
      continue;
    }
    break;
  }

  let end = input.length;
  while (end > start) {
    const ch = input[end - 1];
    if (isCssSpace(ch)) {
      end--;
      continue;
    }
    if (end - 2 >= start && input[end - 2] === "*" && input[end - 1] === "/") {
      const open = findTrailingCommentStart(input, start, end);
      if (open !== -1) {
        end = open;
        continue;
      }
    }
    break;
  }
  return input.slice(start, end);
}

export function stripCommentsToSpace(css: string): string {
  let out = "";
  let index = 0;
  while (index < css.length) {
    const ch = css[index];
    if (ch === '"' || ch === "'") {
      const next = skipString(css, index);
      out += css.slice(index, next);
      index = next;
      continue;
    }
    if (ch === "/" && css[index + 1] === "*") {
      out += " ";
      index = skipComment(css, index);
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(css, index) : null;
    if (urlToken) {
      out += css.slice(index, urlToken.next);
      index = urlToken.next;
      continue;
    }
    out += ch ?? "";
    index++;
  }
  return out;
}

export function findNextRuleEnd(css: string, start: number, isAtRule: boolean): { index: number; char: "{" | ";" } | null {
  const stack: string[] = [];
  let index = start;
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
      index = urlToken.next;
      continue;
    }
    if (stack.length === 0 && (ch === "{" || (isAtRule && ch === ";"))) {
      return { index, char: ch };
    }
    stepBlockStack(stack, ch);
    index++;
  }
  return null;
}

export function findMatchingDelimiter(css: string, openIndex: number, closeChar: string): number {
  const stack: string[] = [closeChar];
  let index = openIndex + 1;
  while (index < css.length && stack.length > 0) {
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
      index = urlToken.next;
      continue;
    }
    stepBlockStack(stack, ch);
    if (stack.length === 0) return index;
    index++;
  }
  return -1;
}

export function findMatchingBrace(css: string, openIndex: number): number {
  return findMatchingDelimiter(css, openIndex, "}");
}

export function hasBraceToken(css: string): boolean {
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
      index = urlToken.next;
      continue;
    }
    if (ch === "{" || ch === "}") return true;
    index++;
  }
  return false;
}

export function hasSyntaxNoiseOrUnbalanced(raw: string): boolean {
  const stack: string[] = [];
  let index = 0;
  while (index < raw.length) {
    const ch = raw[index];
    if (ch === '"' || ch === "'") {
      const scanned = scanString(raw, index);
      if (!scanned.isClosed) return true;
      index = scanned.next;
      continue;
    }
    if (ch === "/" && raw[index + 1] === "*") return true;
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(raw, index) : null;
    if (urlToken) {
      if (!urlToken.isValid) return true;
      index = urlToken.next;
      continue;
    }
    if (ch === "\\" || ch === "!" || ch === "{" || ch === "}") return true;
    if (ch === "(") stack.push(")");
    else if (ch === "[") stack.push("]");
    else if (ch === ")" || ch === "]") {
      if (stack.pop() !== ch) return true;
    }
    index++;
  }
  return stack.length !== 0;
}

export function isTopLevelPosition(css: string, targetIndex: number): boolean {
  const stack: string[] = [];
  let index = 0;
  while (index < targetIndex) {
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
      index = urlToken.next;
      continue;
    }
    stepBlockStack(stack, ch);
    index++;
  }
  return index === targetIndex && stack.length === 0;
}

export function findTopLevelChar(input: string, target: string): number {
  const stack: string[] = [];
  let index = 0;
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
    if (stack.length === 0 && ch === target) return index;
    stepBlockStack(stack, ch);
    index++;
  }
  return -1;
}

function splitTopLevelSelectors(selectorList: string): string[] {
  const selectors: string[] = [];
  const stack: string[] = [];
  let start = 0;
  let index = 0;
  while (index < selectorList.length) {
    const ch = selectorList[index];
    if (ch === '"' || ch === "'") {
      index = skipString(selectorList, index);
      continue;
    }
    if (ch === "/" && selectorList[index + 1] === "*") {
      index = skipComment(selectorList, index);
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(selectorList, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    if (stack.length === 0 && ch === ",") {
      selectors.push(trimOuterCommentsAndSpace(selectorList.slice(start, index)));
      start = index + 1;
    } else {
      stepBlockStack(stack, ch);
    }
    index++;
  }
  selectors.push(trimOuterCommentsAndSpace(selectorList.slice(start)));
  return selectors;
}

function hasTopLevelCombinator(selector: string): boolean {
  const stack: string[] = [];
  let index = 0;
  while (index < selector.length) {
    const ch = selector[index];
    if (ch === '"' || ch === "'") {
      index = skipString(selector, index);
      continue;
    }
    if (ch === "/" && selector[index + 1] === "*") {
      index = skipComment(selector, index);
      continue;
    }
    const urlToken = ch === "u" || ch === "U" ? scanUnquotedUrl(selector, index) : null;
    if (urlToken) {
      index = urlToken.next;
      continue;
    }
    if (stack.length === 0 && (ch === ">" || ch === "+" || ch === "~" || isCssSpace(ch))) {
      return true;
    }
    stepBlockStack(stack, ch);
    index++;
  }
  return false;
}

export function selectorListMayMatchRoot(selectorList: string): boolean {
  if (selectorList.includes("\\") || selectorList.includes("<!--") || selectorList.includes("-->")) return true;
  for (const selector of splitTopLevelSelectors(selectorList)) {
    if (selector === "") return true;
    if (hasTopLevelCombinator(selector)) continue;
    const typeMatch = PLAIN_TYPE_SELECTOR.exec(selector);
    if (typeMatch?.[1] === undefined || typeMatch[1].toLowerCase() === "html") {
      return true;
    }
  }
  return false;
}
