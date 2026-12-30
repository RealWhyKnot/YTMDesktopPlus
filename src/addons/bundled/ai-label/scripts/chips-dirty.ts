export type DirtyTargets = {
  isFullDirty: boolean;
  isPlayerBarDirty: boolean;
  dirtyQueueItems: Set<Element>;
  dirtyRows: Set<Element>;
  dirtyCards: Set<Element>;
};

const CHIP_CLASS = "ytmd-ai-chip";
const CONTAINER_OR_HEADER_SELECTOR =
  "ytmusic-browse-response, ytmusic-search-page, ytmusic-immersive-header-renderer, ytmusic-responsive-header-renderer, ytmusic-card-shelf-renderer";
const ROW_OR_CARD_SELECTOR = "ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer";
const HOST_SELECTOR = "div.title-column, span.substring-group, div.subtitle-container, div.strapline, .byline-wrapper, h1";
const HOST_OR_CHIP_SELECTOR = `${HOST_SELECTOR}, .${CHIP_CLASS}`;
const RELEVANT_DESCENDANT_SELECTOR = `${CONTAINER_OR_HEADER_SELECTOR}, ${ROW_OR_CARD_SELECTOR}, ${HOST_OR_CHIP_SELECTOR}`;

function isElementNode(node: unknown): node is Element {
  return (
    node instanceof HTMLElement ||
    (typeof node === "object" && node !== null && "nodeType" in node && node.nodeType === 1 && "matches" in node && typeof node.matches === "function")
  );
}

function isChipNode(node: Node): boolean {
  return node instanceof HTMLElement && node.classList.contains(CHIP_CLASS);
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
  let isOnlyItemAdditions = record.removedNodes.length === 0 && record.addedNodes.length > 0;
  if (isOnlyItemAdditions) {
    for (const node of record.addedNodes) {
      if (!isElementNode(node)) {
        if (node.nodeType === 3 && (node.textContent ?? "").trim().length === 0) continue;
        isOnlyItemAdditions = false;
        break;
      }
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

    if (classifyBrowseChildList(targets, record)) hasWork = true;
    if (targets.isFullDirty) return true;
  }
  return hasWork;
}
