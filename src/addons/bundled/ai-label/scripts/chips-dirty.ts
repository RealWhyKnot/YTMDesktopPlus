import type { AiSource } from "../rules";

export type DirtyTargets = {
  isFullDirty: boolean;
  isPlayerBarDirty: boolean;
  dirtyQueueItems: Set<Element>;
  dirtyRows: Set<Element>;
  dirtyCards: Set<Element>;
};

export const CHIP_CLASS = "ytmd-ai-chip";
const TOOLTIPS = {
  youtube: "Labeled as AI by YouTube Music",
  you: "Marked as AI by you",
  artist: "Another song by this artist is labeled as AI",
  community: "On a community AI artist list",
} as const satisfies Record<AiSource, string>;
const CONTAINER_OR_HEADER_SELECTOR =
  "ytmusic-browse-response, ytmusic-search-page, ytmusic-immersive-header-renderer, ytmusic-responsive-header-renderer, ytmusic-card-shelf-renderer";
const ROW_OR_CARD_SELECTOR = "ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer";
const HOST_SELECTOR = "div.title-column, span.substring-group, div.subtitle-container, div.strapline, .byline-wrapper, h1";
const HOST_OR_CHIP_SELECTOR = `${HOST_SELECTOR}, .${CHIP_CLASS}`;
const RELEVANT_DESCENDANT_SELECTOR = `${CONTAINER_OR_HEADER_SELECTOR}, ${ROW_OR_CARD_SELECTOR}, ${HOST_OR_CHIP_SELECTOR}`;
const IGNORED_ROW_UI_SELECTOR =
  "tp-yt-paper-ripple, yt-touch-feedback-shape, ytmusic-menu-renderer, ytmusic-like-button-renderer, ytmusic-play-button-renderer, ytmusic-item-thumbnail-overlay-renderer, ytmusic-thumbnail-renderer, tp-yt-paper-tooltip, yt-interaction, yt-icon, svg";
const IGNORED_TRANSIENT_NODE_SELECTOR =
  "ytmusic-continuation-item-renderer, tp-yt-paper-spinner, tp-yt-paper-spinner-lite, tp-yt-paper-tooltip, yt-interaction, tp-yt-paper-ripple";

function isElementNode(node: unknown): node is Element {
  return (
    node instanceof HTMLElement ||
    (typeof node === "object" && node !== null && "nodeType" in node && node.nodeType === 1 && "matches" in node && typeof node.matches === "function")
  );
}

function isChipNode(node: Node): boolean {
  return node instanceof HTMLElement && node.classList.contains(CHIP_CLASS);
}

export function isQuickHidden(element: Element): boolean {
  return element.hasAttribute("hidden") || (element instanceof HTMLElement && (Boolean(element.hidden) || element.style.display === "none"));
}

export function isElementHidden(element: Element, cache: WeakMap<Element, boolean>): boolean {
  const wasHidden = cache.get(element);
  if (wasHidden !== undefined) return wasHidden;
  if (isQuickHidden(element)) {
    cache.set(element, true);
    return true;
  }
  if (element.parentElement && isElementHidden(element.parentElement, cache)) {
    cache.set(element, true);
    return true;
  }
  const isHidden = typeof window.getComputedStyle === "function" && window.getComputedStyle(element).display === "none";
  cache.set(element, isHidden);
  return isHidden;
}

export function isVisible(element: Element, cache: WeakMap<Element, boolean>): boolean {
  return !isElementHidden(element, cache);
}

export function nextNonChipSibling(node: Node | null): ChildNode | null {
  let next = node?.nextSibling ?? null;
  while (next && isChipNode(next)) next = next.nextSibling;
  return next;
}

export function firstNonChipChild(parent: Element): ChildNode | null {
  let child = parent.firstChild;
  while (child && isChipNode(child)) child = child.nextSibling;
  return child;
}

export function findDirectChip(host: Element): HTMLElement | null {
  for (let child = host.firstElementChild; child !== null; child = child.nextElementSibling) {
    if (child instanceof HTMLElement && child.classList.contains(CHIP_CLASS)) return child;
  }
  return null;
}

export function findDirectChildById(host: Element, id: string): Element | null {
  for (let child = host.firstElementChild; child !== null; child = child.nextElementSibling) {
    if (child.id === id) return child;
  }
  return null;
}

export function hasMeasuredBox(element: Element): boolean {
  if (typeof element.getBoundingClientRect !== "function") return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0;
}

export function isViewHidden(): boolean {
  return document.hidden || Reflect.get(window, "__ytmdViewVisible") === false;
}

export function isPlayerOwnedChip(chip: Element): boolean {
  return chip.closest("ytmusic-player-bar, ytmusic-player-queue") !== null;
}

