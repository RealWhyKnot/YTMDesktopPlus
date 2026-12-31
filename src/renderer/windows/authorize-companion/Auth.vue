<script setup lang="ts">
import type { AppWindow } from "../../app-window";
declare const window: AppWindow;
defineOptions({ name: "CompanionAuthorization" });
import { onBeforeMount, ref } from "vue";

const appName = ref("");
const code = ref("");

function denyCompanion() {
  window.ytmd.sendResult(false);
}

function allowCompanion() {
  window.ytmd.sendResult(true);
}

onBeforeMount(async () => {
  const [name, authCode] = await Promise.all([window.ytmd.getAppName(), window.ytmd.getCode()]);
  appName.value = name;
  code.value = authCode;
});
</script>

<template>
  <div class="container-wrapper">
    <div class="container">
      <h1 class="title">Companion Authorization Request</h1>
      <p class="subtitle">
        <b>{{ appName }}</b> would like to control YTMDesktop+
      </p>
      <p class="code-confirm">
        Please ensure the code below matches what <b>{{ appName }}</b> is showing
      </p>
      <p class="code">{{ code }}</p>
      <div class="buttons">
        <button class="deny" @click="denyCompanion">Deny</button>
        <button class="allow" @click="allowCompanion">Allow</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container-wrapper {
  width: 100%;
  height: calc(100% - var(--titlebar-height));
  background-color: var(--bg);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
}

.container {
  padding: 8%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
}

.title,
.subtitle,
.code-confirm,
.code {
  margin: unset;
  text-align: center;
}

.title {
  margin-bottom: 16px;
  font-size: calc(36rem / var(--font-size-reference));
}

.subtitle {
  font-weight: normal;
  font-size: calc(20rem / var(--font-size-reference));
}

.code-confirm {
  margin-top: 32px;
  font-size: calc(20rem / var(--font-size-reference));
}

.code {
  margin-top: 16px;
  font-size: calc(36rem / var(--font-size-reference));
  color: var(--accent);
}

.buttons {
  margin-top: 48px;
}

.allow,
.deny {
  background: unset;
  border: 1px solid var(--border);
  padding: 16px 32px;
  margin-right: 32px;
  border-radius: 4px;
  cursor: pointer;
}

.allow:hover {
  background-color: var(--bg-control);
}

.deny {
  background-color: var(--danger);
}

.deny:hover {
  background-color: var(--danger-hover);
}
</style>
