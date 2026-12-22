import type { Rectangle } from "electron";
import { DEFAULT_TITLE_BAR_OVERLAY } from "./title-bar-overlay";

export type WindowBounds = Pick<Rectangle, "x" | "y" | "width" | "height">;

export type DisplayArea = Pick<Rectangle, "x" | "y" | "width" | "height">;

export type BoundsClampOptions = {
  minWidth?: number;
  minHeight?: number;
  titleBarHeight?: number;
};

export type ClampableWindow = {
  isDestroyed(): boolean;
  isMinimized(): boolean;
  isMaximized(): boolean;
  isFullScreen(): boolean;
  getBounds(): WindowBounds;
  setBounds(bounds: WindowBounds): void;
};

export type GuardedWindow = ClampableWindow & {
  isVisible(): boolean;
  on(event: "show" | "restore" | "unmaximize" | "focus", listener: () => void): unknown;
  once(event: "closed", listener: () => void): unknown;
};

export type ScreenBoundsSource = {
  getAllDisplays(): readonly { workArea: DisplayArea }[];
  getPrimaryDisplay(): { workArea: DisplayArea };
  on(event: "display-removed" | "display-metrics-changed", listener: () => void): unknown;
  removeListener(event: "display-removed" | "display-metrics-changed", listener: () => void): unknown;
};

export type WindowBoundsGuardOptions = BoundsClampOptions & {
  isDisabled?: () => boolean;
  onClamped?: (bounds: WindowBounds) => void;
};

const MIN_VISIBLE_TITLE_WIDTH_PX = 120;
const MIN_VISIBLE_TITLE_HEIGHT_PX = 24;
const TOP_EDGE_TOLERANCE_PX = 8;

function overlapLength(startA: number, sizeA: number, startB: number, sizeB: number): number {
  return Math.max(0, Math.min(startA + sizeA, startB + sizeB) - Math.max(startA, startB));
}

function squaredDistanceToRect(pointX: number, pointY: number, rect: DisplayArea): number {
  const clampedX = Math.min(rect.x + rect.width, Math.max(rect.x, pointX));
  const clampedY = Math.min(rect.y + rect.height, Math.max(rect.y, pointY));
  const deltaX = pointX - clampedX;
  const deltaY = pointY - clampedY;
  return deltaX * deltaX + deltaY * deltaY;
}

export function isValidBounds(rect: WindowBounds | null | undefined): rect is WindowBounds {
  if (rect === null || rect === undefined) return false;
  return Number.isFinite(rect.x) && Number.isFinite(rect.y) && Number.isFinite(rect.width) && Number.isFinite(rect.height) && rect.width > 0 && rect.height > 0;
}

export function isBoundsEqual(first: WindowBounds, second: WindowBounds): boolean {
  return first.x === second.x && first.y === second.y && first.width === second.width && first.height === second.height;
}

export function isBoundsUsableOnDisplays(bounds: WindowBounds, workAreas: readonly DisplayArea[], options: BoundsClampOptions = {}): boolean {
  if (!isValidBounds(bounds)) return false;
  const validAreas = workAreas.filter((area) => isValidBounds(area));
  if (validAreas.length === 0) return true;

  const titleBarHeight = Math.max(1, options.titleBarHeight ?? DEFAULT_TITLE_BAR_OVERLAY.height);
  const minVisibleWidth = Math.min(bounds.width, MIN_VISIBLE_TITLE_WIDTH_PX);
  const effectiveTitleHeight = Math.min(bounds.height, titleBarHeight);
  const minVisibleHeight = Math.min(effectiveTitleHeight, MIN_VISIBLE_TITLE_HEIGHT_PX);

  const hasReachableTitleBar = validAreas.some((area) => {
    const horizontalOverlap = overlapLength(bounds.x, bounds.width, area.x, area.width);
    const verticalTitleOverlap = overlapLength(bounds.y, effectiveTitleHeight, area.y, area.height);
    return horizontalOverlap >= minVisibleWidth && verticalTitleOverlap >= minVisibleHeight && bounds.y >= area.y - TOP_EDGE_TOLERANCE_PX;
  });
  if (!hasReachableTitleBar) return false;

  const intersectedAreas = validAreas.filter(
    (area) => overlapLength(bounds.x, bounds.width, area.x, area.width) > 0 && overlapLength(bounds.y, bounds.height, area.y, area.height) > 0
  );
  if (intersectedAreas.length === 0) return false;

  const minX = Math.min(...intersectedAreas.map((area) => area.x));
  const maxX = Math.max(...intersectedAreas.map((area) => area.x + area.width));
  const minY = Math.min(...intersectedAreas.map((area) => area.y));
  const maxY = Math.max(...intersectedAreas.map((area) => area.y + area.height));

  return bounds.width <= maxX - minX && bounds.height <= maxY - minY;
}

