import { defineConfig } from "vite";
import { preloadConfig } from "../lib.ts";

export default defineConfig(preloadConfig("authorize-companion"));
