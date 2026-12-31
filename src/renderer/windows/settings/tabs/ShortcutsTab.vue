<script setup lang="ts">
import { computed } from "vue";
import KeybindInput from "../../../components/KeybindInput.vue";
import UiIcon from "../../../components/UiIcon.vue";
import { useStagedSettings } from "../use-staged-settings";
import { useSettingsShell } from "../context";

const staged = useStagedSettings();
const shell = useSettingsShell();
const stageChanged = staged.stageChanged;

const rows = [
  { key: "shortcuts.playPause", label: "Play/pause", failed: shell.shortcutRegisterFailed.playPause },
  { key: "shortcuts.next", label: "Next", failed: shell.shortcutRegisterFailed.next },
  { key: "shortcuts.previous", label: "Previous", failed: shell.shortcutRegisterFailed.previous },
  { key: "shortcuts.thumbsUp", label: "Thumbs up", failed: shell.shortcutRegisterFailed.thumbsUp },
  { key: "shortcuts.thumbsDown", label: "Thumbs down", failed: shell.shortcutRegisterFailed.thumbsDown },
  { key: "shortcuts.volumeUp", label: "Increase volume", failed: shell.shortcutRegisterFailed.volumeUp },
  { key: "shortcuts.volumeDown", label: "Decrease volume", failed: shell.shortcutRegisterFailed.volumeDown },
] as const;

const duplicateMessages = computed(() => {
  const byBinding = new Map<string, { key: string; label: string }[]>();
  for (const row of rows) {
    const raw = staged.getRef(row.key).value;
    if (typeof raw !== "string" || raw === "") continue;
    const group = byBinding.get(raw);
    if (group) group.push({ key: row.key, label: row.label });
    else byBinding.set(raw, [{ key: row.key, label: row.label }]);
  }
  const messages = new Map<string, string>();
  for (const row of rows) {
    const raw = staged.getRef(row.key).value;
    const group = typeof raw === "string" && raw !== "" ? byBinding.get(raw) : undefined;
    if (!group || group.length < 2) continue;
    const others = group.filter((entry) => entry.key !== row.key).map((entry) => entry.label);
    const names = others.length === 1 ? others[0] : `${others.slice(0, -1).join(", ")} and ${others[others.length - 1]}`;
    messages.set(row.key, `Same shortcut as ${names}`);
  }
  return messages;
});
</script>

<template>
  <div class="shortcuts-tab">
    <div v-for="row in rows" :key="row.key" class="shortcut-row">
      <div class="setting">
        <p class="shortcut-title">{{ row.label }}<UiIcon v-if="row.failed.value" class="register-error" name="error" /></p>
        <KeybindInput v-model="staged.modelText(row.key).value" :label="row.label" @change="stageChanged" />
      </div>
      <p v-if="row.failed.value" class="shortcut-message register-error-text">Couldn't register this shortcut. Another app might be using it.</p>
      <p v-if="duplicateMessages.get(row.key)" class="shortcut-message duplicate">{{ duplicateMessages.get(row.key) }}</p>
    </div>
  </div>
</template>

<style scoped>
.shortcut-title {
  display: flex;
  justify-content: center;
  align-items: center;
}

.shortcut-title .register-error {
  margin-left: 4px;
  color: var(--accent);
}

.shortcut-message {
  margin: 0 0 var(--space-sm) 0;
  color: var(--text-muted);
  font-size: calc(14rem / var(--font-size-reference));
  overflow-wrap: anywhere;
}

.shortcut-message.register-error-text {
  color: var(--accent);
}
</style>