export function pickTargetWorkArea(bounds: WindowBounds, workAreas: readonly DisplayArea[], primaryWorkArea: DisplayArea): DisplayArea {
  const validAreas = workAreas.filter((area) => isValidBounds(area));
  if (validAreas.length === 0) return primaryWorkArea;

  let bestOverlapArea = 0;
  let bestOverlapDisplay: DisplayArea | null = null;
  for (const area of validAreas) {
    const overlapArea = overlapLength(bounds.x, bounds.width, area.x, area.width) * overlapLength(bounds.y, bounds.height, area.y, area.height);
    if (overlapArea > bestOverlapArea) {
      bestOverlapArea = overlapArea;
      bestOverlapDisplay = area;
    }
  }
  if (bestOverlapDisplay !== null) return bestOverlapDisplay;

  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  let closestDisplay = validAreas[0] ?? primaryWorkArea;
  let closestDistance = squaredDistanceToRect(centerX, centerY, closestDisplay);
  for (const area of validAreas.slice(1)) {
    const distance = squaredDistanceToRect(centerX, centerY, area);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestDisplay = area;
    }
  }
  return closestDisplay;
}

export function clampBoundsToWorkArea(bounds: WindowBounds, workArea: DisplayArea, options: BoundsClampOptions = {}): WindowBounds {
  const minWidth = Math.max(1, Math.round(options.minWidth ?? 1));
  const minHeight = Math.max(1, Math.round(options.minHeight ?? 1));
  const maxWidth = Math.max(1, Math.round(workArea.width));
  const maxHeight = Math.max(1, Math.round(workArea.height));
  const effectiveMinWidth = Math.min(minWidth, maxWidth);
  const effectiveMinHeight = Math.min(minHeight, maxHeight);

  const width = Math.round(Math.min(maxWidth, Math.max(effectiveMinWidth, bounds.width)));
  const height = Math.round(Math.min(maxHeight, Math.max(effectiveMinHeight, bounds.height)));
  const minX = Math.round(workArea.x);
  const minY = Math.round(workArea.y);
  const maxX = minX + maxWidth - width;
  const maxY = minY + maxHeight - height;
  const x = Math.round(Math.min(maxX, Math.max(minX, bounds.x)));
  const y = Math.round(Math.min(maxY, Math.max(minY, bounds.y)));

  return { x, y, width, height };
}

export function resolveInitialWindowBounds(
  savedBounds: WindowBounds | null | undefined,
  defaultSize: { width: number; height: number },
  displays: readonly DisplayArea[],
  primaryWorkArea: DisplayArea,
  options: BoundsClampOptions = {}
): WindowBounds {
  const validDisplays = displays.filter((area) => isValidBounds(area));
  const activeDisplays = validDisplays.length > 0 ? validDisplays : [primaryWorkArea];

  if (!isValidBounds(savedBounds)) {
    const fallbackWidth = Number.isFinite(defaultSize.width) && defaultSize.width > 0 ? defaultSize.width : primaryWorkArea.width;
    const fallbackHeight = Number.isFinite(defaultSize.height) && defaultSize.height > 0 ? defaultSize.height : primaryWorkArea.height;
    const centered: WindowBounds = {
      x: primaryWorkArea.x + (primaryWorkArea.width - fallbackWidth) / 2,
      y: primaryWorkArea.y + (primaryWorkArea.height - fallbackHeight) / 2,
      width: fallbackWidth,
      height: fallbackHeight,
    };
    return clampBoundsToWorkArea(centered, primaryWorkArea, options);
  }

  if (isBoundsUsableOnDisplays(savedBounds, activeDisplays, options)) {
    return {
      x: Math.round(savedBounds.x),
      y: Math.round(savedBounds.y),
      width: Math.round(savedBounds.width),
      height: Math.round(savedBounds.height),
    };
  }

  const targetWorkArea = pickTargetWorkArea(savedBounds, activeDisplays, primaryWorkArea);
  return clampBoundsToWorkArea(savedBounds, targetWorkArea, options);
}

