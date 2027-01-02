<script setup lang="ts">
import { computed } from "vue";
import logo from "~assets/icons/ytmd_48.png";
import seasons from "~shared/themes/seasons.json";
import { isSeasonChoice } from "~shared/themes/seasons";
import type { ThemeDescriptor } from "~shared/themes/sdk";
import UiIcon from "../../../components/UiIcon.vue";
import { useSettingsShell } from "../context";

const shell = useSettingsShell();
const themes = shell.themes;
const photographs = import.meta.glob<string>("../../../../assets/themes/*.webp", { eager: true, import: "default", query: "?url&no-inline" });

function photograph(theme: ThemeDescriptor) {
  if (theme.origin !== "bundled") return undefined;
  const scene = theme.seasonal?.current ?? theme.manifest.id;
  return photographs[`../../../../assets/themes/${scene}.webp`];
}

const active = computed(() => themes.value.find((theme) => theme.active) ?? null);
const calendarTheme = computed(() => themes.value.find((theme) => theme.state === "ok" && theme.seasonal));
const usable = computed(() => themes.value.filter((theme) => theme.state === "ok" && !theme.seasonal));
const broken = computed(() => themes.value.filter((theme) => theme.state !== "ok"));

async function chooseSeason(event: Event) {
  const select = event.target;
  if (select instanceof HTMLSelectElement && isSeasonChoice(select.value)) await shell.setActiveTheme("seasonal", select.value);
}

function navigate(event: KeyboardEvent) {
  const { target, currentTarget, key } = event;
  if (!(target instanceof HTMLInputElement) || !(currentTarget instanceof HTMLFieldSetElement)) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!["ArrowUp", "ArrowDown", "Home", "End", "Enter"].includes(key)) return;
  const grid = currentTarget.querySelector(".grid");
  if (!grid) return;
  const choices = Array.from(currentTarget.querySelectorAll("input"));
  const index = choices.indexOf(target);
  const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
  const header = choices.length - grid.querySelectorAll("input").length;
  let next = index;
  if (key === "Home") next = 0;
  if (key === "End") next = choices.length - 1;
  if (key === "ArrowUp") next = index < header ? choices.length - 1 : index < header + columns ? Math.min(index - header, header - 1) : index - columns;
  if (key === "ArrowDown") next = index < header ? header + index : index + columns;
  event.preventDefault();
  const choice = choices[next] ?? choices[0];
  choice?.focus();
  choice?.click();
}

function asSentence(text: string | null | undefined): string {
  const trimmed = (text ?? "").trim();
  if (trimmed === "") return "";
  const sentence = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}
</script>

