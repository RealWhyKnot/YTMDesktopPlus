import { app } from "electron";
import path from "node:path";

type SquirrelCommand = "--squirrel-install" | "--squirrel-updated" | "--squirrel-uninstall" | "--squirrel-obsolete";

function isSquirrelCommand(value: string | undefined): value is SquirrelCommand {
  return value === "--squirrel-install" || value === "--squirrel-updated" || value === "--squirrel-uninstall" || value === "--squirrel-obsolete";
}

export type SquirrelStartupOptions = {
  platform?: NodeJS.Platform;
  argv?: readonly string[];
  execPath?: string;
  quit?: () => void;
  spawnUpdate?: (updateExe: string, args: string[], onClose: () => void) => void;
};

function defaultSpawnUpdate(updateExe: string, args: string[], onClose: () => void): void {
  const cp = process.getBuiltinModule("node:child_process");
  const child = cp.spawn(updateExe, args, { detached: true, windowsHide: true });
  child.once("close", onClose);
  child.once("error", onClose);
}

export function handleSquirrelStartup(options?: SquirrelStartupOptions): boolean {
  const platform = options?.platform ?? process.platform;
  if (platform !== "win32") return false;

  const argv = options?.argv ?? process.argv;
  const command = argv[1];
  if (!isSquirrelCommand(command)) return false;

  const quit = options?.quit ?? (() => app.quit());
  if (command === "--squirrel-obsolete") {
    quit();
    return true;
  }

  const execPath = options?.execPath ?? process.execPath;
  const target = path.basename(execPath);
  const updateExe = path.resolve(path.dirname(execPath), "..", "Update.exe");
  const flag = command === "--squirrel-uninstall" ? `--removeShortcut=${target}` : `--createShortcut=${target}`;
  const spawnUpdate = options?.spawnUpdate ?? defaultSpawnUpdate;
  spawnUpdate(updateExe, [flag], quit);
  return true;
}
