import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { gitInfo, sharedAlias } from "./lib.ts";
import { pageScripts } from "./page-scripts.mts";

const { branch: gitBranch } = gitInfo();

const isDevBuild = gitBranch !== "HEAD" && process.env.NODE_ENV === "development";

function stubXmlHttpRequest(): Plugin {
  const virtualId = "\0ytmd-disabled-xhr";
  return {
    name: "stub-xmlhttprequest-ssl",
    enforce: "pre",
    resolveId(id) {
      return id === "xmlhttprequest-ssl" ? virtualId : null;
    },
    load(id) {
      return id === virtualId
        ? `export default class DisabledXmlHttpRequest { constructor() { throw new Error("HTTP polling transport is disabled"); } }`
        : null;
    },
  };
}

function lazyElectronLogBuiltins(): Plugin {
  return {
    name: "lazy-electron-log-builtins",
    transform(code, id) {
      const normalized = id.replace(/\\/g, "/");
      if (normalized.endsWith("/electron-log/src/node/transports/remote.js")) {
        return code
          .replace("const http = require('http');\n", "")
          .replace("const https = require('https');\n", "")
          .replace(
            "const httpTransport = serverUrl.startsWith('https:') ? https : http;",
            "const httpTransport = process.getBuiltinModule(serverUrl.startsWith('https:') ? 'node:https' : 'node:http');"
          );
      }
      if (normalized.endsWith("/electron-log/src/node/NodeExternalApi.js")) {
        return code
          .replace("const childProcess = require('child_process');\n", "")
          .replace("childProcess.exec(", "process.getBuiltinModule('node:child_process').exec(");
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [stubXmlHttpRequest(), lazyElectronLogBuiltins(), pageScripts()],
  resolve: {
    alias: {
      ...sharedAlias,
      "socket.io-client": path.resolve(import.meta.dirname, "../node_modules/socket.io-client/build/esm/index.js"),
      "engine.io-client": path.resolve(import.meta.dirname, "../node_modules/engine.io-client/build/esm/index.js"),
    },
  },
  build: {
    outDir: ".vite/main",
    rolldownOptions: {
      external: ["bufferutil", "utf-8-validate"],
      output: {
        charset: "ascii",
      },
    },
  },
  define: {
    isYtmdDisableUpdates: isDevBuild,

    isYtmdLocalBuild: process.env.YTMD_LOCAL_BUILD === "1",

    isYtmdDevTools: isDevBuild || process.env.YTMD_LOCAL_BUILD === "1",
  },
});