<template>
  <fieldset class="themes-tab" aria-label="Theme" @keydown="navigate">
    <div class="themes-header">
      <div class="quick-choices">
        <label class="theme-card none" title="Use the default YouTube Music appearance">
          <input type="radio" name="appearance" :checked="active === null" @change="shell.setActiveTheme(null)" />
          <span class="stock" aria-hidden="true"><img :src="logo" alt="" /></span>
          <span class="name">Default</span>
        </label>
        <template v-if="calendarTheme?.seasonal">
          <label class="theme-card" :title="calendarTheme.manifest.description">
            <input type="radio" name="appearance" :checked="calendarTheme.active" @change="shell.setActiveTheme(calendarTheme.manifest.id)" />
            <img v-if="photograph(calendarTheme)" class="season-photo" :src="photograph(calendarTheme)" width="28" height="20" alt="" />
            <span v-else class="sleeve" :style="calendarTheme.previewTokens" aria-hidden="true"><span class="mark"></span></span>
            <span class="name">{{ calendarTheme.manifest.name }}</span>
          </label>
          <select
            v-if="calendarTheme.active"
            aria-label="Season"
            title="Automatic follows your local calendar"
            :value="calendarTheme.seasonal.choice"
            @change="chooseSeason"
          >
            <option value="auto">
              {{ calendarTheme.seasonal.choice === "auto" ? `Auto · ${seasons[calendarTheme.seasonal.current].name}` : "Automatic" }}
            </option>
            <option v-for="(scene, id) in seasons" :key="id" :value="id">{{ scene.name }}</option>
          </select>
        </template>
      </div>
      <details class="tools">
        <summary>Manage themes</summary>
        <div class="header-actions">
          <button type="button" @click="shell.createTheme()"><UiIcon name="add" />New theme</button>
          <button type="button" @click="shell.installThemeFromFile()"><UiIcon name="archive" />Install ZIP</button>
          <button type="button" @click="shell.rescanThemes()"><UiIcon name="refresh" />Rescan</button>
          <button type="button" @click="shell.openThemesFolder()"><UiIcon name="folder_open" />Open folder</button>
        </div>
        <div v-if="active" class="active-actions">
          <p class="active-name">
            {{ active.manifest.name }}
            <UiIcon v-if="active.watching" class="watching" name="visibility" title="Live reloading while you edit" />
          </p>
          <div class="header-actions">
            <button type="button" @click="shell.duplicateTheme(active.manifest.id)"><UiIcon name="content_copy" />Duplicate</button>
            <button type="button" @click="shell.exportTheme(active.manifest.id)"><UiIcon name="ios_share" />Export ZIP</button>
          </div>
        </div>
      </details>
    </div>

    <p v-if="shell.themeError.value" class="theme-error" role="alert">
      <UiIcon name="error" />
      <span class="theme-error-text">{{ asSentence(shell.themeError.value) }}</span>
    </p>

    <div class="grid">
      <label v-for="theme in usable" :key="theme.manifest.id" class="theme-card" :title="theme.manifest.description">
        <input type="radio" name="appearance" :checked="theme.active" @change="shell.setActiveTheme(theme.manifest.id)" />
        <span v-if="photograph(theme)" class="photograph" aria-hidden="true">
          <img :src="photograph(theme)" width="288" height="162" alt="" />
        </span>
        <img v-else-if="theme.previewDataUrl" class="preview" :src="theme.previewDataUrl" alt="" />
        <span v-else-if="theme.previewTokens" class="sleeve" :style="theme.previewTokens" aria-hidden="true"><span class="mark"></span></span>
        <span
          v-else
          class="sample"
          aria-hidden="true"
          :style="{ '--sample-base': theme.swatch[0], '--sample-panel': theme.swatch[1], '--sample-accent': theme.swatch[2] }"
        >
          <span class="artwork"></span>
        </span>
        <span class="name">{{ theme.manifest.name }}</span>
        <span v-if="theme.origin === 'user'" class="author">{{ theme.manifest.author }}</span>
        <span v-if="theme.origin === 'user'" class="description">{{ theme.manifest.description }}</span>
        <span v-for="warning in theme.warnings" :key="warning" class="warning">{{ warning }}</span>
      </label>
    </div>

    <div v-if="broken.length > 0" class="broken">
      <p class="broken-title">Not loaded</p>
      <p v-for="theme in broken" :key="theme.manifest.id" class="broken-row">
        <UiIcon name="block" />
        <span class="broken-text"
          ><strong>{{ theme.manifest.name }}</strong> {{ asSentence(theme.error) }}</span
        >
      </p>
    </div>
  </fieldset>
</template>

<style scoped>
.themes-tab {
  min-width: 0;
  max-width: clamp(640px, 108vh, 1200px);
  border: 0;
  padding: 0;
  margin: 0 auto;
}

.header-actions button {
  margin: 0;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text);
  font-family: inherit;
  min-height: 36px;
  justify-content: center;
}

.themes-header {
  display: grid;
  gap: var(--space-sm);
  margin-block: var(--space-sm);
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
  background-color: var(--bg-raised);
  border-radius: var(--radius);
  padding: var(--space-sm) var(--space-md);
  margin: 0 0 var(--space-md) 0;
  color: var(--text);
}

.theme-error .material-symbols-outlined {
  color: var(--danger);
  flex-shrink: 0;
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
  grid-template-columns: repeat(auto-fill, minmax(min(130px, 100%), 1fr));
  gap: calc(var(--space-sm) + var(--space-xs)) var(--space-sm);
}

.tools summary {
  cursor: pointer;
  color: var(--text);
  background: var(--bg-control);
  padding: var(--space-sm);
  border-radius: var(--radius);
  font-size: calc(14rem / var(--font-size-reference));
  width: fit-content;
  line-height: calc(20 / 14);
  box-sizing: border-box;
}

.tools:not([open]) :is(.header-actions, .active-actions) {
  display: none;
}

.tools[open] > .header-actions {
  margin-top: var(--space-sm);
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
  align-items: center;
  gap: var(--space-xs);
  margin: 0;
  transition: border-color var(--motion-fast) var(--ease);
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: left;
  border: 2px solid transparent;
  border-radius: var(--radius-lg);
  padding: var(--space-xs);
  cursor: pointer;
  color: var(--text);
  font-family: inherit;
}

.quick-choices {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  flex-wrap: wrap;
}

.quick-choices select {
  background: var(--bg-control);
  color: var(--text);
  font: inherit;
  font-size: calc(14rem / var(--font-size-reference));
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding-inline: var(--space-sm);
  min-height: 36px;
  width: 11.25em;
  max-width: 100%;
}

