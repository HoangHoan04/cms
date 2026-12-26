import { BrowserWindow, app, globalShortcut, powerSaveBlocker } from "electron";
import { join } from "node:path";
import { getDesktopConfig } from "./desktopConfig";
import { writeLog } from "./logger";
import { APP_ORIGIN, getWebDir } from "./paths";

const APP_BACKGROUND = "#0d0f12";
/** Cao bằng thanh tiêu đề do cms-player vẽ (.titlebar) */
const TITLE_BAR_HEIGHT = 36;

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

function attachWatchdog(window: BrowserWindow) {
  const reload = (reason: string) => {
    console.error(`[watchdog] Khôi phục trình phát: ${reason}`);
    if (!window.isDestroyed()) window.reload();
  };

  window.webContents.on("render-process-gone", (_event, details) =>
    reload(`tiến trình hiển thị dừng (${details.reason})`),
  );
  window.webContents.on("unresponsive", () =>
    reload("giao diện không phản hồi"),
  );
  window.webContents.on("did-fail-load", (_e, code, description, url) => {
    if (code === -3) return;
    console.error(`[watchdog] Nạp thất bại ${url}: ${description} (${code})`);
    setTimeout(() => !window.isDestroyed() && window.reload(), 5000);
  });

  window.webContents.on("did-finish-load", () =>
    writeLog("INFO", `[window] Đã nạp xong ${window.webContents.getURL()}`),
  );
}

function forwardRendererConsole(window: BrowserWindow) {
  window.webContents.on("console-message", (...args: unknown[]) => {
    const details = args[1] as
      | {
          level?: string;
          message?: string;
          lineNumber?: number;
          sourceId?: string;
        }
      | undefined;

    if (details && typeof details === "object" && "message" in details) {
      writeLog(
        String(details.level ?? "info").toUpperCase(),
        `[renderer] ${details.message}`,
      );
      return;
    }

    writeLog("INFO", `[renderer] ${String(args[2] ?? "")}`);
  });
}

function parseDailyRestart(
  value: string | null,
): { hour: number; minute: number } | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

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

export function toggleFullscreen() {
  const window = requireMainWindow();
  // Không dùng isKiosk(): trên Linux hàm này trả về true cả khi chỉ đang toàn màn hình
  if (!getDesktopConfig().kiosk) window.setFullScreen(!window.isFullScreen());
}

function registerExitShortcut() {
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
    ...(config.kiosk
      ? { frame: false }
      : {
          width: 1280,
          height: 720 + TITLE_BAR_HEIGHT,
          minWidth: 800,
          minHeight: 480,
          titleBarStyle: "hidden" as const,
          titleBarOverlay: {
            color: "#15181c",
            symbolColor: "#b9c0ca",
            height: TITLE_BAR_HEIGHT,
          },
        }),
    title: "Ledio Player",
    icon: join(getWebDir(), "icon-192.png"),
    autoHideMenuBar: true,
    backgroundColor: APP_BACKGROUND,
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      devTools: config.devTools,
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
        // Trang cài đặt và trang có nút bấm đặt data-cursor để hiện lại con trỏ
        'html:not([data-cursor="visible"]), html:not([data-cursor="visible"]) * { cursor: none !important; }',
      );
    }
  });

  window.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.key !== "F11") return;
    event.preventDefault();
    toggleFullscreen();
  });

  // Thanh tiêu đề do trang web vẽ, vào toàn màn hình thì giấu đi
  let hideTitleBar: Promise<string> | null = null;
  window.on("enter-full-screen", () => {
    hideTitleBar ??= window.webContents.insertCSS(
      ".titlebar { display: none !important; }",
    );
  });
  window.on("leave-full-screen", () => {
    void hideTitleBar?.then((key) => window.webContents.removeInsertedCSS(key));
    hideTitleBar = null;
  });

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
