import { app } from "electron";
import { join } from "node:path";

export const APP_SCHEME = "app";
export const APP_HOST = "player";
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
export const MEDIA_SCHEME = "cms-media";
export const MEDIA_HOST = "local";

export function getWebDir(): string {
  return join(app.getAppPath(), "web");
}

export function getMediaDir(): string {
  return join(app.getPath("userData"), "media");
}

/**
 * Bản ghi đè nằm ngoài gói cài đặt để kỹ thuật viên sửa được URL server mà
 * không cần build lại app.
 */
export function getRuntimeConfigOverridePath(): string {
  return join(app.getPath("userData"), "runtime-config.json");
}

export function getDesktopConfigPath(): string {
  return join(app.getPath("userData"), "desktop-config.json");
}

export function getLogPath(): string {
  return join(app.getPath("userData"), "player.log");
}
