import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { gitInfo, sharedAlias } from "./lib";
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

export default defineConfig({
  plugins: [stubXmlHttpRequest(), pageScripts()],
  resolve: {
    alias: {
      ...sharedAlias,
      "socket.io-client": path.resolve(__dirname, "../node_modules/socket.io-client/build/esm/index.js"),
      "engine.io-client": path.resolve(__dirname, "../node_modules/engine.io-client/build/esm/index.js"),
    },
  },
  build: {
    outDir: ".vite/main",
    rolldownOptions: {
      external: ["bufferutil", "utf-8-validate"],
    },
  },
  define: {
    isYtmdDisableUpdates: isDevBuild,

    isYtmdLocalBuild: process.env.YTMD_LOCAL_BUILD === "1",

    isYtmdDevTools: isDevBuild || process.env.YTMD_LOCAL_BUILD === "1",
  },
});
