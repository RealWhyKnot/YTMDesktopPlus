import type { StoreSchema } from "~shared/store/schema";

type SavedState = StoreSchema["state"];
type ResumePoint = Pick<SavedState, "lastUrl" | "lastVideoId" | "lastPlaylistId">;

export type ResumePointStore = {
  get(key: "state"): SavedState;
  set(key: "state", value: SavedState): void;
};

export function createResumePoint(store: ResumePointStore) {
  const { lastUrl, lastVideoId, lastPlaylistId } = store.get("state");
  const point: ResumePoint = { lastUrl, lastVideoId, lastPlaylistId };

  return {
    update(changes: Partial<ResumePoint>): void {
      Object.assign(point, changes);
    },
    save(): void {
      const current = store.get("state");
      if (current.lastUrl === point.lastUrl && current.lastVideoId === point.lastVideoId && current.lastPlaylistId === point.lastPlaylistId) return;
      store.set("state", { ...current, ...point });
    },
  };
}
