export const AI_LABELS = ["ai", "not-ai", "unknown"] as const;
export type AiLabel = (typeof AI_LABELS)[number];

export function isAiLabel(value: unknown): value is AiLabel {
  return typeof value === "string" && AI_LABELS.some((label) => label === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function at(value: unknown, ...keys: string[]): unknown {
  let current = value;
  for (const key of keys) current = isRecord(current) ? current[key] : undefined;
  return current;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function primaryInfo(response: unknown): Record<string, unknown> | null {
  for (const item of list(at(response, "contents", "twoColumnWatchNextResults", "results", "results", "contents"))) {
    const info = at(item, "videoPrimaryInfoRenderer");
    if (isRecord(info)) return info;
  }
  return null;
}

function isInfoBadge(badge: unknown): boolean {
  return at(badge, "metadataBadgeRenderer", "icon", "iconType") === "INFO";
}

function hasAiText(badge: unknown): boolean {
  const label = at(badge, "metadataBadgeRenderer", "label");
  const spoken = at(badge, "metadataBadgeRenderer", "accessibilityData", "label");
  return (typeof label === "string" && label.trim().toUpperCase() === "AI") || (typeof spoken === "string" && /^AI\b/i.test(spoken.trim()));
}

function hasHowThisWasMade(response: unknown): boolean {
  for (const panel of list(at(response, "engagementPanels"))) {
    const section = at(panel, "engagementPanelSectionListRenderer");
    if (at(section, "panelIdentifier") !== "engagement-panel-structured-description") continue;
    const items = list(at(section, "content", "structuredDescriptionContentRenderer", "items"));
    if (items.some((item) => isRecord(at(item, "howThisWasMadeSectionViewModel")))) return true;
  }
  return false;
}

export function parseAiLabel(response: unknown): AiLabel {
  const info = primaryInfo(response);
  if (!info || !isRecord(info.title) || (info.badges !== undefined && !Array.isArray(info.badges))) return "unknown";
  const infoBadges = list(info.badges).filter(isInfoBadge);
  if (infoBadges.length === 0) return "not-ai";
  if (infoBadges.some(hasAiText) || hasHowThisWasMade(response)) return "ai";
  return "unknown";
}
