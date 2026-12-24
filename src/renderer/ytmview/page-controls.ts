import pageControlsCss from "./page-controls.css?raw";
import hostControlsCss from "./page-controls.user.css?raw";
import { ipcRenderer } from "electron";
import { executePageScript } from "./execute-page-script";
import { followThemePlayhead, type ThemePlayheadHandle } from "./theme-playhead";
import { isSceneId, type BackgroundMode, type SceneId } from "~shared/themes/scenes/types";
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

export function createThemeStyleSheet(initialMode: BackgroundMode = "2d") {
  const css: unknown = ipcRenderer.sendSync("themes:getActiveCss");
  let playhead: { controller: AbortController; handle: ThemePlayheadHandle } | undefined;
  let isVisible = true;
  let mode = initialMode;
  let scene: SceneId | undefined;
  let activeCss = "";
  function apply(cssText: string, id: unknown) {
    activeCss = cssText;
    scene = isSceneId(id) ? id : undefined;
    applyThemeStyle(activeCss);
    if (scene || /--ytmd-light\s*:/.test(activeCss)) {
      if (playhead) {
        playhead.handle.updateThemeCss(activeCss, scene, mode);
        return;
      }
      const controller = new AbortController();
      playhead = { controller, handle: followThemePlayhead(controller.signal, activeCss, scene, mode) };
      playhead.handle.setVisible(isVisible);
    } else {
      playhead?.controller.abort();
      playhead = undefined;
    }
  }
  if (!isRecord(css) || typeof css.ytm !== "string") throw new TypeError("Invalid theme CSS");
  apply(css.ytm, css.scene);
  ipcRenderer.on("themes:changed", (_event, next: unknown) => {
    if (isRecord(next) && typeof next.ytm === "string") apply(next.ytm, next.scene);
  });
  ipcRenderer.on("ytmView:visibility", (_event, shown: unknown) => {
    if (typeof shown !== "boolean") return;
    isVisible = shown;
    playhead?.handle.setVisible(isVisible);
  });
  return (next: BackgroundMode = "2d") => {
    if (mode === next) return;
    mode = next;
    if (scene) playhead?.handle.updateThemeCss(activeCss, scene, mode);
  };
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
