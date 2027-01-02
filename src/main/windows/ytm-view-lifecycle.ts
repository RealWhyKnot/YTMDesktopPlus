import { WebContentsView, type BrowserWindow, type WebContents, type WebContentsViewConstructorOptions } from "electron";

const attachedViews = new WeakMap<BrowserWindow, Set<WebContentsView>>();
const owners = new WeakMap<WebContentsView, BrowserWindow>();
const parkedViews = new WeakSet<WebContentsView>();
const windowsAwaitingFocus = new WeakSet<BrowserWindow>();

function contentsOf(view: { webContents?: WebContents | null }): WebContents | null | undefined {
  return view.webContents;
}

function setOwner(view: WebContentsView, window: BrowserWindow | null): void {
  const contents = contentsOf(view);
  if (contents === undefined || contents === null || contents.isDestroyed()) return;
  const setOwnerWindow: unknown = Reflect.get(contents, "_setOwnerWindow");
  if (typeof setOwnerWindow !== "function") throw new TypeError("Web contents cannot be attached to a window");
  Reflect.apply(setOwnerWindow, contents, [window]);
}

export function createYtmContentsView(options: WebContentsViewConstructorOptions): WebContentsView {
  const view = new WebContentsView({ ...options, webPreferences: Object.assign({}, options.webPreferences, { type: "browserView" }) });
  view.webContents.once("destroyed", () => {
    owners.get(view)?.contentView.removeChildView(view);
  });
  return view;
}

export function installYtmViewLifecycle(window: BrowserWindow): void {
  const views = new Set<WebContentsView>();
  attachedViews.set(window, views);
  window.once("closed", () => {
    for (const view of views) contentsOf(view)?.close({ waitForBeforeUnload: true });
    for (const view of views) owners.delete(view);
  });
}

export function detachYtmView(window: BrowserWindow, view: WebContentsView): void {
  const views = attachedViews.get(window);
  if (!views?.has(view)) return;
  window.contentView.removeChildView(view);
  setOwner(view, null);
  owners.delete(view);
  views.delete(view);
  parkedViews.delete(view);
}

function focusAttachedView(window: BrowserWindow): void {
  for (const view of attachedViews.get(window) ?? []) {
    const contents = contentsOf(view);
    if (contents && !contents.isDestroyed() && !parkedViews.has(view)) contents.focus();
  }
}

export function setYtmViewParked(window: BrowserWindow, view: WebContentsView, isParked: boolean): void {
  const owner = owners.get(view);
  if (!attachedViews.has(window) || (owner && owner !== window)) return;
  const contents = contentsOf(view);
  if (!contents || contents.isDestroyed()) return;
  const wasParked = owner ? parkedViews.has(view) : !view.getVisible();
  if (wasParked === isParked) return;
  contents.send("ytmView:visibilityChanged", !isParked);
  if (!owner) return;
  if (isParked) {
    parkedViews.add(view);
    window.contentView.removeChildView(view);
    return;
  }
  parkedViews.delete(view);
  window.contentView.addChildView(view);
  if (window.isFocused()) {
    focusAttachedView(window);
    return;
  }
  if (windowsAwaitingFocus.has(window)) return;
  windowsAwaitingFocus.add(window);
  window.once("focus", () => {
    windowsAwaitingFocus.delete(window);
    focusAttachedView(window);
  });
}

export function destroyYtmView(view: WebContentsView): void {
  const contents = contentsOf(view);
  if (contents === undefined || contents === null || contents.isDestroyed()) return;
  const destroy: unknown = Reflect.get(contents, "destroy");
  if (typeof destroy !== "function") throw new TypeError("Web contents cannot be destroyed");
  Reflect.apply(destroy, contents, []);
}

export function attachYtmView(window: BrowserWindow, view: WebContentsView): void {
  const views = attachedViews.get(window);
  if (views === undefined) throw new Error("View lifecycle is not installed");
  if (views.has(view)) return;
  const owner = owners.get(view);
  if (owner !== undefined && owner !== window) detachYtmView(owner, view);
  window.contentView.addChildView(view);
  setOwner(view, window);
  owners.set(view, window);
  views.add(view);
}
