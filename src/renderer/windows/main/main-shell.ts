import type { AppWindow } from "../../app-window";
import type { AddonTitlebarBadge } from "~shared/addons/sdk";
import type { MemoryStoreSchema } from "~shared/store/schema";
import { isRecord } from "~shared/unknown";
import { resolveIconPath } from "../../components/icon-paths";
import type { ThemeBridge } from "../theme-bridge";
import titlebarLogo from "~assets/icons/ytmd_white_48.png";
import loadingLogo from "~assets/icons/ytmd_320.png";

declare const window: AppWindow;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const THEME_STYLE_ID = "ytmd-theme";
const APP_TITLE = "YTMDesktop+";
const LOADER_PIECES = ["c-top-left", "c-top-right", "c-bottom-left", "c-bottom-right", "c-top-strip", "c-bottom-strip", "c-middle"] as const;
const LOADER_BAR_COUNT = 8;
const FADE_DURATION_MS = 250;
const EMPTY_BADGES: AddonTitlebarBadge[] = [];

function isThemeBridge(value: unknown): value is ThemeBridge {
  return isRecord(value) && typeof value.getCss === "function" && typeof value.onChanged === "function";
}

function applyThemeCss(css: string): void {
  let element = document.getElementById(THEME_STYLE_ID);
  if (element === null) {
    element = document.createElement("style");
    element.id = THEME_STYLE_ID;
    document.head.appendChild(element);
  }
  if (element.textContent !== css) element.textContent = css;
}

function createIconSvg(name: string, strokeWidth = 1.5): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("class", "titlebar-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", String(strokeWidth));
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  path.setAttribute("d", resolveIconPath(name));
  svg.appendChild(path);
  return svg;
}

function createIconButton(options: {
  className: string;
  tabIndex: number;
  label: string;
  icon: string;
  strokeWidth?: number;
  onClick: () => void;
}): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = options.className;
  button.tabIndex = options.tabIndex;
  button.setAttribute("aria-label", options.label);
  button.title = options.label;
  button.appendChild(createIconSvg(options.icon, options.strokeWidth));
  button.addEventListener("click", options.onClick);
  return button;
}

type LoadingOverlay = {
  root: HTMLDivElement;
  logo: HTMLImageElement;
  status: HTMLParagraphElement;
  timeout: HTMLParagraphElement;
  retry: HTMLButtonElement;
};

function createLoadingOverlay(onRetry: () => void): LoadingOverlay {
  const root = document.createElement("div");
  root.className = "ytmview-loading-container";

  const inner = document.createElement("div");
  inner.className = "ytmview-loading";

  const logo = document.createElement("img");
  logo.className = "logo";
  logo.src = loadingLogo;

  const loader = document.createElement("div");
  loader.className = "music-loader";
  for (let bar = 0; bar < LOADER_BAR_COUNT; bar++) {
    const line = document.createElement("div");
    line.className = "loader-line";
    for (const piece of LOADER_PIECES) {
      const part = document.createElement("div");
      part.className = `loader-piece ${piece}`;
      line.appendChild(part);
    }
    loader.appendChild(line);
  }

  const status = document.createElement("p");
  status.className = "ytmview-loading-status";

  const timeout = document.createElement("p");
  timeout.className = "ytmview-loading-timeout";
  timeout.hidden = true;
  timeout.textContent = "YouTube Music is taking longer than usual to load";

  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "ytmview-loading-retry";
  retry.hidden = true;
  retry.textContent = "Retry";
  retry.addEventListener("click", onRetry);

  inner.append(logo, loader, status, timeout, retry);
  root.appendChild(inner);
  return { root, logo, status, timeout, retry };
}

