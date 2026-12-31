<script lang="ts">
import type { AddonSettingsField } from "~shared/addons/sdk";
import type { AppWindow } from "../../app-window";
declare const window: AppWindow;

const optionsMapCache = new WeakMap<AddonSettingsField, Record<string, string>>();
</script>

<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import ToggleSwitch from "../../components/ToggleSwitch.vue";
import YTMDSetting from "../../components/YTMDSetting.vue";
import UiIcon from "../../components/UiIcon.vue";
import type { AddonDescriptor } from "~shared/addons/sdk";
import { useStagedSettings } from "./use-staged-settings";

const props = defineProps<{
  addon: AddonDescriptor;
}>();
const emit = defineEmits<{
  toggle: [enabled: boolean];
}>();

const staged = useStagedSettings();
const expanded = ref(false);

const statusText = computed(() => {
  switch (props.addon.state) {
    case "error":
      return props.addon.error ?? "Failed to load";
    case "incompatible":
      return props.addon.error ?? "Not compatible with this app version";
    case "active":
    case "disabled":
    default:
      return null;
  }
});

const hasSettings = computed(
  () => props.addon.state === "active" && props.addon.enabled && props.addon.settingsSections.some((section) => section.fields.length > 0)
);

function fieldPath(key: string) {
  return `addons.settings.${props.addon.manifest.id}.${key}`;
}

function numberChanged(field: AddonSettingsField & { type: "number" }) {
  const path = fieldPath(field.key);
  const fieldRef = staged.getRef(path);
  const raw = fieldRef.value;
  const parsed = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;
  if (!Number.isFinite(parsed)) {
    fieldRef.value = staged.savedValue(path);
    return;
  }
  let clamped = parsed;
  if (typeof field.min === "number") clamped = Math.max(field.min, clamped);
  if (typeof field.max === "number") clamped = Math.min(field.max, clamped);
  fieldRef.value = clamped;
}

function optionsMapOf(field: AddonSettingsField & { type: "select" }) {
  const cached = optionsMapCache.get(field);
  if (cached !== undefined) return cached;
  const map = new Map<string, string>();
  for (const option of field.options) {
    map.set(String(option.value), option.label);
  }
  const record = Object.fromEntries(map);
  optionsMapCache.set(field, record);
  return record;
}

function selectValueType(field: AddonSettingsField & { type: "select" }) {
  return typeof field.options[0]?.value === "string" ? "string" : "number";
}

function invokeAction(key: string) {
  window.ytmd.addons?.invokeAction(props.addon.manifest.id, key);
}