export function centerBoundsOnAnchor(
  anchorBounds: WindowBounds,
  size: { width: number; height: number },
  displays: readonly DisplayArea[],
  primaryWorkArea: DisplayArea,
  options: BoundsClampOptions = {}
): WindowBounds {
  const validDisplays = displays.filter((area) => isValidBounds(area));
  const activeDisplays = validDisplays.length > 0 ? validDisplays : [primaryWorkArea];
  const targetWorkArea = isValidBounds(anchorBounds) ? pickTargetWorkArea(anchorBounds, activeDisplays, primaryWorkArea) : primaryWorkArea;
  const desiredBounds: WindowBounds = isValidBounds(anchorBounds)
    ? {
        x: anchorBounds.x + (anchorBounds.width - size.width) / 2,
        y: anchorBounds.y + (anchorBounds.height - size.height) / 2,
        width: size.width,
        height: size.height,
      }
    : {
        x: targetWorkArea.x + (targetWorkArea.width - size.width) / 2,
        y: targetWorkArea.y + (targetWorkArea.height - size.height) / 2,
        width: size.width,
        height: size.height,
      };
  return clampBoundsToWorkArea(desiredBounds, targetWorkArea, options);
}

export function ensureWindowOnScreen(
  window: ClampableWindow | null,
  displays: readonly DisplayArea[],
  primaryWorkArea: DisplayArea,
  options: BoundsClampOptions = {}
): boolean {
  if (window === null || window.isDestroyed() || window.isMinimized() || window.isMaximized() || window.isFullScreen()) {
    return false;
  }
  const validDisplays = displays.filter((area) => isValidBounds(area));
  const activeDisplays = validDisplays.length > 0 ? validDisplays : isValidBounds(primaryWorkArea) ? [primaryWorkArea] : [];
  if (activeDisplays.length === 0) return false;

  const currentBounds = window.getBounds();
  if (isBoundsUsableOnDisplays(currentBounds, activeDisplays, options)) {
    return false;
  }

  const targetWorkArea = isValidBounds(currentBounds) ? pickTargetWorkArea(currentBounds, activeDisplays, primaryWorkArea) : primaryWorkArea;
  const fallbackBounds: WindowBounds = isValidBounds(currentBounds)
    ? currentBounds
    : {
        x: targetWorkArea.x,
        y: targetWorkArea.y,
        width: options.minWidth ?? targetWorkArea.width,
        height: options.minHeight ?? targetWorkArea.height,
      };
  const nextBounds = clampBoundsToWorkArea(fallbackBounds, targetWorkArea, options);
  if (isValidBounds(currentBounds) && isBoundsEqual(currentBounds, nextBounds)) {
    return false;
  }
  window.setBounds(nextBounds);
  return true;
}

export function installWindowBoundsGuard(window: GuardedWindow, screenSource: ScreenBoundsSource, options: WindowBoundsGuardOptions = {}): void {
  const rescue = (shouldRequireVisible: boolean) => {
    if (options.isDisabled?.() === true) return;
    if (window.isDestroyed()) return;
    if (shouldRequireVisible && !window.isVisible()) return;

    const displays = screenSource.getAllDisplays().map((display) => display.workArea);
    const primaryWorkArea = screenSource.getPrimaryDisplay().workArea;
    if (ensureWindowOnScreen(window, displays, primaryWorkArea, options)) {
      options.onClamped?.(window.getBounds());
    }
  };

  const onDisplayChange = () => rescue(true);
  const onReveal = () => rescue(false);

  screenSource.on("display-removed", onDisplayChange);
  screenSource.on("display-metrics-changed", onDisplayChange);
  window.on("show", onReveal);
  window.on("restore", onReveal);
  window.on("unmaximize", onReveal);
  window.on("focus", onReveal);

  window.once("closed", () => {
    screenSource.removeListener("display-removed", onDisplayChange);
    screenSource.removeListener("display-metrics-changed", onDisplayChange);
  });
}
