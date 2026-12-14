<script setup lang="ts">
import { computed, watchEffect } from "vue";

defineOptions({ name: "TitleBarIcon" });

const props = defineProps<{
  name: string;
  strokeWidth?: number;
}>();

const ICON_PATHS = new Map<string, string>([
  ["home", "M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z"],
  [
    "settings",
    "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  ],
  ["remove", "M5 12h14"],
  ["square", "M5.5 5.5h13v13h-13z"],
  ["filter_none", "M7.5 7.5h11v11h-11zM5.5 16.5v-11h11"],
  ["close", "M6 6l12 12M18 6 6 18"],
  ["upgrade", "M7 20h10M12 16V4m-4.5 4.5L12 4l4.5 4.5"],
  ["info", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-10v5m0-8h.01"],
  ["smartphone", "M7.5 3.5h9a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1.5-1.5zM12 17.5h.01"],
  ["headphones", "M4 14v-2a8 8 0 0 1 16 0v2m-16 0v4a2 2 0 0 0 2 2h1.5v-6H4zm16 0v4a2 2 0 0 1-2 2h-1.5v-6H20z"],
  ["graphic_eq", "M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4"],
]);

let isMaterialFontRequested = false;

function ensureMaterialSymbolsFont(): void {
  if (isMaterialFontRequested) return;
  isMaterialFontRequested = true;
  void import("material-symbols/outlined.css").catch((error: unknown) => console.warn("Could not load Material Symbols font", error));
}

const vectorPath = computed(() => ICON_PATHS.get(props.name));

watchEffect(() => {
  if (vectorPath.value === undefined) ensureMaterialSymbolsFont();
});
</script>

<template>
  <svg
    v-if="vectorPath !== undefined"
    class="titlebar-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth ?? 1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="vectorPath" />
  </svg>
  <span v-else class="material-symbols-outlined">{{ name }}</span>
</template>

<style scoped>
.titlebar-icon {
  width: 1em;
  height: 1em;
  display: block;
  flex-shrink: 0;
}
</style>
