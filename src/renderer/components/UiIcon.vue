<script setup lang="ts">
import { computed, useAttrs } from "vue";

defineOptions({ name: "UiIcon" });

const props = defineProps<{
  name: string;
  strokeWidth?: number;
  title?: string;
}>();

const attrs = useAttrs();
const isAriaHidden = computed(() => (props.title || attrs["aria-label"] ? undefined : "true"));

const UI_ICON_PATHS = new Map<string, string>([
  [
    "settings_applications",
    "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 7v2M12 15v2M7 12h2M15 12h2",
  ],
  ["brush", "M18.5 3.5a2.12 2.12 0 0 1 3 3L12 16l-4 1 1-4zM6.5 17.5a2.5 2.5 0 0 0-2.5 2.5c0 .6-.4 1-1 1 2.2 0 4.5-.8 5.2-2.2a2 2 0 0 0-1.7-1.3z"],
  ["music_note", "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"],
  ["wifi_tethering", "M12 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm-4.2 3.2a6 6 0 1 1 8.4 0M5 19.5a10 10 0 1 1 14 0"],
  [
    "keyboard",
    "M3 6h18a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 21 18H3a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 3 6zm3 4h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10",
  ],
  [
    "palette",
    "M12 3a9 9 0 1 0 0 18h1.2a2.3 2.3 0 0 0 1.6-3.9 1.8 1.8 0 0 1 1.3-3.1H18a3 3 0 0 0 3-3A8 8 0 0 0 12 3zm-4.5 7h.01M10 7.5h.01M14 7.5h.01M16.5 10h.01",
  ],
  ["extension", "M10 4a2 2 0 1 1 4 0h4a1 1 0 0 1 1 1v4a2 2 0 1 1 0 4v4a1 1 0 0 1-1 1h-4a2 2 0 1 0-4 0H6a1 1 0 0 1-1-1v-4a2 2 0 1 0 0-4V5a1 1 0 0 1 1-1z"],
  ["extension_off", "M3 3l18 18M10 4a2 2 0 1 1 4 0h4a1 1 0 0 1 1 1v4a2 2 0 1 1 0 4v1M15 19H6a1 1 0 0 1-1-1v-4a2 2 0 1 0 0-4V8"],
  ["info", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-10v5m0-8h.01"],
  ["edit", "M4 20h4l11-11a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3"],
  ["autorenew", "M20 12a8 8 0 0 0-14.2-5M4 5v4h4M4 12a8 8 0 0 0 14.2 5M20 19v-4h-4"],
  ["refresh", "M20 12a8 8 0 1 1-2.3-5.6L20 8.5M20 4v4.5h-4.5"],
  ["delete", "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"],
  ["file_open", "M6 3h8l4 4v14H6zM14 3v4h4M12 12v6M9.5 14.5 12 12l2.5 2.5"],
  ["folder_open", "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H5l-2 9V7zm0 12 2-9h16l-2 9H3z"],
  ["open_in_new", "M14 4h6v6M10 14 20 4M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"],
  ["error", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-13v5m0 3.5h.01"],
  ["warning", "M12 4 2.8 19.5a1 1 0 0 0 .86 1.5h16.68a1 1 0 0 0 .86-1.5L12 4zm0 6v4.5m0 3h.01"],
  ["expand_less", "M6 15l6-6 6 6"],
  ["expand_more", "M6 9l6 6 6-6"],
  ["check", "M5 12.5 9.5 17 19 7.5"],
  ["content_copy", "M9 9h10v11H9zM5 15H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v1"],
  ["update", "M20 12a8 8 0 1 1-2.3-5.6L20 8.5M20 4v4.5h-4.5M12 8v4l2.5 1.5"],
  ["upgrade", "M7 20h10M12 16V4m-4.5 4.5L12 4l4.5 4.5"],
  ["progress_activity", "M12 3a9 9 0 1 1-9 9"],
  ["add", "M12 5v14M5 12h14"],
  ["archive", "M3 5h18v4H3zM5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"],
  ["visibility", "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  ["ios_share", "M12 15V4m-4 4 4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"],
  ["block", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8"],
  ["group_add", "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 8a5 5 0 0 1 10 0M18 8v6m-3-3h6"],
  ["podcasts", "M12 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm0 1.5v5.5M8.5 16a5 5 0 1 1 7 0M5.5 18.5a9 9 0 1 1 13 0"],
  ["link", "M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.5 1.5M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1.5-1.5"],
  ["headphones", "M4 14v-2a8 8 0 0 1 16 0v2m-16 0v4a2 2 0 0 0 2 2h1.5v-6H4zm16 0v4a2 2 0 0 1-2 2h-1.5v-6H20z"],
  ["skip_previous", "M6 6v12M18 6l-9 6 9 6z"],
  ["play_arrow", "M7 5l12 7-12 7z"],
  ["pause", "M7 5h3.5v14H7zm6.5 0H17v14h-3.5z"],
  ["skip_next", "M18 6v12M6 6l9 6-9 6z"],
  ["logout", "M9 20H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9"],
]);

const vectorPath = computed(() => UI_ICON_PATHS.get(props.name) ?? "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z");
</script>

<template>
  <svg
    class="ui-icon material-symbols-outlined"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth ?? 1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    :title="title"
    :aria-hidden="isAriaHidden"
  >
    <title v-if="title">{{ title }}</title>
    <path :d="vectorPath" />
  </svg>
</template>

<style scoped>
:where(.ui-icon) {
  font-size: calc(24rem / var(--font-size-reference));
}

.ui-icon {
  width: 1em;
  height: 1em;
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}
</style>