const hasHomepage = computed(() => /^https?:\/\//.test(props.addon.manifest.homepage ?? ""));

function openHomepage() {
  window.ytmd.addons?.openHomepage(props.addon.manifest.id);
}

const logCopied = ref(false);
let logCopiedTimer: ReturnType<typeof setTimeout> | null = null;
let isUnmounted = false;

onUnmounted(() => {
  isUnmounted = true;
  if (logCopiedTimer !== null) {
    clearTimeout(logCopiedTimer);
    logCopiedTimer = null;
  }
});

async function copyRecentLog() {
  const lines = (await window.ytmd.addons?.getRecentLog(props.addon.manifest.id)) ?? [];
  await navigator.clipboard.writeText(lines.length > 0 ? lines.join("\n") : "No log lines from this addon yet.");
  if (isUnmounted) return;
  logCopied.value = true;
  if (logCopiedTimer !== null) clearTimeout(logCopiedTimer);
  logCopiedTimer = setTimeout(() => {
    logCopied.value = false;
    logCopiedTimer = null;
  }, 2000);
}
</script>

<template>
  <div class="addon-card">
    <div class="header">
      <span class="name">{{ addon.manifest.name }}</span>
      <span class="pill version" :title="`v${addon.manifest.version}`">v{{ addon.manifest.version }}</span>
      <span v-if="addon.origin === 'bundled'" class="pill origin">bundled</span>
      <span v-else class="pill origin external">external</span>
      <span v-if="addon.restartRequired" class="pill restart"><UiIcon name="autorenew" />Restart required</span>
      <ToggleSwitch class="toggle" :model-value="addon.enabled" :aria-label="addon.manifest.name" @update:model-value="emit('toggle', $event as boolean)" />
    </div>
    <p class="author">
      by {{ addon.manifest.author }}
      <button v-if="hasHomepage" class="homepage" @click="openHomepage"><UiIcon name="open_in_new" />Homepage</button>
    </p>
    <p class="description">{{ addon.manifest.description }}</p>
    <p v-if="statusText" class="status">
      <UiIcon name="error" /><span class="status-text">{{ statusText }}</span>
    </p>
    <p v-if="addon.state === 'active' && addon.lastError" class="status runtime">
      <UiIcon name="warning" /><span class="status-text">Recent error: {{ addon.lastError }}</span>
    </p>
    <p v-for="warning in addon.warnings ?? []" :key="warning" class="status runtime">
      <UiIcon name="warning" /><span class="status-text">{{ warning }}</span>
    </p>
    <div class="card-actions">
      <button v-if="hasSettings" class="expander" @click="expanded = !expanded">
        <UiIcon :name="expanded ? 'expand_less' : 'expand_more'" />{{ expanded ? "Hide settings" : "Settings" }}
      </button>
      <button v-if="addon.state === 'active' || addon.state === 'error'" class="expander" @click="copyRecentLog">
        <UiIcon :name="logCopied ? 'check' : 'content_copy'" />{{ logCopied ? "Copied" : "Copy recent log" }}
      </button>
    </div>
    <div v-if="expanded && hasSettings" class="addon-settings">
      <template v-for="(section, sectionIndex) in addon.settingsSections" :key="sectionIndex">
        <p v-if="section.title" class="section-title">{{ section.title }}</p>
        <template v-for="field in section.fields" :key="field.key">
          <YTMDSetting v-if="field.type === 'button'" type="custom" :name="field.label" :description="field.description">
            <button class="action-button" @click="invokeAction(field.key)">{{ field.buttonText }}</button>
          </YTMDSetting>
          <template v-else-if="staged.refs[fieldPath(field.key)]">
            <YTMDSetting
              v-if="field.type === 'toggle'"
              v-model="staged.modelBoolean(fieldPath(field.key)).value"
              type="checkbox"
              :name="field.label"
              :description="field.description"
              @change="staged.stageChanged"
            />
            <YTMDSetting
              v-else-if="field.type === 'text'"
              v-model="staged.modelText(fieldPath(field.key)).value"
              type="text"
              :name="field.label"
              :description="field.description"
              :placeholder="field.placeholder"
              :maxlength="field.maxlength"
              @change="staged.stageChanged"
            />
            <YTMDSetting
              v-else-if="field.type === 'number'"
              v-model="staged.modelNumber(fieldPath(field.key)).value"
              :type="field.display === 'input' ? 'number' : 'range'"
              :name="field.label"
              :description="field.description"
              :min="field.min"
              :max="field.max"
              :step="field.step"
              @change="numberChanged(field)"
            />
            <YTMDSetting
              v-else-if="field.type === 'select'"
              v-model="staged.modelSelection(fieldPath(field.key)).value"
              type="select"
              :name="field.label"
              :description="field.description"
              :options-map="optionsMapOf(field)"
              :value-type="selectValueType(field)"
              @change="staged.stageChanged"
            />
          </template>
        </template>
      </template>
    </div>
    <slot></slot>
  </div>
</template>

<style scoped>
.addon-card {
  background-color: var(--bg-raised);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: var(--space-md);
  margin-bottom: var(--space-md);
}

.header {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  flex-wrap: wrap;
}

.pill {
  border-radius: 999px;
  padding: 2px 8px;
  font-size: calc(12rem / var(--font-size-reference));
}

.toggle {
  margin-left: auto;
}

.author {
  margin: 4px 0 0;
  color: var(--text-faint);
  font-size: calc(14rem / var(--font-size-reference));
  overflow-wrap: anywhere;
}

.description {
  margin: 8px 0 0;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.status {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 8px 0 0;
  color: var(--accent);
}

.status-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.action-button {
  background-color: var(--bg-control);
  color: var(--text);
  border: none;
  border-radius: var(--radius);
  min-height: 36px;
  padding: 8px 14px;
  cursor: pointer;
}

.card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-md);
}

.expander {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 24px;
  margin: var(--space-sm) 0 0 0;
  background: none;
  border: none;
  padding: 0;
  color: var(--text-muted);
  cursor: pointer;
}

.addon-settings {
  margin-top: var(--space-sm);
  padding-top: var(--space-sm);
  border-top: 1px solid var(--border);
}

.section-title {
  margin: var(--space-sm) 0 0 0;
  overflow-wrap: anywhere;
  color: var(--text-faint);
  font-size: calc(13rem / var(--font-size-reference));
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.header .name {
  font-weight: 600;
  min-width: 0;
  overflow-wrap: anywhere;
}

.pill.version {
  background-color: var(--bg-control);
  color: var(--text-muted);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pill.origin {
  border: 1px solid var(--border-strong);
  color: var(--text-muted);
}

.pill.restart {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background-color: var(--accent);
}

.author .homepage {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 24px;
  margin-left: 8px;
  background: none;
  border: none;
  padding: 0;
  color: var(--text-muted);
  cursor: pointer;
  font-size: calc(13rem / var(--font-size-reference));
}

.status .material-symbols-outlined {
  font-size: calc(18rem / var(--font-size-reference));
  flex-shrink: 0;
}

.status.runtime {
  color: var(--text-muted);
}

.action-button:hover {
  background-color: var(--bg-control-hover);
}

.expander .material-symbols-outlined {
  font-size: calc(18rem / var(--font-size-reference));
}

.pill.origin.external {
  border-color: var(--accent);
  color: var(--accent);
}

.pill.restart .material-symbols-outlined {
  font-size: calc(14rem / var(--font-size-reference));
}

.author .homepage .material-symbols-outlined {
  font-size: calc(14rem / var(--font-size-reference));
}
</style>
