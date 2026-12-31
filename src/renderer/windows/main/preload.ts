import { memoryGuards } from "~shared/store/validate-memory";
import { contextBridge, ipcRenderer, webFrame } from "electron";
import { createThemeBridge } from "../theme-bridge";
import { type WindowsEventArguments } from "~shared/types";
import { type MemoryStoreSchema } from "~shared/store/schema";
import { MemoryStore } from "../../store-ipc/memory-store";

const memoryStore = new MemoryStore<MemoryStoreSchema>(memoryGuards);

ipcRenderer.on("app:trimMemory", () => {
  webFrame.clearCache();
});

contextBridge.exposeInMainWorld("ytmd", {
  theme: createThemeBridge(),
  minimizeWindow: () => ipcRenderer.send("mainWindow:minimize"),
  maximizeWindow: () => ipcRenderer.send("mainWindow:maximize"),
  restoreWindow: () => ipcRenderer.send("mainWindow:restore"),
  closeWindow: () => ipcRenderer.send("mainWindow:close"),
  handleWindowEvents: (callback: (event: Electron.IpcRendererEvent, args: WindowsEventArguments) => void) => {
    ipcRenderer.on("mainWindow:stateChanged", callback);
    return () => ipcRenderer.removeListener("mainWindow:stateChanged", callback);
  },
  requestWindowState: () => ipcRenderer.send("mainWindow:requestWindowState"),
  openSettingsWindow: () => ipcRenderer.send("settingsWindow:open"),
  openRoomWindow: () => ipcRenderer.send("addon:rooms:openWindow"),
  addonBadgeClick: (addonId: string) => ipcRenderer.send("addons:badgeClick", addonId),
  switchFocus: (context: string) => ipcRenderer.send("ytmView:switchFocus", context),
  ytmViewNavigateDefault: () => ipcRenderer.send("ytmView:navigateDefault"),
  ytmViewRecreate: () => ipcRenderer.send("ytmView:recreate"),
  memoryStore: {
    set: (key: string, value: unknown) => memoryStore.set(key, value),
    get: async (key: keyof MemoryStoreSchema) => await memoryStore.get(key),
    ready: async () => await memoryStore.ready(),
    onStateChanged: (callback: (newState: Partial<MemoryStoreSchema>, oldState: Partial<MemoryStoreSchema>) => void) => memoryStore.onStateChanged(callback),
  },
  restartApplicationForUpdate: () => ipcRenderer.send("app:restartApplicationForUpdate"),
});
