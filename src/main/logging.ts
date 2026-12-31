import { app, webContents, type WebContents } from "electron";
import log from "electron-log";
import { isInitialDocumentBootstrapError, isSpamLogMessage, redactLogUrls } from "./log-filters";

const RENDERER_LEVEL = {
  debug: "debug",
  info: "info",
  warning: "warn",
  error: "error",
} as const;

const rendererLevels = new Map<string, log.LogLevel>(Object.entries(RENDERER_LEVEL));
type RendererConsoleDetails = { message: string; level: string; frame?: { url: string } };

let isLogOutputActive = false;
let isRendererSpyAttached = false;
let isHooksInstalled = false;
const spiedContents = new Set<WebContents>();

const onConsoleMessage = (details: RendererConsoleDetails) => {
  if (!isLogOutputActive) return;
  if (isInitialDocumentBootstrapError(details.message, details.frame?.url)) return;
  log.processMessage({
    data: [details.message],
    date: new Date(),
    level: rendererLevels.get(details.level) ?? "info",
    variables: { processType: "renderer" },
  });
};

function attachContentsSpy(contents: WebContents): void {
  if (spiedContents.has(contents)) return;
  if (typeof contents.isDestroyed === "function" && contents.isDestroyed()) return;
  spiedContents.add(contents);
  contents.on("console-message", onConsoleMessage);
  contents.once("destroyed", () => {
    spiedContents.delete(contents);
  });
}

function detachAllContentsSpies(): void {
  for (const contents of spiedContents) {
    if (typeof contents.isDestroyed !== "function" || !contents.isDestroyed()) {
      contents.removeListener("console-message", onConsoleMessage);
    }
  }
  spiedContents.clear();
}

const onWebContentsCreated = (_event: unknown, contents: WebContents) => {
  if (!isLogOutputActive) return;
  attachContentsSpy(contents);
};

function syncRendererSpy(isEnabled: boolean): void {
  if (isEnabled) {
    if (!isRendererSpyAttached) {
      app.on("web-contents-created", onWebContentsCreated);
      isRendererSpyAttached = true;
    }
    if (typeof webContents.getAllWebContents === "function") {
      for (const contents of webContents.getAllWebContents()) {
        attachContentsSpy(contents);
      }
    }
    if (typeof log.eventLogger.startLogging === "function") {
      log.eventLogger.startLogging();
    }
    return;
  }

  if (isRendererSpyAttached) {
    if (typeof app.removeListener === "function") {
      app.removeListener("web-contents-created", onWebContentsCreated);
    }
    isRendererSpyAttached = false;
  }
  detachAllContentsSpies();
  if (typeof log.eventLogger.stopLogging === "function") {
    log.eventLogger.stopLogging();
  }
}

export function setupLogging(isStartSilenced: boolean) {
  log.transports.file.sync = false;

  log.scope.labelPadding = false;
  log.transports.console.format = "[{processType}][{level}]{scope}{text}";
  log.transports.file.format = "[{y}-{m}-{d} {h}:{i}:{s}.{ms}][{processType}][{level}]{scope}{text}";
  log.eventLogger.format = "Electron event {eventSource}#{eventName} observed";

  if (!isHooksInstalled) {
    isHooksInstalled = true;
    log.hooks.push((message, transport) => {
      if (transport !== log.transports.file) {
        return message;
      }

      if (message.data[0] && isSpamLogMessage(message.data[0])) return false;

      message.data = message.data.map((data: unknown): unknown => {
        if (typeof data === "string") {
          return redactLogUrls(data);
        }
        return data;
      });

      return message;
    });
  }

  log.initialize({
    preload: false,
    spyRendererConsole: false,
  });

  setLogOutputEnabled(!isStartSilenced);
}

export function setLogOutputEnabled(isEnabled: boolean) {
  isLogOutputActive = isEnabled;
  log.transports.file.level = isEnabled ? "silly" : false;
  log.transports.console.level = isEnabled ? "silly" : false;
  syncRendererSpy(isEnabled);
}

export function switchLogFileToSync() {
  if (log.transports.file.level === false) return;
  Object.assign(log.transports.file.getFile(), { writeAsync: false });
}
