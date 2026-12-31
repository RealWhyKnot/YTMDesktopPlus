<script lang="ts">
import { resolveIconPath } from "./icon-paths";
</script>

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
const vectorPath = computed(() => resolveIconPath(props.name));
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
