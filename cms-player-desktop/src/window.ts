import { BrowserWindow, app, globalShortcut, powerSaveBlocker } from "electron";
import { join } from "node:path";
import { getDesktopConfig } from "./desktopConfig";
import { writeLog } from "./logger";
import { APP_ORIGIN } from "./paths";

let mainWindow: BrowserWindow | null = null;
let quitRequested = false;
let powerBlockerId: number | null = null;
let restartTimer: ReturnType<typeof setTimeout> | null = null;

export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

export function requireMainWindow(): BrowserWindow {
  if (!mainWindow) throw new Error("Cửa sổ trình phát chưa sẵn sàng");
  return mainWindow;
}

export function allowQuit() {
  quitRequested = true;
}

export function relaunchApp() {
  allowQuit();
  app.relaunch();
  app.exit(0);
}

/** Đưa nội dung lên lại sau khi tiến trình hiển thị chết hoặc treo. */
function attachWatchdog(window: BrowserWindow) {
  const reload = (reason: string) => {
    console.error(`[watchdog] Khôi phục trình phát: ${reason}`);
    if (!window.isDestroyed()) window.reload();
  };

  window.webContents.on("render-process-gone", (_event, details) =>
    reload(`tiến trình hiển thị dừng (${details.reason})`),
  );
  window.webContents.on("unresponsive", () => reload("giao diện không phản hồi"));
  window.webContents.on("did-fail-load", (_e, code, description, url) => {
    // Lỗi -3 là do chính ta huỷ điều hướng, không phải sự cố
    if (code === -3) return;
    console.error(`[watchdog] Nạp thất bại ${url}: ${description} (${code})`);
    setTimeout(() => !window.isDestroyed() && window.reload(), 5000);
  });

  window.webContents.on("did-finish-load", () =>
    writeLog("INFO", `[window] Đã nạp xong ${window.webContents.getURL()}`),
  );
}

/** Gom log của tầng web về cùng file log, vì thiết bị hiện trường không mở DevTools được. */
function forwardRendererConsole(window: BrowserWindow) {
  window.webContents.on("console-message", (...args: unknown[]) => {
    const details = args[1] as
      | { level?: string; message?: string; lineNumber?: number; sourceId?: string }
      | undefined;

    if (details && typeof details === "object" && "message" in details) {
      writeLog(
        String(details.level ?? "info").toUpperCase(),
        `[renderer] ${details.message}`,
      );
      return;
    }

    // Phiên bản Electron cũ dùng dạng (event, level, message, line, sourceId)
    writeLog("INFO", `[renderer] ${String(args[2] ?? "")}`);
  });
}

function parseDailyRestart(value: string | null): { hour: number; minute: number } | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/**
 * Khởi động lại định kỳ vào giờ vắng khách để dọn rò rỉ bộ nhớ tích tụ sau
 * nhiều ngày phát liên tục.
 */
function scheduleDailyRestart(value: string | null) {
  const target = parseDailyRestart(value);
  if (!target) return;

  const now = new Date();
  const next = new Date(now);
  next.setHours(target.hour, target.minute, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);

  restartTimer = setTimeout(() => {
    console.info("[scheduler] Khởi động lại theo lịch hằng ngày");
    relaunchApp();
  }, next.getTime() - now.getTime());
}

function registerExitShortcut() {
  // Tổ hợp hiếm gặp để người xem không vô tình thoát khỏi chế độ toàn màn hình
  globalShortcut.register("Control+Alt+Shift+Q", () => {
    allowQuit();
    app.quit();
  });
}

export function createMainWindow(): BrowserWindow {
  const config = getDesktopConfig();

  const window = new BrowserWindow({
    show: false,
    fullscreen: config.kiosk,
    kiosk: config.kiosk,
    frame: !config.kiosk,
    autoHideMenuBar: true,
    backgroundColor: "#000000",
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      devTools: config.devTools,
      // Signage phải phát được ngay khi bật máy, không có ai bấm nút play
      autoplayPolicy: "no-user-gesture-required",
      backgroundThrottling: false,
    },
  });

  window.setMenuBarVisibility(false);

  window.once("ready-to-show", () => {
    window.show();
    if (config.kiosk) window.focus();
  });

  window.webContents.on("dom-ready", () => {
    if (config.hideCursor) {
      void window.webContents.insertCSS(
        "*, *::before, *::after { cursor: none !important; }",
      );
    }
  });

  // Nội dung HTML5 không được phép mở cửa sổ mới hay điều hướng ra ngoài
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(APP_ORIGIN)) event.preventDefault();
  });

  window.on("close", (event) => {
    if (!quitRequested && config.kiosk) {
      event.preventDefault();
      window.focus();
    }
  });

  attachWatchdog(window);
  forwardRendererConsole(window);
  scheduleDailyRestart(config.dailyRestartAt);

  if (config.allowExitShortcut) registerExitShortcut();

  powerBlockerId = powerSaveBlocker.start("prevent-display-sleep");

  void window.loadURL(`${APP_ORIGIN}/index.html`);

  mainWindow = window;
  return window;
}

export function disposeWindowResources() {
  if (restartTimer) clearTimeout(restartTimer);
  if (powerBlockerId != null && powerSaveBlocker.isStarted(powerBlockerId)) {
    powerSaveBlocker.stop(powerBlockerId);
  }
  globalShortcut.unregisterAll();
}
