import { existsSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import type { LabelCache } from "./cache";

export const SAVE_DELAY_MS = 5000;

type StoreLog = { warn(...details: unknown[]): void };

export type LabelStore = ReturnType<typeof createLabelStore>;

export function createLabelStore(file: string | null, cache: LabelCache, log: StoreLog) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let savedVersion = 0;
  let writing: Promise<void> = Promise.resolve();

  const write = async () => {
    if (!file || cache.version === savedVersion) return;
    const version = cache.version;
    const staging = `${file}.tmp`;
    await writeFile(staging, JSON.stringify(cache.toJSON()), "utf8");
    await rename(staging, file);
    savedVersion = version;
  };

  const save = () => {
    writing = writing.then(write).catch((error: unknown) => log.warn("Saving AI labels failed", error));
    return writing;
  };

  return {
    load() {
      if (!file || !existsSync(file)) return Promise.resolve();
      let text: string;
      try {
        text = readFileSync(file, "utf8");
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) log.warn("Reading saved AI labels failed", error);
        return Promise.resolve();
      }
      try {
        const data: unknown = JSON.parse(text);
        const isEmpty = cache.size === 0;
        cache.load(data);
        if (isEmpty) savedVersion = cache.version;
      } catch (error) {
        log.warn("Saved AI labels are unreadable; starting fresh", error);
      }
      return Promise.resolve();
    },
    schedule() {
      if (!file || timer) return;
      timer = setTimeout(() => {
        timer = null;
        void save().catch((error: unknown) => log.warn("Saving AI labels failed", error));
      }, SAVE_DELAY_MS);
    },
    async flush() {
      if (timer) clearTimeout(timer);
      timer = null;
      await save();
    },
  };
}
