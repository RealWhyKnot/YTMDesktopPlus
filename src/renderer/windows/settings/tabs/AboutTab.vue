<script setup lang="ts">
import { computed } from "vue";
import { useSettingsShell } from "../context";
import logo from "~assets/icons/ytmd.png";
import UiIcon from "../../../components/UiIcon.vue";

const shell = useSettingsShell();
const {
  ytmdVersion,
  ytmdBranch,
  ytmdCommitHash,
  autoUpdaterDisabled,
  updateLatestVersion,
  checkingForUpdate,
  updateAvailable,
  updateNotAvailable,
  updateDownloaded,
  checkForUpdates,
  restartApplicationForUpdate,
} = shell;

const releaseUrl = computed(() => `https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/${updateLatestVersion.value}`);
</script>

<template>
  <div class="about-tab">
    <img class="icon" :src="logo" />
    <h2 class="app-name">YTMDesktop+</h2>
    <p class="made-by">Made by YTMDesktop Team</p>
    <template v-if="!autoUpdaterDisabled">
      <button
        v-if="!updateDownloaded"
        :disabled="!(!checkingForUpdate && !updateAvailable && !updateDownloaded)"
        class="update-check-button"
        @click="checkForUpdates"
      >
        <UiIcon name="update" />Check for updates
      </button>
      <button v-if="updateDownloaded" class="update-button" @click="restartApplicationForUpdate"><UiIcon name="upgrade" />Restart to update</button>
      <p v-if="checkingForUpdate && !updateAvailable && !updateDownloaded" class="updating"><UiIcon name="progress_activity" />Checking for updates…</p>
      <p v-if="updateAvailable && !updateDownloaded" class="updating"><UiIcon name="progress_activity" />Downloading update…</p>
      <p v-if="updateNotAvailable" class="no-update">Update not available</p>
    </template>
    <template v-if="autoUpdaterDisabled">
      <a v-if="updateLatestVersion" class="update-link" :href="releaseUrl" target="_blank"> <UiIcon name="upgrade" />{{ updateLatestVersion }} is available </a>
      <p class="no-auto-updater">Updates install through your package manager</p>
    </template>
    <span class="version-info">
      <p class="version">Version: {{ ytmdVersion }}</p>
      <p class="branch">Branch: {{ ytmdBranch }}</p>
      <p class="commit">Commit: {{ ytmdCommitHash }}</p>
    </span>
    <div class="links">
      <a href="https://github.com/RealWhyKnot/YTMDesktopPlus" target="_blank">GitHub</a>
      <a
        href="https://ytmdesktopplus.com/supporters"
        target="_blank"
        title="After you support me on Patreon, you can choose to show your display name and tier on my sites."
      >
        Support
      </a>
    </div>
  </div>
</template>

<style scoped>
.about-tab {
  display: flex;
  justify-content: safe center;
  align-items: center;
  flex-direction: column;
  min-height: 100%;
  box-sizing: border-box;
  padding: 24px 0;
}

.icon {
  width: 128px;
  height: 128px;
  margin-bottom: 16px;
}

.app-name {
  margin: 0;
}

.version-info {
  user-select: text;
}

.version-info .version,
.version-info .branch,
.version-info .commit {
  margin: 4px 0;
  color: var(--text-muted);
}

.made-by {
  margin: 16px 0;
}

.links {
  margin-top: 32px;
  width: 100%;
  display: flex;
  justify-content: space-evenly;
}

.links a {
  color: var(--text-muted);
}

.update-check-button {
  display: flex;
  align-items: center;
  background-color: transparent;
  border: 1px solid var(--text);
  border-radius: 4px;
  padding: 4px 8px;
  margin-bottom: 8px;
  cursor: pointer;
}

.update-check-button:disabled {
  border: 1px solid var(--border-strong);
  cursor: not-allowed;
}

.updating,
.no-update {
  display: flex;
  align-items: center;
  color: var(--text-faint);
  margin: 0 0 8px;
}

.update-link {
  display: flex;
  align-items: center;
  background-color: var(--accent);
  border-radius: 4px;
  padding: 4px 8px;
  margin-bottom: 8px;
  text-decoration: none;
  color: inherit;
}

.update-link .material-symbols-outlined {
  margin-right: 4px;
}

.no-auto-updater {
  display: flex;
  align-items: center;
  color: var(--text-faint);
  margin: 0 0 8px;
}

.updating .material-symbols-outlined {
  animation: rotation 1s infinite linear;
}

@keyframes rotation {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(359deg);
  }
}

.update-button {
  display: flex;
  align-items: center;
  background-color: var(--accent);
  border: none;
  border-radius: 4px;
  padding: 4px 8px;
  margin-bottom: 8px;
  cursor: pointer;
}

.update-check-button .material-symbols-outlined,
.updating .material-symbols-outlined,
.update-button .material-symbols-outlined {
  margin-right: 4px;
}
</style>
