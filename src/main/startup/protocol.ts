import { app } from "electron";
import log from "electron-log";
import path from "path";

import { isTestClient, isTestRun } from "../test-seams";

import { createDeepLinkRouter, findProtocolUrl } from "../deep-links";

import type { MainContext } from "../index";

export function ensureDefaultProtocolClient(): void {
  if (isTestClient() || app.isDefaultProtocolClient("ytmdplus")) return;
  if (process.defaultApp) {
    const entryPath = process.argv[1];
    if (entryPath !== undefined) {
      log.info("Application set as default protocol client for 'ytmdplus'");
      app.setAsDefaultProtocolClient("ytmdplus", process.execPath, [path.resolve(entryPath)]);
    }
    return;
  }
  log.info("Application set as default protocol client for 'ytmdplus'");
  app.setAsDefaultProtocolClient("ytmdplus", process.execPath);
}

export function initializeProtocol(context: MainContext, hasSingleInstanceLock = true): ReturnType<typeof createDeepLinkRouter> {
  if (!hasSingleInstanceLock) {
    app.exit(0);
  } else {
    app.on("second-instance", (_, commandLine) => {
      if (context.mainWindow) {
        context.mainWindow.show();
        if (context.mainWindow.isMinimized()) {
          context.mainWindow.restore();
        }
        context.mainWindow.focus();
      }

      deepLinks.handleProtocol(findProtocolUrl(commandLine));
    });
  }

  const deepLinks = createDeepLinkRouter({
    isYtmViewReady: () => context.ytmView !== null && context.memoryStore.get("ytmViewLoading") === false,
  });

  if (!isTestRun()) {
    const launchUrl = findProtocolUrl(process.argv);
    if (launchUrl) {
      log.info("Queuing protocol url from launch arguments", launchUrl);
      deepLinks.queueProtocolUrl(launchUrl);
    }
  }

  return deepLinks;
}
