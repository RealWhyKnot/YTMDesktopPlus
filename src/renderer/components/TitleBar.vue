<script setup lang="ts">
import type { AppWindow } from "../app-window";
declare const window: AppWindow;
import { onBeforeMount, onUnmounted, ref } from "vue";
import type { AddonTitlebarBadge } from "~shared/addons/sdk";
import TitleBarIcon from "./TitleBarIcon.vue";

const EMPTY_BADGES: AddonTitlebarBadge[] = [];

const props = withDefaults(
  defineProps<{
    title?: string | null;
    icon?: string | null;
    iconFile?: string | null;
    hasHomeButton?: boolean;
    hasSettingsButton?: boolean;
    hasMinimizeButton?: boolean;
    hasMaximizeButton?: boolean;
    centerTitleText?: boolean;
    isMainWindow?: boolean;
  }>(),
  { title: null, icon: null, iconFile: null, isMainWindow: false }
);

const minimizeWindow = window.ytmd.minimizeWindow;
const maximizeWindow = window.ytmd.maximizeWindow;
const restoreWindow = window.ytmd.restoreWindow;
const closeWindow = window.ytmd.closeWindow;

const openSettingsWindow = window.ytmd.openSettingsWindow;
const navigateToDefault = window.ytmd.ytmViewNavigateDefault;

const wcoVisible = ref(window.navigator.windowControlsOverlay.visible);
const windowMaximized = ref(false);
const windowFullscreen = ref(false);

const unsubscribeWindowEvents = window.ytmd.handleWindowEvents((_event, state) => {
  windowMaximized.value = state.maximized;
  windowFullscreen.value = state.fullscreen;
});

const onGeometryChange = (event: { visible: boolean }) => {
  wcoVisible.value = event.visible;
};
window.navigator.windowControlsOverlay.addEventListener("geometrychange", onGeometryChange);

onUnmounted(() => {
  unsubscribeWindowEvents?.();
  window.navigator.windowControlsOverlay.removeEventListener("geometrychange", onGeometryChange);
});

function restartApplicationForUpdate() {
  window.ytmd.restartApplicationForUpdate();
}

const ytmViewUnresponsive = ref<boolean | undefined>(false);
const appUpdateDownloaded = ref<boolean | undefined>(false);
const badges = ref<AddonTitlebarBadge[]>(EMPTY_BADGES);

function badgeClicked(addonId: string) {
  window.ytmd.addonBadgeClick?.(addonId);
}

if (props.isMainWindow) {
  const memoryStore = window.ytmd.memoryStore;

  onBeforeMount(async () => {
    const initialState = await memoryStore.ready();
    ytmViewUnresponsive.value = initialState.ytmViewUnresponsive ?? false;
    appUpdateDownloaded.value = initialState.appUpdateDownloaded ?? false;
    badges.value = initialState.addonTitlebarBadges ?? EMPTY_BADGES;
  });

  const unsubscribeMemory = memoryStore.onStateChanged((newState, oldState) => {
    if (newState.ytmViewUnresponsive !== oldState.ytmViewUnresponsive) {
      ytmViewUnresponsive.value = newState.ytmViewUnresponsive;
    }
    if (newState.appUpdateDownloaded !== oldState.appUpdateDownloaded) {
      appUpdateDownloaded.value = newState.appUpdateDownloaded;
    }
    if (newState.addonTitlebarBadges !== oldState.addonTitlebarBadges) {
      badges.value = newState.addonTitlebarBadges ?? EMPTY_BADGES;
    }
  });
  onUnmounted(unsubscribeMemory);
}
</script>

