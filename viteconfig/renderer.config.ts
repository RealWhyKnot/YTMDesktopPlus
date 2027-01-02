import path from "node:path";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { gitInfo, sharedAlias } from "./lib.ts";

const { branch: gitBranch, commitHash: gitCommitHash } = gitInfo();

export default defineConfig({
  root: "src/renderer",
  build: {
    outDir: "../../.vite/renderer",
    rolldownOptions: {
      input: {
        main_window: "src/renderer/windows/main/index.html",
        settings_window: "src/renderer/windows/settings/index.html",
        authorize_companion_window: "src/renderer/windows/authorize-companion/index.html",
        room_window: "src/renderer/windows/room/index.html",
        media_host_window: "src/renderer/windows/media-host/index.html",
      },
      output: {
        charset: "ascii",
        codeSplitting: {
          groups: [
            {
              name: "vue",
              test: /[\\/]node_modules[\\/]vue[\\/]/,
            },
          ],
        },
      },
    },
  },
  plugins: [
    vue({
      features: {
        optionsAPI: false,
      },
    }),
  ],
  resolve: {
    alias: {
      ...sharedAlias,
      "~assets": path.resolve(import.meta.dirname, "../src/assets"),
    },
  },
  define: {
    YTMD_GIT_COMMIT_HASH: JSON.stringify(gitCommitHash),
    YTMD_GIT_BRANCH: JSON.stringify(gitBranch),
    IS_YTMD_LOCAL_BUILD: process.env.YTMD_LOCAL_BUILD === "1",
  },
});
