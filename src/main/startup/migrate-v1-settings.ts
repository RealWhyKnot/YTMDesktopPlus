import { isRecord } from "~shared/unknown";
import { app, dialog } from "electron";

import path from "path";

import fs from "fs/promises";

import type { MainContext } from "../index";

export async function migrateV1Settings(context: MainContext): Promise<void> {
  const firstRunPath = path.join(app.getPath("userData"), ".first-run");
  let isFirstRun = false;
  try {
    await fs.access(firstRunPath, fs.constants.F_OK);
  } catch {
    isFirstRun = true;
  }
  if (isFirstRun) {
    const firstRunTouch = await fs.open(firstRunPath, "a");
    await firstRunTouch.close();

    const v1ConfigPath = path.join(app.getPath("userData"), "..", "youtube-music-desktop-app", "config.json");
    try {
      const v1Config: unknown = JSON.parse(await fs.readFile(v1ConfigPath, { encoding: "utf-8" }));
      if (!isRecord(v1Config)) throw new Error("Invalid v1 settings file");
      const migrateDialog = await dialog.showMessageBox({
        type: "question",
        message: "Would you like to migrate your settings?",
        detail:
          "A configuration file for YouTube Music Desktop App v1 was found. Your settings can be migrated.\n\nWARNING: Not all settings will be migrated as they may no longer be available in this version.",
        buttons: ["No", "Migrate Settings"],
      });

      if (migrateDialog.response === 1) {
        const updates = new Map<string, unknown>();

        if (typeof v1Config["settings-companion-server"] === "boolean") {
          updates.set("integrations.companionServerEnabled", v1Config["settings-companion-server"]);
          updates.set("integrations.companionServerLANEnabled", v1Config["settings-companion-server"]);
        }

        if (typeof v1Config["settings-continue-where-left-of"] === "boolean") {
          updates.set("playback.continueWhereYouLeftOff", v1Config["settings-continue-where-left-of"]);
        }

        if (typeof v1Config["settings-custom-css-page"] === "boolean") {
          if (v1Config["settings-custom-css-page"]) {
            const v1CustomCSSPath = path.join(app.getPath("userData"), "..", "youtube-music-desktop-app", "custom", "css", "page.css");
            const copyPath = path.join(app.getPath("userData"), "custom_css.css");
            await fs.copyFile(v1CustomCSSPath, copyPath);

            updates.set("appearance.customCSSPath", copyPath);
            updates.set("appearance.customCSSEnabled", true);
          }
        }

        if (typeof v1Config["settings-decibel-volume"] === "boolean") {
          updates.set("playback.ratioVolume", v1Config["settings-decibel-volume"]);
        }

        if (typeof v1Config["settings-discord-rich-presence"] === "boolean") {
          updates.set("integrations.discordPresenceEnabled", v1Config["settings-discord-rich-presence"]);
        }

        if (typeof v1Config["settings-page-zoom"] === "number") {
          updates.set("appearance.zoom", v1Config["settings-page-zoom"]);
        }

        if (typeof v1Config["settings-keep-background"] === "boolean") {
          updates.set("general.hideToTrayOnClose", v1Config["settings-keep-background"]);
        }

        if (typeof v1Config["settings-show-notifications"] === "boolean") {
          updates.set("general.showNotificationOnSongChange", v1Config["settings-show-notifications"]);
        }

        if (typeof v1Config["settings-start-minimized"] === "boolean") {
          updates.set("general.startMinimized", v1Config["settings-start-minimized"]);
        }

        if (typeof v1Config["settings-start-on-boot"] === "boolean") {
          updates.set("general.startOnBoot", v1Config["settings-start-on-boot"]);
        }

        if (typeof v1Config["settings-surround-sound"] === "boolean") {
          updates.set("playback.enableSpeakerFill", v1Config["settings-surround-sound"]);
        }

        if (isRecord(v1Config["settings-accelerators"])) {
          const accelerators = v1Config["settings-accelerators"];
          const mappings: readonly [string, string][] = [
            ["media-play-pause", "shortcuts.playPause"],
            ["media-track-next", "shortcuts.next"],
            ["media-track-previous", "shortcuts.previous"],
            ["media-track-like", "shortcuts.thumbsUp"],
            ["media-track-dislike", "shortcuts.thumbsDown"],
            ["media-volume-up", "shortcuts.volumeUp"],
            ["media-volume-down", "shortcuts.volumeDown"],
          ];
          for (const [sourceKey, targetKey] of mappings) {
            const accelerator = accelerators[sourceKey];
            if (typeof accelerator === "string" && accelerator.toLowerCase() !== "disabled") {
              updates.set(targetKey, accelerator);
            }
          }
        }

        let hasLegacyLastFm = false;
        if (isRecord(v1Config["last-fm-login"])) {
          const isUsernameEmpty = typeof v1Config["last-fm-login"].username !== "string" || v1Config["last-fm-login"].username.trim() === "";
          const isPasswordEmpty = typeof v1Config["last-fm-login"].password !== "string" || v1Config["last-fm-login"].password.trim() === "";
          if (!isUsernameEmpty && !isPasswordEmpty) {
            updates.set("integrations.lastFMEnabled", true);
            hasLegacyLastFm = true;
          }
        }

        if (updates.size > 0) context.store.set(Object.fromEntries(updates));

        if (hasLegacyLastFm) {
          await dialog.showMessageBox({
            type: "info",
            message: "Last.fm",
            detail: "Last.fm configuration was found and has NOT been migrated. Re-authentication is required.",
          });
        }

        await dialog.showMessageBox({
          type: "info",
          message: "Settings migrated.",
          detail: "Your settings have been migrated.",
        });
      }
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
        console.warn("migrate-v1-settings: operation failed", error);
      }
    }
  }
}