export function setChipContent(chip: HTMLElement, source: AiSource, videoId: string | null, aiKey: string | null) {
  if (chip.className !== CHIP_CLASS) chip.className = CHIP_CLASS;
  if (aiKey !== null) {
    if (chip.dataset.aiKey !== aiKey) chip.dataset.aiKey = aiKey;
  } else if (chip.dataset.aiKey !== undefined) {
    delete chip.dataset.aiKey;
  }
  if (videoId) {
    if (chip.dataset.videoId !== videoId) chip.dataset.videoId = videoId;
  } else if (chip.dataset.videoId !== undefined) {
    delete chip.dataset.videoId;
  }
  if (chip.dataset.source !== source) chip.dataset.source = source;
  const tooltip = TOOLTIPS[source];
  if (chip.title !== tooltip) chip.title = tooltip;
  if (chip.getAttribute("aria-label") !== tooltip) chip.setAttribute("aria-label", tooltip);
  if (chip.textContent !== "AI") chip.textContent = "AI";
}

export type PlannedPlacement = {
  host: Element;
  anchor: ChildNode | null;
  existing: HTMLElement | null;
  source: AiSource;
  videoId: string | null;
  aiKey: string | null;
};

export type RenderPlan = {
  visibilityCache: WeakMap<Element, boolean>;
  removals: Set<Element>;
  placements: PlannedPlacement[];
};

export function selectActiveHeader(headers: Element[], visibilityCache: WeakMap<Element, boolean>): Element | null {
  const visibleHeaders = headers.filter((header) => isVisible(header, visibilityCache));
  if (visibleHeaders.length === 0) return null;
  if (visibleHeaders.length === 1) return visibleHeaders[0] ?? null;
  const measured = visibleHeaders.filter(hasMeasuredBox);
  return measured[0] ?? visibleHeaders[0] ?? null;
}

export function queueClearChips(plan: RenderPlan, root: Element) {
  for (const chip of root.querySelectorAll(`.${CHIP_CLASS}`)) {
    if (!isPlayerOwnedChip(chip)) plan.removals.add(chip);
  }
}

export function applyPlan(plan: RenderPlan) {
  for (const chip of plan.removals) chip.remove();
  for (const item of plan.placements) {
    const chip = item.existing ?? document.createElement("span");
    setChipContent(chip, item.source, item.videoId, item.aiKey);
    if (!chip.isConnected) {
      const before = item.anchor?.parentNode === item.host ? item.anchor : null;
      item.host.insertBefore(chip, before);
    }
  }
}

function isIgnoredTransientNode(node: Node): boolean {
  if (!isElementNode(node)) return node.nodeType === 3 && (node.textContent ?? "").trim().length === 0;
  return node.matches(IGNORED_TRANSIENT_NODE_SELECTOR) && node.querySelector(RELEVANT_DESCENDANT_SELECTOR) === null;
}

function isIgnoredRowUiMutation(target: Element, record: MutationRecord): boolean {
  if (target.closest(IGNORED_ROW_UI_SELECTOR) === null) return false;
  for (const node of record.addedNodes) {
    if (isElementNode(node) && (node.matches(HOST_OR_CHIP_SELECTOR) || node.querySelector(HOST_OR_CHIP_SELECTOR) !== null)) return false;
  }
  for (const node of record.removedNodes) {
    if (isElementNode(node) && (node.matches(HOST_OR_CHIP_SELECTOR) || node.querySelector(HOST_OR_CHIP_SELECTOR) !== null)) return false;
  }
  return true;
}

export function isOnlyChipChildListMutation(record: MutationRecord): boolean {
  if (record.type !== "childList") return false;
  if (record.addedNodes.length === 0 && record.removedNodes.length === 0) return false;
  for (const node of record.addedNodes) {
    if (!isChipNode(node)) return false;
  }
  for (const node of record.removedNodes) {
    if (!isChipNode(node)) return false;
  }
  return true;
}

export function clearDirtyTargets(targets: DirtyTargets): void {
  targets.isFullDirty = false;
  targets.isPlayerBarDirty = false;
  targets.dirtyQueueItems.clear();
  targets.dirtyRows.clear();
  targets.dirtyCards.clear();
}

function classifyHiddenAttribute(targets: DirtyTargets, target: Element): boolean {
  if (target.matches(CONTAINER_OR_HEADER_SELECTOR)) {
    targets.isFullDirty = true;
    return true;
  }
  const row = target.closest("ytmusic-responsive-list-item-renderer");
  if (row) {
    if (target === row || target.matches(HOST_OR_CHIP_SELECTOR) || target.querySelector(HOST_OR_CHIP_SELECTOR) !== null) {
      targets.dirtyRows.add(row);
      return true;
    }
    return false;
  }
  const card = target.closest("ytmusic-two-row-item-renderer");
  if (card) {
    if (target === card || target.matches(HOST_OR_CHIP_SELECTOR) || target.querySelector(HOST_OR_CHIP_SELECTOR) !== null) {
      targets.dirtyCards.add(card);
      return true;
    }
    return false;
  }
  if (target.matches(RELEVANT_DESCENDANT_SELECTOR) || target.querySelector(RELEVANT_DESCENDANT_SELECTOR) !== null) {
    targets.isFullDirty = true;
    return true;
  }
  return false;
}

