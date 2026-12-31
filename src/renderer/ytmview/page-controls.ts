import pageControlsCss from "./page-controls.css?raw";
import hostControlsCss from "./page-controls.user.css?raw";
import { ipcRenderer, webFrame } from "electron";
import { executePageScript } from "./execute-page-script";
import { followThemePlayhead, type ThemePlayheadHandle } from "./theme-playhead";
import { isPageThemeCss } from "~shared/themes/validate-descriptor";
import { isRecord } from "~shared/unknown";
import playerBarControlsScript from "./scripts/playerbarcontrols.script?raw";
import hookPlayerApiEventsScript from "./scripts/hookplayerapievents.script?raw";

const THEME_STYLE_ID = "ytmd-theme";

export function applyThemeStyle(css: string) {
  let element = document.getElementById(THEME_STYLE_ID);
  if (element === null) {
    element = document.createElement("style");
    element.id = THEME_STYLE_ID;
    document.head.appendChild(element);
  }
  element.textContent = css;
}

export function createThemeStyleSheet() {
  const css: unknown = ipcRenderer.sendSync("themes:getActiveCss");
  if (!isPageThemeCss(css)) throw new TypeError("Invalid theme CSS");
  let playhead: { controller: AbortController; handle: ThemePlayheadHandle } | undefined;
  let cssText = css.ytm;
  let isVisible = css.isVisible;
  function syncMotion() {
    if (isVisible && /--ytmd-light\s*:/.test(cssText)) {
      if (playhead) {
        playhead.handle.updateThemeCss(cssText);
        return;
      }
      const controller = new AbortController();
      playhead = { controller, handle: followThemePlayhead(controller.signal, cssText) };
    } else {
      playhead?.controller.abort();
      playhead = undefined;
    }
  }
  function notifyMainWorldVisibility(isShown: boolean) {
    if (typeof webFrame.executeJavaScript !== "function") return;
    const literal = isShown ? "true" : "false";
    void webFrame
      .executeJavaScript(`window.__ytmdViewVisible=${literal};window.dispatchEvent(new CustomEvent("ytmd-visibility-change",{detail:${literal}}));`)
      .catch((error: unknown) => console.debug("page-controls: visibility dispatch skipped", error));
  }
  applyThemeStyle(cssText);
  notifyMainWorldVisibility(isVisible);
  syncMotion();
  ipcRenderer.on("ytmView:visibilityChanged", (_event, visible: unknown) => {
    if (typeof visible !== "boolean" || visible === isVisible) return;
    isVisible = visible;
    notifyMainWorldVisibility(isVisible);
    syncMotion();
  });
  ipcRenderer.on("themes:changed", (_event, next: unknown) => {
    if (!isPageThemeCss(next)) return;
    const hasVisibilityChanged = next.isVisible !== isVisible;
    const hasCssChanged = next.ytm !== cssText;
    if (!hasVisibilityChanged && !hasCssChanged) return;
    isVisible = next.isVisible;
    if (hasCssChanged) {
      cssText = next.ytm;
      applyThemeStyle(cssText);
    }
    if (hasVisibilityChanged) notifyMainWorldVisibility(isVisible);
    syncMotion();
  });
}

export function createStyleSheet() {
  const css = document.createElement("style");
  css.appendChild(document.createTextNode(`${pageControlsCss}\n${hostControlsCss}`));
  document.head.appendChild(css);
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function createArrowIcon(direction: "back" | "forward"): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "1em");
  svg.setAttribute("height", "1em");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  path.setAttribute("d", direction === "back" ? "M19 12H5m6 6-6-6 6-6" : "M5 12h14m-6-6 6 6-6 6");
  svg.appendChild(path);
  return svg;
}

export function createNavigationMenuArrows() {
  const historyBackElement = document.createElement("span");
  historyBackElement.classList.add("ytmd-history-back");
  historyBackElement.setAttribute("aria-disabled", "true");
  historyBackElement.setAttribute("aria-label", "Back");
  historyBackElement.appendChild(createArrowIcon("back"));

  historyBackElement.addEventListener("click", function () {
    if (!historyBackElement.hasAttribute("aria-disabled")) {
      history.back();
    }
  });

  const historyForwardElement = document.createElement("span");
  historyForwardElement.classList.add("ytmd-history-forward");
  historyForwardElement.setAttribute("aria-disabled", "true");
  historyForwardElement.setAttribute("aria-label", "Forward");
  historyForwardElement.appendChild(createArrowIcon("forward"));

  historyForwardElement.addEventListener("click", function () {
    if (!historyForwardElement.hasAttribute("aria-disabled")) {
      history.forward();
    }
  });

  ipcRenderer.on("ytmView:navigationStateChanged", (_event, state: unknown) => {
    if (!isRecord(state)) return;
    if (state.canGoBack) {
      historyBackElement.removeAttribute("aria-disabled");
    } else {
      historyBackElement.setAttribute("aria-disabled", "true");
    }

    if (state.canGoForward) {
      historyForwardElement.removeAttribute("aria-disabled");
    } else {
      historyForwardElement.setAttribute("aria-disabled", "true");
    }
  });

  const pivotBar = document.querySelector("ytmusic-pivot-bar-renderer");
  if (!pivotBar) {
    const searchBar = document.querySelector("ytmusic-search-box");
    const navBar = searchBar?.parentNode;
    if (!searchBar || !navBar) throw new Error("YouTube Music search navigation is unavailable");
    navBar.insertBefore(historyForwardElement, searchBar);
    navBar.insertBefore(historyBackElement, historyForwardElement);
  } else {
    historyForwardElement.classList.add("pivotbar");
    historyBackElement.classList.add("pivotbar");
    pivotBar.prepend(historyForwardElement);
    pivotBar.prepend(historyBackElement);
  }
}

export function createKeyboardNavigation() {
  const keyboardNavigation = document.createElement("div");
  keyboardNavigation.tabIndex = 32767;
  keyboardNavigation.onfocus = () => {
    keyboardNavigation.blur();
    ipcRenderer.send("ytmView:switchFocus", "main");
  };
  document.body.appendChild(keyboardNavigation);
}

export async function createAdditionalPlayerBarControls() {
  (await executePageScript(playerBarControlsScript))();
}

export async function hideChromecastButton() {
  (
    await executePageScript(`
      (function() {
        window.__YTMD_HOOK__.ytmStore.dispatch({ type: 'SET_CAST_AVAILABLE', payload: false });
      })
    `)
  )();
}

export async function hookPlayerApiEvents() {
  (await executePageScript(hookPlayerApiEventsScript))();
}

export function overrideHistoryButtonDisplay() {
  const historyButton = document.querySelector<HTMLElement>("#history-link .history-button");
  if (historyButton === null) throw new Error("YouTube Music history button is unavailable");
  historyButton.removeAttribute("style");
  historyButton.classList.add("ytmd-history-button");
}

export function getYTMTextRun(runs: { text: string }[]) {
  let final = "";
  for (const run of runs) {
    final += run.text;
  }
  return final;
}
