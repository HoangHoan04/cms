import { app } from "electron";
import { join } from "node:path";
import { configureAutoStart } from "./autostart";
import { getDesktopConfig } from "./desktopConfig";
import { registerIpcHandlers } from "./ipc";
import { installConsoleBridge, writeLog } from "./logger";
import { registerPrivilegedSchemes, registerProtocolHandlers } from "./protocols";
import {
  allowQuit,
  createMainWindow,
  disposeWindowResources,
  getMainWindow,
} from "./window";

// Mặc định Electron dùng %AppData% (Roaming) — có thể sync/copy sang máy khác.
if (process.platform === "win32") {
  app.setPath(
    "userData",
    join(process.env.LOCALAPPDATA ?? app.getPath("appData"), "CMS Player"),
  );
}

registerPrivilegedSchemes();

// Hai bản chạy song song sẽ tranh nhau cache media và cùng gửi heartbeat trùng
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

  // Box giá rẻ thường không có GPU đủ tốt cho hợp thành, nhưng vẫn giải mã video được
  app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
  app.commandLine.appendSwitch("disable-features", "HardwareMediaKeyHandling");

  app.whenReady().then(() => {
    const config = getDesktopConfig();

    installConsoleBridge();
    writeLog(
      "INFO",
      `[main] CMS Player ${app.getVersion()} khởi động (kiosk=${config.kiosk})`,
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
