<script setup lang="ts">
import { computed } from "vue";
import { useSettingsShell } from "../context";

const shell = useSettingsShell();
const themes = shell.themes;

const active = computed(() => themes.value.find((theme) => theme.active) ?? null);
const usable = computed(() => themes.value.filter((theme) => theme.state === "ok"));
const broken = computed(() => themes.value.filter((theme) => theme.state !== "ok"));

function asSentence(text: string | null | undefined): string {
  const trimmed = (text ?? "").trim();
  if (trimmed === "") return "";
  const sentence = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}
</script>

<template>
  <div class="themes-tab">
    <div class="themes-header">
      <p class="count">{{ usable.length }} theme{{ usable.length === 1 ? "" : "s" }} available</p>
      <details class="tools">
        <summary>Manage themes</summary>
        <div class="header-actions">
          <button @click="shell.createTheme()"><span class="material-symbols-outlined" aria-hidden="true">add</span>New theme</button>
          <button @click="shell.installThemeFromFile()"><span class="material-symbols-outlined" aria-hidden="true">archive</span>Install from file</button>
          <button @click="shell.rescanThemes()"><span class="material-symbols-outlined" aria-hidden="true">refresh</span>Rescan</button>
          <button @click="shell.openThemesFolder()"><span class="material-symbols-outlined" aria-hidden="true">folder_open</span>Open themes folder</button>
        </div>
      </details>
    </div>

    <p v-if="shell.themeError.value" class="theme-error" role="alert">
      <span class="material-symbols-outlined" aria-hidden="true">error</span>
      <span class="theme-error-text">{{ asSentence(shell.themeError.value) }}</span>
    </p>

    <div class="grid" role="radiogroup" aria-label="Theme">
      <label class="theme-card none" title="Use the default YouTube Music appearance"
        ><input type="radio" name="appearance" :checked="active === null" @change="shell.setActiveTheme(null)" />
        <span class="stock" aria-hidden="true">
          <span class="material-symbols-outlined" aria-hidden="true">format_color_reset</span>
        </span>
        <span class="name">Default</span>
      </label>

      <label v-for="theme in usable" :key="theme.manifest.id" class="theme-card" :title="theme.manifest.description">
        <input type="radio" name="appearance" :checked="theme.active" @change="shell.setActiveTheme(theme.manifest.id)" />
        <img v-if="theme.previewDataUrl" class="preview" :src="theme.previewDataUrl" alt="" />
        <span
          v-else
          class="sample"
          aria-hidden="true"
          :style="{ '--sample-base': theme.swatch[0], '--sample-panel': theme.swatch[1], '--sample-accent': theme.swatch[2] }"
        >
          <span class="artwork"></span>
          <span class="track"><span class="meter"></span></span>
          <span class="transport"></span>
        </span>
        <span class="name">
          {{ theme.manifest.name }}
          <span v-if="theme.watching" class="material-symbols-outlined watching" title="Live reloading while you edit">visibility</span>
        </span>
        <span v-if="theme.origin === 'user'" class="author">{{ theme.manifest.author }}</span>
        <span v-if="theme.origin === 'user'" class="description">{{ theme.manifest.description }}</span>
        <span v-for="warning in theme.warnings" :key="warning" class="warning">{{ warning }}</span>
      </label>
    </div>

    <div v-if="active" class="active-actions">
      <p class="active-name">{{ active.manifest.name }}</p>
      <div class="header-actions">
        <button @click="shell.duplicateTheme(active.manifest.id)">
          <span class="material-symbols-outlined" aria-hidden="true">content_copy</span>Duplicate to edit
        </button>
        <button @click="shell.exportTheme(active.manifest.id)"><span class="material-symbols-outlined" aria-hidden="true">ios_share</span>Export as zip</button>
      </div>
    </div>

    <div v-if="broken.length > 0" class="broken">
      <p class="broken-title">Not loaded</p>
      <p v-for="theme in broken" :key="theme.manifest.id" class="broken-row">
        <span class="material-symbols-outlined" aria-hidden="true">block</span>
        <span class="broken-text"
          ><strong>{{ theme.manifest.name }}</strong> {{ asSentence(theme.error) }}</span
        >
      </p>
    </div>
  </div>
</template>

<style scoped>
.header-actions button {
  color: var(--text);
  font-family: inherit;
  min-height: 36px;
  transition: background-color var(--motion-fast) var(--ease);
}

.header-actions button:hover {
  background-color: var(--bg-control-hover);
}

.themes-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
  flex-wrap: wrap;
  margin-block: var(--space-sm) var(--space-md);
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
}

.theme-error {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  border-left: 3px solid var(--danger);
  background-color: var(--bg-raised);
  border-radius: var(--radius);
  padding: var(--space-sm) var(--space-md);
  margin: 0 0 var(--space-md) 0;
  color: var(--text-muted);
}

.theme-error-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.broken-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(180px, 100%), 1fr));
  gap: var(--space-md);
}

.tools summary {
  cursor: pointer;
  color: var(--text);
  background: var(--bg-control);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius);
  font-size: calc(14rem / var(--font-size-reference));
  width: fit-content;
  margin-left: auto;
}

.tools:not([open]) .header-actions {
  display: none;
}

