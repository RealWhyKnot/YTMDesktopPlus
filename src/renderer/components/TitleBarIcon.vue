<script lang="ts">
import { resolveIconPath } from "./icon-paths";
</script>

<script setup lang="ts">
import { computed } from "vue";

defineOptions({ name: "TitleBarIcon" });

const props = defineProps<{
  name: string;
  strokeWidth?: number;
}>();

const vectorPath = computed(() => resolveIconPath(props.name));
</script>

<template>
  <svg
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
</template>

<style scoped>
.titlebar-icon {
  width: 1em;
  height: 1em;
  display: block;
  flex-shrink: 0;
}
</style>
