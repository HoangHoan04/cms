import { app } from "electron";
import { join } from "node:path";
import { configureAutoStart } from "./autostart";
import { getDesktopConfig } from "./desktopConfig";
import { registerIpcHandlers } from "./ipc";
import { installConsoleBridge, writeLog } from "./logger";
import {
  registerPrivilegedSchemes,
  registerProtocolHandlers,
} from "./protocols";
import {
  allowQuit,
  createMainWindow,
  disposeWindowResources,
  getMainWindow,
} from "./window";

// Giữ tên thư mục cũ để máy đã cài bản trước không mất ghép nối và media đã tải
const DATA_DIR = "CMS Player";
const dataRoot =
  (process.platform === "win32" && process.env.LOCALAPPDATA) ||
  app.getPath("appData");
app.setPath("userData", join(dataRoot, DATA_DIR));

registerPrivilegedSchemes();

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  allowQuit();
  app.quit();
} else {
  app.on("second-instance", () => {
    const window = getMainWindow();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
  app.commandLine.appendSwitch("disable-features", "HardwareMediaKeyHandling");

  app.whenReady().then(() => {
    const config = getDesktopConfig();

    installConsoleBridge();
    writeLog(
      "INFO",
      `[main] Ledio Player ${app.getVersion()} khởi động (kiosk=${config.kiosk})`,
    );

    registerProtocolHandlers();
    registerIpcHandlers();
    configureAutoStart(config.autoStart);
    createMainWindow();
  });

  app.on("window-all-closed", () => {
    disposeWindowResources();
    app.quit();
  });

  app.on("will-quit", disposeWindowResources);
}
