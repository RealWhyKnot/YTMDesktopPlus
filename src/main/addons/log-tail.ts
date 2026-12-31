const DEFAULT_LOG_TAIL_LIMIT = 200;

export function filterLogTailForAddon(logText: string, id: string, limit = DEFAULT_LOG_TAIL_LIMIT): string[] {
  if (limit <= 0 || logText.length === 0) return [];
  const marker = `(addon:${id})`;
  const matches: string[] = [];
  let searchEnd = logText.length;
  while (matches.length < limit) {
    const hit = logText.lastIndexOf(marker, searchEnd);
    if (hit < 0) break;
    const start = logText.lastIndexOf("\n", hit) + 1;
    let end = logText.indexOf("\n", hit);
    if (end < 0) end = logText.length;
    if (end > start && logText.charCodeAt(end - 1) === 13) end--;
    matches.push(logText.slice(start, end));
    if (start === 0) break;
    searchEnd = start - 1;
  }
  matches.reverse();
  return matches;
}
