import { ipcRenderer } from "electron";
import type { WindowThemeCss } from "~shared/themes/sdk";
import { isWindowThemeCss } from "~shared/themes/validate-descriptor";

export type ThemeBridge = {
  getCss(): WindowThemeCss;
  onChanged(callback: (css: WindowThemeCss) => void): void;
};

export function createThemeBridge(): ThemeBridge {
  return {
    getCss: () => {
      const css: unknown = ipcRenderer.sendSync("themes:getActiveCss");
      if (!isWindowThemeCss(css)) throw new TypeError("Invalid theme CSS");
      return css;
    },
    onChanged: (callback: (css: WindowThemeCss) => void) => {
      ipcRenderer.on("themes:changed", (_event, css: unknown) => {
        if (!isWindowThemeCss(css)) throw new TypeError("Invalid theme CSS");
        callback(css);
      });
    },
  };
}