.quick-choices .theme-card {
  box-sizing: border-box;
  flex-direction: row;
  justify-content: center;
  min-height: 36px;
  gap: var(--space-sm);
  background: var(--bg-control);
}

.quick-choices select:focus-visible,
.tools summary:focus-visible,
.themes-tab .theme-card:has(:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.season-photo {
  border-radius: var(--space-xs);
  object-fit: cover;
}

.photograph {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 2;
  max-height: max(80px, 25vh - 67px);
  overflow: clip;
  border-radius: var(--radius);
  pointer-events: none;
  background: var(--bg-control);
}

.photograph img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.preview,
.sleeve,
.sample {
  box-sizing: border-box;
  width: min(100%, clamp(84px, 25vh - 65px, 160px));
  aspect-ratio: 1;
  border-radius: var(--radius);
  overflow: hidden;
  object-fit: cover;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 12%, transparent);
}

.sleeve {
  position: relative;
  pointer-events: none;
}

.sleeve::after,
.sleeve::before,
.mark::before {
  content: "";
  position: absolute;
  inset: 0;
}

.sleeve::before {
  background: var(--ytmd-sleeve);
}

.mark::before {
  background: var(--ytmd-mark);
}

.mark {
  position: absolute;
  inset: var(--ytmd-inset);
  clip-path: var(--ytmd-cut);
  transition: transform var(--motion-slow) var(--ease);
}

.sleeve::after {
  background: var(--ytmd-foil);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 15%, transparent);
  border-radius: inherit;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .photograph img {
    transition: transform var(--motion-slow) var(--ease);
  }

  .theme-card:hover .photograph img {
    transform: scale(1.045);
  }

  .theme-card:hover .mark {
    transform: var(--ytmd-lift);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .theme-card:has(:focus-visible) .mark {
    transform: var(--ytmd-lift);
  }
}

.sample {
  --sample-base: var(--bg);
  --sample-panel: var(--bg-control);
  --sample-accent: var(--accent);

  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--sample-base);
  color: var(--sample-accent);
}

.artwork {
  height: 68%;
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(circle, var(--sample-base) 0 9%, currentcolor 10% 29%, transparent 30%),
    repeating-radial-gradient(circle, var(--sample-panel) 0 2px, color-mix(in srgb, currentcolor 36%, var(--sample-panel)) 2px 3px);
}

.watching {
  vertical-align: middle;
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

@media (width >= 800px) {
  .grid,
  .themes-header,
  .header-actions,
  .active-actions {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .quick-choices {
    grid-area: 1 / 1 / 2 / 4;
    display: grid;
    grid-template-columns: subgrid;
    align-self: start;
    z-index: 1;
  }

  .quick-choices select {
    width: 100%;
    min-width: 0;
  }

  .tools {
    grid-area: 1 / 1 / 2 / -1;
  }

  .tools summary {
    width: calc((100% - 3 * var(--space-sm)) / 4);
    text-align: center;
    margin-left: auto;
    padding-inline: var(--space-xs);
  }

  .active-name {
    grid-column: span 2;
  }

  .active-actions .header-actions {
    grid-column: span 2;
    grid-template-columns: subgrid;
  }

  .header-actions button {
    width: 100%;
    max-width: 12rem;
    justify-self: center;
  }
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

@media (hover: hover) {
  .themes-tab .theme-card:hover {
    border-color: var(--border-strong);
  }

  .header-actions button:hover,
  .tools summary:hover {
    background-color: var(--bg-control-hover);
  }
}

.theme-card:has(:checked) .name::after {
  content: "";
  width: 14px;
  height: 8px;
  border-left: 2px solid var(--accent);
  border-bottom: 2px solid var(--accent);
  transform: rotate(-45deg);
  box-sizing: border-box;
  flex: none;
}

.themes-tab .theme-card:has(:checked) {
  border-color: var(--accent);
}

@media (forced-colors: active) {
  .sleeve,
  .sample {
    forced-color-adjust: none;
  }

  .themes-tab .theme-card:not(:has(:checked)) {
    border-color: canvas;
  }

  .themes-tab .theme-card:has(:checked) {
    border-color: highlight;
  }
}

.quick-choices .sleeve {
  width: 24px;
  border-radius: var(--space-xs);
}

.stock,
.stock img {
  display: block;
  width: 20px;
  height: 20px;
}

.theme-card .name {
  margin: 0;
  max-width: 100%;
  font-weight: 600;
  line-height: calc(18 / 14);
  display: flex;
  align-items: center;
  gap: var(--space-xs);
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