<template>
  <div v-if="!windowFullscreen" class="titlebar">
    <div class="left">
      <div class="title">
        <TitleBarIcon v-if="icon" class="icon" :name="icon" :stroke-width="1.4" />
        <img v-if="iconFile" class="icon" :src="iconFile" />
        <p v-if="title && !centerTitleText" class="title-text">{{ title }}{{ ytmViewUnresponsive ? " (Unresponsive)" : "" }}</p>
      </div>
    </div>
    <div v-if="title && centerTitleText" class="center">
      <p class="title-text">{{ title }}{{ ytmViewUnresponsive ? " (Unresponsive)" : "" }}</p>
    </div>
    <div class="right">
      <div v-if="isMainWindow" class="update-buttons">
        <button
          v-if="appUpdateDownloaded"
          class="app-button update-button"
          tabindex="1"
          title="Update ready! Click to restart"
          @click="restartApplicationForUpdate"
        >
          <TitleBarIcon name="upgrade" />
        </button>
      </div>
      <div class="app-buttons">
        <slot name="app-buttons"></slot>
        <button
          v-for="badge in isMainWindow ? badges : []"
          :key="badge.addonId"
          class="app-button badge-button"
          :data-active="badge.active"
          tabindex="1"
          :aria-label="badge.tooltip?.trim() || badge.text?.trim() || badge.addonId"
          :title="badge.tooltip?.trim() || badge.text?.trim() || badge.addonId"
          @click="badgeClicked(badge.addonId)"
        >
          <TitleBarIcon :name="badge.icon" />
          <span v-if="badge.text" class="badge-text">{{ badge.text }}</span>
        </button>
        <button v-if="hasHomeButton" class="app-button" tabindex="2" aria-label="Home" title="Home" @click="navigateToDefault">
          <TitleBarIcon name="home" />
        </button>
        <button v-if="hasSettingsButton" class="app-button" tabindex="3" aria-label="Settings" title="Settings" @click="openSettingsWindow">
          <TitleBarIcon name="settings" />
        </button>
      </div>
      <div v-if="!wcoVisible" class="windows-action-buttons">
        <button v-if="hasMinimizeButton" class="action-button window-minimize" tabindex="4" aria-label="Minimize" title="Minimize" @click="minimizeWindow">
          <TitleBarIcon name="remove" :stroke-width="1.2" />
        </button>
        <button
          v-if="hasMaximizeButton && !windowMaximized"
          class="action-button window-maximize"
          tabindex="5"
          aria-label="Maximize"
          title="Maximize"
          @click="maximizeWindow"
        >
          <TitleBarIcon name="square" :stroke-width="1.2" />
        </button>
        <button
          v-if="hasMinimizeButton && windowMaximized"
          class="action-button window-restore"
          tabindex="6"
          aria-label="Restore"
          title="Restore"
          @click="restoreWindow"
        >
          <TitleBarIcon name="filter_none" :stroke-width="1.2" />
        </button>
        <button class="action-button window-close" tabindex="7" aria-label="Close" title="Close" @click="closeWindow">
          <TitleBarIcon name="close" :stroke-width="1.2" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.titlebar {
  left: env(titlebar-area-x, 0);
  width: env(titlebar-area-width, 100%);
  height: var(--titlebar-height);
  user-select: none;
  -webkit-app-region: drag;
  background-color: var(--bg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: relative;
}

.titlebar .left,
.titlebar .right {
  display: flex;
  align-items: center;
  justify-content: center;
}

.titlebar .left {
  margin-left: 4px;
  min-width: 0;
}

.titlebar .right {
  min-width: 0;
}

.titlebar .right .app-buttons {
  display: flex;
  flex-direction: row;
  min-width: 0;
  margin-right: 16px;
}

.title {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
}

.title .icon {
  margin-left: 8px;
  margin-right: 8px;
  font-size: calc(13rem / var(--font-size-reference));
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.title .icon.titlebar-icon,
.title .icon.material-symbols-outlined {
  font-size: calc(18rem / var(--font-size-reference));
}

.title-text {
  font-family: var(--font-title);
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: calc(14rem / var(--font-size-reference));
}

.app-button {
  flex-shrink: 0;
  margin-right: 4px;
  height: 28px;
  width: 28px;
  background: none;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  -webkit-app-region: no-drag;
  border: none;
  border-radius: var(--radius);
  cursor: pointer;
}

.app-button:hover {
  background-color: var(--bg-control);
}

.app-button > .titlebar-icon,
.app-button > .material-symbols-outlined {
  font-size: calc(20rem / var(--font-size-reference));
  color: var(--titlebar-symbol);
}

.app-buttons .divider {
  margin: 2px 4px;
  position: relative;
}

.app-buttons .divider:not(:last-child) {
  margin: 2px 4px 2px 1px;
  position: relative;
}

.app-buttons .divider::after {
  content: "";
  position: absolute;
  border-left: 1px solid var(--titlebar-separator);
  right: 0;
  height: 100%;
}

.action-button {
  width: 40px;
  height: 36px;
  background: none;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  -webkit-app-region: no-drag;
  border: none;
}

.action-button:hover {
  background-color: var(--bg-control);
}

.action-button > .titlebar-icon,
.action-button > .material-symbols-outlined {
  font-size: calc(24rem / var(--font-size-reference));
}

.windows-action-buttons {
  display: flex;
  margin-left: 8px;
}

.window-restore > .titlebar-icon,
.window-restore > .material-symbols-outlined {
  transform: rotate(180deg);
}

.window-close:hover {
  background-color: var(--danger);
}

.update-button {
  color: var(--accent);
  margin-right: 24px;
}

.badge-button {
  flex-shrink: 1;
  width: auto;
  min-width: 28px;
  max-width: 160px;
  padding: 0 6px;
  gap: 3px;
}

.badge-button > .titlebar-icon,
.badge-button > .material-symbols-outlined {
  flex-shrink: 0;
}

.badge-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-title);
  font-size: calc(12rem / var(--font-size-reference));
  line-height: 1;
  color: var(--titlebar-symbol);
}

.badge-button[data-active="true"] > .titlebar-icon,
.badge-button[data-active="true"] > .material-symbols-outlined,
.badge-button[data-active="true"] > .badge-text {
  color: var(--success);
}
</style>
