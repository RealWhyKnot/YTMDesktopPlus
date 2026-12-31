<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import { useSettingsShell } from "../context";
import logo from "~assets/icons/ytmd_320.png";
import UiIcon from "../../../components/UiIcon.vue";

const shell = useSettingsShell();
const {
  isLinux,
  isLocalBuild,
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

const releaseUrl = computed(() => `https://github.com/RealWhyKnot/YTMDesktopPlus/releases/tag/${encodeURIComponent(updateLatestVersion.value ?? "")}`);
const disabledUpdaterMessage = computed(() => {
  if (isLocalBuild) return "Automatic updates are off for local builds";
  if (isLinux) return "Updates install through your package manager";
  return "Automatic updates are unavailable on this build";
});

const isCopied = ref(false);
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;
let isUnmounted = false;

function copyBuildInfo() {
  const summary = `YTMDesktop+ ${ytmdVersion} (${ytmdBranch} @ ${ytmdCommitHash})`;
  void navigator.clipboard
    .writeText(summary)
    .then(() => {
      if (isUnmounted) return;
      isCopied.value = true;
      if (copyResetTimer !== null) clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(() => {
        isCopied.value = false;
        copyResetTimer = null;
      }, 2000);
    })
    .catch((error: unknown) => console.warn("Could not copy build info", error));
}

onUnmounted(() => {
  isUnmounted = true;
  if (copyResetTimer !== null) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
});
</script>

<template>
  <div class="about-tab">
    <div class="about-header">
      <img class="icon" :src="logo" width="88" height="88" alt="YTMDesktop+ logo" />
      <h2 class="app-name">YTMDesktop+</h2>
      <p class="credit">By WhyKnot · Based on YTMDesktop</p>
    </div>

    <div class="update-area">
      <template v-if="!autoUpdaterDisabled">
        <button v-if="!updateDownloaded" type="button" :disabled="checkingForUpdate || updateAvailable" class="update-check-button" @click="checkForUpdates">
          <UiIcon name="update" />
          <span>Check for updates</span>
        </button>
        <button v-else type="button" class="update-button" @click="restartApplicationForUpdate">
          <UiIcon name="upgrade" />
          <span>Restart to update</span>
        </button>
        <p class="update-status" aria-live="polite">
          <template v-if="checkingForUpdate && !updateAvailable && !updateDownloaded">
            <UiIcon class="spin" name="progress_activity" />Checking for updates…
          </template>
          <template v-else-if="updateAvailable && !updateDownloaded"> <UiIcon class="spin" name="progress_activity" />Downloading update… </template>
          <template v-else-if="updateNotAvailable">Up to date</template>
        </p>
      </template>
      <template v-else>
        <a v-if="updateLatestVersion" class="update-link" :href="releaseUrl" target="_blank" rel="noopener noreferrer">
          <UiIcon name="upgrade" />
          <span>{{ updateLatestVersion }} is available</span>
        </a>
        <p class="no-auto-updater">{{ disabledUpdaterMessage }}</p>
      </template>
    </div>

    <div class="build-panel">
      <dl class="version-info">
        <div class="info-row">
          <dt>Version</dt>
          <dd class="version">{{ ytmdVersion }}</dd>
        </div>
        <div class="info-row">
          <dt>Branch</dt>
          <dd class="branch">{{ ytmdBranch }}</dd>
        </div>
        <div class="info-row">
          <dt>Commit</dt>
          <dd class="commit">{{ ytmdCommitHash }}</dd>
        </div>
      </dl>
      <button type="button" class="copy-button" @click="copyBuildInfo">
        <UiIcon :name="isCopied ? 'check' : 'content_copy'" />
        <span>{{ isCopied ? "Copied" : "Copy build info" }}</span>
      </button>
    </div>

    <nav class="links" aria-label="Project links">
      <a href="https://ytmdesktopplus.com/" target="_blank" rel="noopener noreferrer">Website</a>
      <a href="https://github.com/RealWhyKnot/YTMDesktopPlus" target="_blank" rel="noopener noreferrer">GitHub</a>
      <a href="https://github.com/RealWhyKnot/YTMDesktopPlus/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer">Changelog</a>
      <a
        href="https://ytmdesktopplus.com/supporters"
        target="_blank"
        rel="noopener noreferrer"
        title="After you support me on Patreon, you can choose to show your display name and tier on my sites."
      >
        Support
      </a>
    </nav>
  </div>
</template>

<style scoped>
.about-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: 24px;
  min-height: 100%;
  box-sizing: border-box;
  padding: 24px 16px;
}

.about-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}

.icon {
  display: block;
  width: 88px;
  height: 88px;
  flex-shrink: 0;
}

.app-name {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.2;
}

.credit {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.4;
  color: var(--text-muted);
}

.update-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.update-check-button,
.update-button,
.update-link,
.copy-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 36px;
  margin: 0;
  padding: 0 16px;
  border-radius: var(--radius);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
}

.update-check-button {
  background-color: var(--bg-control);
  color: var(--text);
  border: 1px solid var(--border-strong);
}

.update-check-button:disabled {
  color: var(--text-faint);
  border-color: var(--border);
  cursor: not-allowed;
}

.update-check-button:hover:not(:disabled) {
  background-color: var(--bg-control-hover);
}

.update-button,
.update-link {
  background-color: var(--accent);
  color: var(--on-accent);
  border: none;
}

.update-status,
.no-auto-updater {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 1.4em;
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.4;
  color: var(--text-muted);
  text-align: center;
}

.spin {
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

.build-panel {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  width: 100%;
  max-width: 320px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background-color: var(--bg-raised);
  box-sizing: border-box;
}

.version-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  user-select: text;
}

.info-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  font-size: 0.875rem;
  line-height: 1.4;
}

.info-row dt {
  color: var(--text-muted);
  flex-shrink: 0;
}

.info-row dd {
  margin: 0;
  color: var(--text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy-button {
  background-color: var(--bg-control);
  color: var(--text);
  border: none;
}

.copy-button:hover {
  background-color: var(--bg-control-hover);
}

.links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 24px;
}

.links a {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  font-size: 0.875rem;
  color: var(--text-muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.links a:hover {
  color: var(--text);
}

.links a:focus-visible,
.update-link:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius);
}
</style>