.tools[open] .header-actions {
  margin-top: var(--space-sm);
  justify-content: flex-end;
}

.theme-card input {
  position: absolute;
  width: 100%;
  height: 100%;
  margin: 0;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.themes-tab .theme-card {
  position: relative;
  font-size: calc(14rem / var(--font-size-reference));
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-xs);
  margin: 0;
  transition:
    border-color var(--motion-fast) var(--ease),
    background-color var(--motion-fast) var(--ease);
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: left;
  background-color: var(--bg-raised);
  border: 2px solid transparent;
  border-radius: var(--radius-lg);
  padding: var(--space-sm);
  cursor: pointer;
  color: var(--text);
  font-family: inherit;
}

.tools summary:focus-visible,
.themes-tab .theme-card:has(:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.preview,
.stock,
.sample {
  box-sizing: border-box;
  width: 100%;
  height: clamp(78px, 11vh, 104px);
  border-radius: var(--radius);
  overflow: hidden;
  object-fit: cover;
  margin-bottom: var(--space-sm);
}

.sample {
  --sample-base: var(--bg);
  --sample-panel: var(--bg-control);
  --sample-accent: var(--accent);

  display: flex;
  align-items: center;
  gap: 8%;
  padding: var(--space-sm) 7%;
  background: var(--sample-base);
  color: var(--sample-accent);
}

.artwork {
  width: min(28%, 52px);
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(circle, var(--sample-base) 0 9%, currentcolor 10% 29%, transparent 30%),
    repeating-radial-gradient(circle, var(--sample-panel) 0 2px, color-mix(in srgb, currentcolor 36%, var(--sample-panel)) 2px 3px);
  transition: transform var(--motion-slow) var(--ease);
}

.track {
  flex: 1;
  height: 4px;
  background: var(--sample-panel);
  margin-top: 24px;
  position: relative;
}

.track::before,
.meter {
  position: absolute;
  inset: 0;
  content: "";
}

.track::before {
  background: currentcolor;
  transform: scaleX(0.42);
  transform-origin: left;
  transition: transform var(--motion-slow) var(--ease);
}

.meter {
  height: 18px;
  top: -24px;
  background: repeating-linear-gradient(90deg, currentcolor 0 2px, transparent 2px 4px);
  clip-path: polygon(0 80%, 12% 40%, 21% 67%, 32% 5%, 45% 51%, 52% 30%, 65% 76%, 81% 12%, 88% 64%, 100% 38%, 100% 100%, 0 100%);
  transform-origin: bottom;
  transition: transform var(--motion-base) var(--ease);
}

.transport {
  width: min(14%, 30px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentcolor;
  display: grid;
  place-items: center;
}

.transport::before {
  content: "";
  width: 42%;
  height: 48%;
  background: var(--sample-base);
  clip-path: polygon(10% 0, 100% 50%, 10% 100%);
}

.theme-card:is(:hover, :focus-within) .track::before {
  transform: scaleX(0.8);
}

.theme-card:is(:hover, :focus-within) .meter {
  transform: scaleY(0.6);
}

.theme-card:is(:hover, :focus-within) .artwork {
  transform: scale(1.12);
}

.watching {
  font-size: calc(16rem / var(--font-size-reference));
  color: var(--success);
}

.active-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
  flex-wrap: wrap;
  margin-top: var(--space-md);
  padding-top: var(--space-md);
  border-top: 1px solid var(--border);
}

.broken {
  margin-top: var(--space-lg);
}

.broken-title {
  margin: 0 0 var(--space-sm) 0;
  color: var(--text-faint);
}

.broken-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin: 0 0 var(--space-xs) 0;
  color: var(--text-muted);
  font-size: calc(13rem / var(--font-size-reference));
}

.themes-header .count {
  margin: 0;
  color: var(--text-muted);
}

.theme-error .material-symbols-outlined {
  color: var(--danger);
  flex-shrink: 0;
}

.themes-tab .theme-card:hover {
  border-color: var(--border-strong);
}

.theme-card:has(:checked) .name::after {
  content: "";
  width: 14px;
  height: 8px;
  border-left: 3px solid var(--accent);
  border-bottom: 3px solid var(--accent);
  transform: rotate(-45deg);
  margin-left: auto;
  margin-right: 4px;
  flex: none;
}

.themes-tab .theme-card:has(:checked) {
  border-color: var(--accent);
}

.stock {
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-control);
  color: var(--text-faint);
}

.theme-card .name {
  margin: 0;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 4px;
}

.theme-card .author {
  margin: 0;
  color: var(--text-faint);
  font-size: calc(12rem / var(--font-size-reference));
}

.theme-card .description {
  margin: 0;
  color: var(--text-muted);
  font-size: calc(13rem / var(--font-size-reference));
}

.theme-card .warning {
  margin: var(--space-xs) 0 0 0;
  color: var(--text-faint);
  font-size: calc(12rem / var(--font-size-reference));
}

.active-actions .active-name {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--text-muted);
}

.broken-row .material-symbols-outlined {
  flex-shrink: 0;
  font-size: calc(18rem / var(--font-size-reference));
  color: var(--danger);
}

.header-actions button .material-symbols-outlined {
  margin-right: 4px;
  font-size: calc(18rem / var(--font-size-reference));
}
</style>
