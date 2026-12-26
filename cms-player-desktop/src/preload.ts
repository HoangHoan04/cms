import { contextBridge, ipcRenderer } from "electron";
import { IPC } from "./ipcChannels";

interface MediaRef {
  id: string;
  url: string;
  checksum: string;
}

const bridge = {
  kind: "electron" as const,
  appVersion: ipcRenderer.sendSync(IPC.getAppVersionSync) as string,
  installId: ipcRenderer.sendSync(IPC.getInstallIdSync) as string,
  osType: process.platform === "win32" ? "WINDOWS" : "LINUX",

  getDeviceInfo: () => ipcRenderer.invoke(IPC.getDeviceInfo),
  getMetrics: () => ipcRenderer.invoke(IPC.getMetrics),

  lookupMedia: (media: MediaRef) => ipcRenderer.invoke(IPC.lookupMedia, media),
  downloadMedia: (media: MediaRef) =>
    ipcRenderer.invoke(IPC.downloadMedia, media),
  clearMediaCache: () => ipcRenderer.invoke(IPC.clearMediaCache),
  invalidateMedia: (mediaId: string) =>
    ipcRenderer.invoke(IPC.invalidateMedia, mediaId),

  screenshot: () => ipcRenderer.invoke(IPC.screenshot),
  reboot: () => ipcRenderer.invoke(IPC.reboot),
  setSystemVolume: (percent: number) =>
    ipcRenderer.invoke(IPC.setSystemVolume, percent),
  setPower: (on: boolean) => ipcRenderer.invoke(IPC.setPower, on),
  applyUpdate: (payload: unknown) =>
    ipcRenderer.invoke(IPC.applyUpdate, payload),
  restartApp: () => ipcRenderer.invoke(IPC.restartApp),

  setApiBaseUrl: (url: string) => ipcRenderer.invoke(IPC.setApiBaseUrl, url),
  saveRuntimeConfig: (payload: { apiBaseUrl: string; deviceName?: string }) =>
    ipcRenderer.invoke(IPC.saveRuntimeConfig, payload),

  getDesktopSettings: () => ipcRenderer.invoke(IPC.getDesktopSettings),
  saveDesktopSettings: (settings: unknown) =>
    ipcRenderer.invoke(IPC.saveDesktopSettings, settings),
  toggleFullscreen: () => ipcRenderer.invoke(IPC.toggleFullscreen),
  onUpdateProgress: (listener: (progress: unknown) => void) => {
    const handler = (_event: unknown, progress: unknown) => listener(progress);
    ipcRenderer.on(IPC.updateProgress, handler);
    return () => {
      ipcRenderer.off(IPC.updateProgress, handler);
    };
  },
};

contextBridge.exposeInMainWorld("cmsNative", bridge);
