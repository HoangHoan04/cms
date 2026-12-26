import { app, ipcMain } from "electron";
import {
  getDesktopConfig,
  saveDesktopSettings,
  type DesktopSettings,
} from "./desktopConfig";
import { collectDeviceInfo, collectMetrics } from "./deviceInfo";
import { getOrCreateInstallId } from "./installId";
import { IPC } from "./ipcChannels";
import {
  clearMediaCache,
  downloadMedia,
  invalidateMedia,
  lookupMedia,
  type MediaRef,
} from "./mediaCache";
import { saveRuntimeConfigFile } from "./runtimeConfigFile";
import { powerOff, powerOn, reboot, setSystemVolume } from "./systemActions";
import { applyUpdate, setApiBaseUrl, type UpdatePayload } from "./updater";
import {
  allowQuit,
  relaunchApp,
  requireMainWindow,
  toggleFullscreen,
} from "./window";

async function capturePage(): Promise<string> {
  const image = await requireMainWindow().webContents.capturePage();
  if (image.isEmpty()) throw new Error("Ảnh chụp màn hình rỗng");
  const size = image.getSize();
  const maxEdge = 1280;
  const scale = Math.min(1, maxEdge / Math.max(size.width, size.height));
  const resized =
    scale < 1
      ? image.resize({
          width: Math.max(1, Math.round(size.width * scale)),
          height: Math.max(1, Math.round(size.height * scale)),
        })
      : image;
  return `data:image/jpeg;base64,${resized.toJPEG(60).toString("base64")}`;
}

export function registerIpcHandlers() {
  ipcMain.on(IPC.getAppVersionSync, (event) => {
    event.returnValue = app.getVersion();
  });

  ipcMain.on(IPC.getInstallIdSync, (event) => {
    event.returnValue = getOrCreateInstallId();
  });

  ipcMain.handle(IPC.getDeviceInfo, () => collectDeviceInfo());
  ipcMain.handle(IPC.getMetrics, () => collectMetrics());

  ipcMain.handle(IPC.lookupMedia, (_event, media: MediaRef) =>
    lookupMedia(media),
  );
  ipcMain.handle(IPC.downloadMedia, (_event, media: MediaRef) =>
    downloadMedia(media),
  );
  ipcMain.handle(IPC.clearMediaCache, () => clearMediaCache());
  ipcMain.handle(IPC.invalidateMedia, (_event, mediaId: string) =>
    invalidateMedia(mediaId),
  );

  ipcMain.handle(IPC.screenshot, () => capturePage());

  ipcMain.handle(IPC.reboot, async () => {
    allowQuit();
    await reboot();
  });

  ipcMain.handle(IPC.setSystemVolume, (_event, percent: number) =>
    setSystemVolume(percent),
  );

  ipcMain.handle(IPC.setPower, async (_event, on: boolean) => {
    if (on) return powerOn();
    allowQuit();
    await powerOff();
  });

  ipcMain.handle(IPC.applyUpdate, (_event, payload: UpdatePayload) =>
    applyUpdate(payload),
  );

  ipcMain.handle(IPC.restartApp, () => {
    relaunchApp();
  });

  ipcMain.handle(IPC.setApiBaseUrl, (_event, url: string) => {
    setApiBaseUrl(url);
  });

  ipcMain.handle(
    IPC.saveRuntimeConfig,
    (_event, payload: { apiBaseUrl: string; deviceName?: string }) =>
      saveRuntimeConfigFile(payload),
  );

  ipcMain.handle(IPC.getDesktopSettings, (): DesktopSettings => {
    const { devTools: _devTools, ...settings } = getDesktopConfig();
    return settings;
  });
  ipcMain.handle(IPC.saveDesktopSettings, (_event, settings: DesktopSettings) =>
    saveDesktopSettings(settings),
  );
  ipcMain.handle(IPC.toggleFullscreen, () => toggleFullscreen());
}