function classifyQueueChildList(targets: DirtyTargets, record: MutationRecord): boolean {
  let hasWork = false;
  let isScoped = record.addedNodes.length > 0 && record.removedNodes.length === 0;
  for (const node of record.addedNodes) {
    if (!isElementNode(node)) continue;
    if (node.matches("ytmusic-player-queue-item")) {
      targets.dirtyQueueItems.add(node);
      hasWork = true;
    } else {
      const nested = node.querySelectorAll("ytmusic-player-queue-item");
      if (nested.length > 0) {
        for (const item of nested) targets.dirtyQueueItems.add(item);
        hasWork = true;
      } else {
        isScoped = false;
      }
    }
  }
  if (!isScoped) {
    targets.isFullDirty = true;
    return true;
  }
  return hasWork;
}

function classifyBrowseChildList(targets: DirtyTargets, record: MutationRecord): boolean {
  let hasWork = false;
  let hasOnlyIgnoredRemovals = true;
  for (const node of record.removedNodes) {
    if (!isIgnoredTransientNode(node)) {
      hasOnlyIgnoredRemovals = false;
      break;
    }
  }
  let isOnlyItemAdditions = hasOnlyIgnoredRemovals && (record.addedNodes.length > 0 || record.removedNodes.length > 0);
  if (isOnlyItemAdditions) {
    for (const node of record.addedNodes) {
      if (!isElementNode(node)) {
        if (node.nodeType === 3 && (node.textContent ?? "").trim().length === 0) continue;
        isOnlyItemAdditions = false;
        break;
      }
      if (isIgnoredTransientNode(node)) continue;
      if (node.matches(CONTAINER_OR_HEADER_SELECTOR) || node.querySelector(CONTAINER_OR_HEADER_SELECTOR) !== null) {
        isOnlyItemAdditions = false;
        break;
      }
      if (node.matches("ytmusic-responsive-list-item-renderer")) {
        targets.dirtyRows.add(node);
        hasWork = true;
      } else if (node.matches("ytmusic-two-row-item-renderer")) {
        targets.dirtyCards.add(node);
        hasWork = true;
      } else {
        const nestedRows = node.querySelectorAll("ytmusic-responsive-list-item-renderer");
        const nestedCards = node.querySelectorAll("ytmusic-two-row-item-renderer");
        if (nestedRows.length === 0 && nestedCards.length === 0) {
          isOnlyItemAdditions = false;
          break;
        }
        for (const nestedRow of nestedRows) targets.dirtyRows.add(nestedRow);
        for (const nestedCard of nestedCards) targets.dirtyCards.add(nestedCard);
        hasWork = true;
      }
    }
  }
  if (!isOnlyItemAdditions) {
    targets.isFullDirty = true;
    return true;
  }
  return hasWork;
}

export function classifyChipMutations(targets: DirtyTargets, records: readonly MutationRecord[]): boolean {
  let hasWork = false;
  for (const record of records) {
    if (isOnlyChipChildListMutation(record)) continue;
    const target = isElementNode(record.target) ? record.target : null;
    if (!target) {
      targets.isFullDirty = true;
      return true;
    }

    if (record.type === "attributes") {
      if (record.attributeName === "hidden") {
        if (classifyHiddenAttribute(targets, target)) hasWork = true;
        if (targets.isFullDirty) return true;
        continue;
      }
      if (record.attributeName === "href") {
        const row = target.closest("ytmusic-responsive-list-item-renderer");
        if (row) {
          targets.dirtyRows.add(row);
          hasWork = true;
          continue;
        }
        const card = target.closest("ytmusic-two-row-item-renderer");
        if (card) {
          targets.dirtyCards.add(card);
          hasWork = true;
          continue;
        }
      }
      targets.isFullDirty = true;
      return true;
    }

    if (target.closest(".content-info-wrapper") !== null) {
      targets.isPlayerBarDirty = true;
      hasWork = true;
      continue;
    }
    const queueItem = target.closest("ytmusic-player-queue-item");
    if (queueItem) {
      targets.dirtyQueueItems.add(queueItem);
      hasWork = true;
      continue;
    }
    if (target.closest("ytmusic-player-queue") !== null) {
      if (classifyQueueChildList(targets, record)) hasWork = true;
      if (targets.isFullDirty) return true;
      continue;
    }

    const row = target.closest("ytmusic-responsive-list-item-renderer");
    if (row) {
      if (isIgnoredRowUiMutation(target, record)) continue;
      targets.dirtyRows.add(row);
      hasWork = true;
      continue;
    }
    const card = target.closest("ytmusic-two-row-item-renderer");
    if (card) {
      if (isIgnoredRowUiMutation(target, record)) continue;
      targets.dirtyCards.add(card);
      hasWork = true;
      continue;
    }

    if (classifyBrowseChildList(targets, record)) hasWork = true;
    if (targets.isFullDirty) return true;
  }
  return hasWork;
}
