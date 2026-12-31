<script setup lang="ts">
import YTMDSetting from "../../../components/YTMDSetting.vue";
import UiIcon from "../../../components/UiIcon.vue";
import { useStagedSettings } from "../use-staged-settings";
import { useSettingsShell } from "../context";

const staged = useStagedSettings();
const shell = useSettingsShell();
const stageChanged = staged.stageChanged;
const {
  safeStorageAvailable,
  discordPresenceConnectionFailed,
  companionServerAuthWindowEnabled,
  companionServerSavedEnabled,
  companionServerAuthTokens,
  lastFMSessionKey,
  memorySettingsChanged,
  restartDiscordPresence,
  deleteCompanionAuthToken,
  logoutLastFM,
  connectLastFM,
} = shell;

const companionServerEnabled = staged.modelBoolean("integrations.companionServerEnabled");
const companionServerCORSWildcardEnabled = staged.modelBoolean("integrations.companionServerCORSWildcardEnabled");
const companionServerLANEnabled = staged.modelBoolean("integrations.companionServerLANEnabled");
const discordPresenceEnabled = staged.modelBoolean("integrations.discordPresenceEnabled");
const discordPresenceHideOnPause = staged.modelBoolean("integrations.discordPresenceHideOnPause");
const lastFMEnabled = staged.modelBoolean("integrations.lastFMEnabled");
const scrobblePercent = staged.modelNumber("lastfm.scrobblePercent");

function formatLastUsed(lastUsed?: number) {
  if (typeof lastUsed !== "number") return "Unknown";
  return new Date(lastUsed).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
</script>

<template>
  <div class="integrations-tab">
    <YTMDSetting
      v-model="companionServerEnabled"
      type="checkbox"
      name="Companion server"
      :disabled="!safeStorageAvailable"
      disabled-message="This integration cannot be enabled due to safeStorage being unavailable"
      @change="stageChanged"
    />
    <YTMDSetting
      v-if="companionServerEnabled && safeStorageAvailable"
      v-model="companionServerCORSWildcardEnabled"
      type="checkbox"
      indented
      name="Allow browser communication"
      description="This setting could be dangerous as it allows any website you visit to communicate with the companion server"
      @change="stageChanged"
    />
    <YTMDSetting
      v-if="companionServerEnabled && safeStorageAvailable"
      v-model="companionServerLANEnabled"
      type="checkbox"
      indented
      name="Allow other devices on your network"
      description="Lets phones and other devices on your network connect over plain HTTP, which is not encrypted"
      @change="stageChanged"
    />
    <YTMDSetting
      v-if="companionServerEnabled && safeStorageAvailable"
      v-model="companionServerAuthWindowEnabled"
      type="checkbox"
      indented
      name="Enable companion authorization"
      description="Takes effect without saving and turns off after 5 minutes or once an app is approved"
      :disabled="!companionServerSavedEnabled"
      disabled-message="Save your changes to start the companion server first"
      @change="memorySettingsChanged"
    />
    <YTMDSetting
      v-if="companionServerEnabled && safeStorageAvailable"
      type="custom"
      flex-column
      indented
      name="Authorized companions"
      description="This is a list of companions that currently have access to the companion server"
      @change="stageChanged"
    >
      <table class="authorized-companions-table">
        <thead>
          <tr>
            <th class="companion">Companion</th>
            <th class="version">Version</th>
            <th class="last-used">Last used</th>
            <th class="controls"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="authToken in companionServerAuthTokens" :key="authToken.appId">
            <td class="companion">
              <span class="name">{{ authToken.appName }}</span><br />
              <span class="id">{{ authToken.appId }}</span>
            </td>
            <td class="version">{{ authToken.appVersion }}</td>
            <td class="last-used">{{ formatLastUsed(authToken.lastUsed) }}</td>
            <td class="controls">
              <button :aria-label="`Remove ${authToken.appName.trim() || authToken.appId}`" title="Remove" @click="deleteCompanionAuthToken(authToken.appId)">
                <UiIcon name="delete" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="companionServerAuthTokens.length === 0" class="no-authorized-companions">
        <span class="empty-companion-cell">No authorized companions</span>
      </div>
    </YTMDSetting>
    <YTMDSetting v-model="discordPresenceEnabled" type="checkbox" name="Discord rich presence" @change="stageChanged" />
    <YTMDSetting
      v-if="discordPresenceEnabled"
      v-model="discordPresenceHideOnPause"
      type="checkbox"
      indented
      name="Hide presence while paused"
      description="Clears your Discord activity as soon as playback pauses instead of showing a paused badge"
      @change="stageChanged"
    />
    <div v-if="discordPresenceEnabled && discordPresenceConnectionFailed" class="setting indented">
      <p class="discord-failure">Can't connect to Discord. Still trying.</p>
      <button @click="restartDiscordPresence">Retry</button>
    </div>
    <YTMDSetting
      v-model="lastFMEnabled"
      type="checkbox"
      name="Last.fm scrobbling"
      :disabled="!safeStorageAvailable"
      disabled-message="This integration cannot be enabled due to safeStorage being unavailable"
      @change="stageChanged"
    />
    <div v-if="lastFMEnabled" class="setting indented">
      <div class="name-with-description">
        <p class="description">
          Signed in to Last.fm:
          <span v-if="lastFMSessionKey" class="signed-in">Yes</span>
          <span v-else class="signed-out">No</span>
        </p>
      </div>
      <button v-if="lastFMSessionKey" @click="logoutLastFM">Log out</button>
      <button v-else @click="connectLastFM">Connect</button>
    </div>
    <YTMDSetting
      v-if="lastFMEnabled"
      v-model="scrobblePercent"
      class="settings indented"
      type="range"
      name="Scrobble percent"
      description="Determines when a song is scrobbled"
      min="50"
      max="95"
      step="5"
      @change="stageChanged"
    />
  </div>
</template>

<style scoped>
.signed-in {
  color: var(--success);
}

.signed-out {
  color: var(--danger);
}

.authorized-companions-table {
  width: 100%;
  table-layout: fixed;
}

.no-authorized-companions {
  color: var(--text-muted);
  padding: 4px;
}

.empty-companion-cell {
  display: table-cell;
  padding: 1px;
  unicode-bidi: isolate;
}

.discord-failure {
  margin: 0;
  color: var(--text-faint);
}

.authorized-companions-table th {
  text-align: left;
}

.authorized-companions-table tr th {
  padding: 4px;
}

.authorized-companions-table tr td {
  padding: 4px;
}

.authorized-companions-table tbody button {
  border-radius: 4px;
  padding: 4px;
  display: flex;
  align-items: center;
  background-color: var(--bg-control);
  cursor: pointer;
  border: none;
}

.authorized-companions-table thead th {
  border-bottom: 1px solid var(--border);
}

.authorized-companions-table tr .companion {
  width: 50%;
  overflow-wrap: break-word;
}

.authorized-companions-table tr .version {
  overflow-wrap: break-word;
}

.authorized-companions-table tr .last-used {
  overflow-wrap: break-word;
}

.authorized-companions-table thead .controls {
  width: 48px;
}

.authorized-companions-table .companion .id {
  color: var(--text-faint);
  font-size: calc(14rem / var(--font-size-reference));
}
</style>
