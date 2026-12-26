import type { PageThemeCss, ThemeActionResult, ThemeDescriptor, ThemeManifest, WindowThemeCss } from "./sdk";
import { isRecord } from "../unknown";
import { isSeason, isSeasonChoice } from "./seasons";
import { arrayOf, isBoolean, isNumber, isString, objectOf, optional, recordOf } from "../validation";

export const isThemeManifestData = objectOf<ThemeManifest>({
  id: isString,
  name: isString,
  version: isString,
  author: isString,
  description: isString,
  minAppVersion: optional(isString),
  homepage: optional(isString),
  apiVersion: optional(isNumber),
  styles: optional(arrayOf(isString)),
  appStyles: optional(arrayOf(isString)),
  ytmStyles: optional(arrayOf(isString)),
  titleBarOverlay: optional(objectOf({ color: isString, symbolColor: isString })),
  preview: optional(isString),
});

export const isThemeDescriptor = objectOf<ThemeDescriptor>({
  manifest: isThemeManifestData,
  origin: (value): value is ThemeDescriptor["origin"] => value === "bundled" || value === "user",
  active: isBoolean,
  state: (value): value is ThemeDescriptor["state"] => value === "ok" || value === "error" || value === "incompatible",
  error: optional(isString),
  warnings: arrayOf(isString),
  previewDataUrl: optional(isString),
  swatch: arrayOf(isString),
  previewTokens: optional(recordOf(isString)),
  watching: isBoolean,
  seasonal: optional(objectOf({ choice: isSeasonChoice, current: isSeason })),
});

export const isPageThemeCss = objectOf<PageThemeCss>({ ytm: isString, isVisible: isBoolean });
export const isWindowThemeCss = objectOf<WindowThemeCss>({ app: isString, addonWindow: isString });

export function isThemeActionResult(value: unknown): value is ThemeActionResult {
  return isRecord(value) && ((value.ok === true && optional(isString)(value.id)) || (value.ok === false && isString(value.reason)));
}