export function mountMainShell(root: HTMLElement): () => void {
  const bridge = window.ytmd;
  const theme: unknown = isRecord(bridge) ? bridge.theme : undefined;
  if (isThemeBridge(theme)) {
    try {
      applyThemeCss(theme.getCss().app);
      theme.onChanged((css) => applyThemeCss(css.app));
    } catch (error) {
      console.warn("Theme could not be applied", error);
    }
  }

  let isDisposed = false;
  let isWindowMaximized = false;
  let isWindowFullscreen = false;
  const wco = window.navigator.windowControlsOverlay;
  let isWcoVisible = wco.visible;
  let isYtmLoading = false;
  let isYtmLoadingError = false;
  let isYtmLoadTimedout = false;
  let loadingStatus = "";
  let isUnresponsive = false;
  let isUpdateDownloaded = false;
  let badges: AddonTitlebarBadge[] = EMPTY_BADGES;
  let overlay: LoadingOverlay | null = null;
  let fadeTimer: ReturnType<typeof setTimeout> | null = null;

  const focusZero = document.createElement("div");
  focusZero.tabIndex = 0;

  const focusEnd = document.createElement("div");
  focusEnd.tabIndex = 32767;

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";

  const left = document.createElement("div");
  left.className = "left";
  const titleContainer = document.createElement("div");
  titleContainer.className = "title";
  const titleIcon = document.createElement("img");
  titleIcon.className = "icon";
  titleIcon.src = titlebarLogo;
  const titleText = document.createElement("p");
  titleText.className = "title-text";
  titleText.textContent = APP_TITLE;
  titleContainer.append(titleIcon, titleText);
  left.appendChild(titleContainer);

  const right = document.createElement("div");
  right.className = "right";

  const updateButtons = document.createElement("div");
  updateButtons.className = "update-buttons";
  const updateButton = createIconButton({
    className: "app-button update-button",
    tabIndex: 1,
    label: "Update ready! Click to restart",
    icon: "upgrade",
    onClick: () => bridge.restartApplicationForUpdate(),
  });
  updateButton.hidden = true;
  updateButtons.appendChild(updateButton);

  const appButtons = document.createElement("div");
  appButtons.className = "app-buttons";
  const homeButton = createIconButton({
    className: "app-button",
    tabIndex: 2,
    label: "Home",
    icon: "home",
    onClick: () => bridge.ytmViewNavigateDefault(),
  });
  const settingsButton = createIconButton({
    className: "app-button",
    tabIndex: 3,
    label: "Settings",
    icon: "settings",
    onClick: () => bridge.openSettingsWindow(),
  });
  appButtons.append(homeButton, settingsButton);

  const windowActions = document.createElement("div");
  windowActions.className = "windows-action-buttons";
  const minimizeButton = createIconButton({
    className: "action-button window-minimize",
    tabIndex: 4,
    label: "Minimize",
    icon: "remove",
    strokeWidth: 1.2,
    onClick: () => bridge.minimizeWindow(),
  });
  const maximizeButton = createIconButton({
    className: "action-button window-maximize",
    tabIndex: 5,
    label: "Maximize",
    icon: "square",
    strokeWidth: 1.2,
    onClick: () => bridge.maximizeWindow(),
  });
  const restoreButton = createIconButton({
    className: "action-button window-restore",
    tabIndex: 6,
    label: "Restore",
    icon: "filter_none",
    strokeWidth: 1.2,
    onClick: () => bridge.restoreWindow(),
  });
  restoreButton.hidden = true;
  const closeButton = createIconButton({
    className: "action-button window-close",
    tabIndex: 7,
    label: "Close",
    icon: "close",
    strokeWidth: 1.2,
    onClick: () => bridge.closeWindow(),
  });
  windowActions.append(minimizeButton, maximizeButton, restoreButton, closeButton);

  right.append(updateButtons, appButtons, windowActions);
  titlebar.append(left, right);
  root.replaceChildren(focusZero, titlebar, focusEnd);

  const renderWindowChrome = () => {
    titlebar.hidden = isWindowFullscreen;
    windowActions.hidden = isWcoVisible;
    maximizeButton.hidden = isWindowMaximized;
    restoreButton.hidden = !isWindowMaximized;
  };

  const renderTitle = () => {
    titleText.textContent = isUnresponsive ? `${APP_TITLE} (Unresponsive)` : APP_TITLE;
  };

  const renderUpdateButton = () => {
    updateButton.hidden = !isUpdateDownloaded;
  };

  let renderedBadgeButtons: HTMLButtonElement[] = [];
  const renderBadges = () => {
    for (const oldButton of renderedBadgeButtons) oldButton.remove();
    renderedBadgeButtons = [];
    for (const badge of badges) {
      const tooltip = badge.tooltip?.trim();
      const text = badge.text?.trim();
      const label = tooltip !== undefined && tooltip !== "" ? tooltip : text !== undefined && text !== "" ? text : badge.addonId;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "app-button badge-button";
      button.dataset.active = String(Boolean(badge.active));
      button.tabIndex = 1;
      button.setAttribute("aria-label", label);
      button.title = label;
      button.appendChild(createIconSvg(badge.icon));
      if (badge.text) {
        const span = document.createElement("span");
        span.className = "badge-text";
        span.textContent = badge.text;
        button.appendChild(span);
      }
      button.addEventListener("click", () => bridge.addonBadgeClick?.(badge.addonId));
      appButtons.insertBefore(button, homeButton);
      renderedBadgeButtons.push(button);
    }
  };

  const removeOverlayNow = () => {
    if (fadeTimer !== null) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
    if (overlay === null) return;
    overlay.logo.removeAttribute("src");
    overlay.root.remove();
    overlay = null;
  };

  const renderLoading = () => {
    if (isYtmLoading) {
      if (fadeTimer !== null) {
        clearTimeout(fadeTimer);
        fadeTimer = null;
      }
      if (overlay === null) {
        overlay = createLoadingOverlay(() => bridge.ytmViewRecreate());
        root.insertBefore(overlay.root, focusEnd);
      }
      delete overlay.root.dataset.fading;
      overlay.status.textContent = loadingStatus;
      if (isYtmLoadingError) overlay.status.dataset.error = "true";
      else delete overlay.status.dataset.error;
      overlay.timeout.hidden = !isYtmLoadTimedout;
      overlay.retry.hidden = !isYtmLoadingError;
      return;
    }
    if (overlay !== null && fadeTimer === null) {
      overlay.root.dataset.fading = "true";
      fadeTimer = setTimeout(() => {
        fadeTimer = null;
        if (!isYtmLoading) removeOverlayNow();
      }, FADE_DURATION_MS);
    }
  };

  const applyMemoryState = (next: Partial<MemoryStoreSchema>, prev?: Partial<MemoryStoreSchema>) => {
    if (!prev || next.ytmViewUnresponsive !== prev.ytmViewUnresponsive) {
      isUnresponsive = next.ytmViewUnresponsive ?? false;
      renderTitle();
    }
    if (!prev || next.appUpdateDownloaded !== prev.appUpdateDownloaded) {
      isUpdateDownloaded = next.appUpdateDownloaded ?? false;
      renderUpdateButton();
    }
    if (!prev || next.addonTitlebarBadges !== prev.addonTitlebarBadges) {
      badges = next.addonTitlebarBadges ?? EMPTY_BADGES;
      renderBadges();
    }
    const hasLoadingChange =
      !prev ||
      next.ytmViewLoading !== prev.ytmViewLoading ||
      next.ytmViewLoadingError !== prev.ytmViewLoadingError ||
      next.ytmViewLoadTimedout !== prev.ytmViewLoadTimedout ||
      next.ytmViewLoadingStatus !== prev.ytmViewLoadingStatus;
    if (hasLoadingChange) {
      isYtmLoading = next.ytmViewLoading === true;
      isYtmLoadingError = next.ytmViewLoadingError === true;
      isYtmLoadTimedout = next.ytmViewLoadTimedout === true;
      loadingStatus = next.ytmViewLoadingStatus ?? "";
      renderLoading();
    }
  };

  const onWindowFocus = () => {
    if (document.activeElement !== focusZero) {
      focusZero.focus();
      focusZero.blur();
    }
  };
  const onFocusEnd = () => {
    bridge.switchFocus("ytm");
  };
  const onGeometryChange = (event: { visible: boolean }) => {
    isWcoVisible = event.visible;
    renderWindowChrome();
  };

  window.addEventListener("focus", onWindowFocus);
  focusEnd.addEventListener("focus", onFocusEnd);
  wco.addEventListener("geometrychange", onGeometryChange);

  const unsubscribeWindowEvents = bridge.handleWindowEvents((_event, state) => {
    isWindowMaximized = state.maximized;
    isWindowFullscreen = state.fullscreen;
    renderWindowChrome();
  });

  const unsubscribeMemory = bridge.memoryStore.onStateChanged((newState, oldState) => {
    if (isDisposed) return;
    applyMemoryState(newState, oldState);
  });

  renderWindowChrome();
  bridge.requestWindowState();

  void bridge.memoryStore
    .ready()
    .then((initialState) => {
      if (isDisposed) return;
      applyMemoryState(initialState);
    })
    .catch((error: unknown) => console.warn("Main window memory state could not be loaded", error));

  return () => {
    if (isDisposed) return;
    isDisposed = true;
    removeOverlayNow();
    window.removeEventListener("focus", onWindowFocus);
    focusEnd.removeEventListener("focus", onFocusEnd);
    wco.removeEventListener("geometrychange", onGeometryChange);
    unsubscribeWindowEvents?.();
    unsubscribeMemory();
    root.replaceChildren();
  };
}
