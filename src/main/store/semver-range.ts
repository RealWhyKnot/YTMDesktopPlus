export type ParsedSemver = {
  major: number;
  minor: number;
  patch: number;
  prerelease: (number | string)[];
};

export function parseSemver(raw: string): ParsedSemver | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim());
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const pre = match[4] ? match[4].split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part)) : [];
  return { major, minor, patch, prerelease: pre };
}

export function compareSemver(left: ParsedSemver, right: ParsedSemver): number {
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  if (left.patch !== right.patch) return left.patch - right.patch;
  const lPre = left.prerelease;
  const rPre = right.prerelease;
  if (lPre.length === 0 && rPre.length === 0) return 0;
  if (lPre.length === 0) return 1;
  if (rPre.length === 0) return -1;
  const len = Math.max(lPre.length, rPre.length);
  for (let i = 0; i < len; i++) {
    const l = lPre[i];
    const r = rPre[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    if (typeof l === "number" && typeof r === "number") return l - r;
    if (typeof l === "number") return -1;
    if (typeof r === "number") return 1;
    return l < r ? -1 : 1;
  }
  return 0;
}

function satisfiesComparator(version: ParsedSemver, comparator: string): boolean {
  const token = comparator.trim();
  if (token === "" || token === "*" || token === "x" || token === "X") return true;
  const opMatch = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(token);
  if (!opMatch) return false;
  const op = opMatch[1] ?? "=";
  const targetRaw = opMatch[2]?.trim() ?? "";
  const target = parseSemver(targetRaw);
  if (!target) return false;
  const cmp = compareSemver(version, target);
  switch (op) {
    case ">=":
      return cmp >= 0;
    case "<=":
      return cmp <= 0;
    case ">":
      return cmp > 0;
    case "<":
      return cmp < 0;
    case "=":
      return cmp === 0;
    case "^": {
      if (cmp < 0) return false;
      if (target.major > 0) return version.major === target.major;
      if (target.minor > 0) return version.major === 0 && version.minor === target.minor;
      return version.major === 0 && version.minor === 0 && version.patch === target.patch;
    }
    case "~":
      return cmp >= 0 && version.major === target.major && version.minor === target.minor;
    default:
      return false;
  }
}

function matchesBranch(version: ParsedSemver, branch: string): boolean {
  const parts = branch.trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 && parts.every((part) => satisfiesComparator(version, part));
}

export function satisfiesRange(versionStr: string, range: string): boolean {
  const version = parseSemver(versionStr);
  if (!version) return false;
  return range.split("||").some((branch) => matchesBranch(version, branch));
}

export function completedRangeFor(range: string, versionStr: string): string {
  const branches = range.split("||");
  if (branches.length <= 1) return range;
  const version = parseSemver(versionStr);
  const matched = version ? branches.find((branch) => matchesBranch(version, branch)) : undefined;
  if (matched === undefined) return range;
  const trimmed = matched.trim();
  return trimmed === range ? range : JSON.stringify([range, trimmed]);
}
