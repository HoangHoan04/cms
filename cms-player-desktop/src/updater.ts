import { app } from "electron";
import { autoUpdater } from "electron-updater";
import { allowQuit } from "./window";

export interface UpdatePayload {
  version?: string;
  url?: string;
  sha512?: string;
  mandatory?: boolean;
}

let apiBaseUrl: string | null = null;
let configured = false;
let updating = false;

/** Renderer là nơi biết URL server thật sau khi đọc runtime config. */
export function setApiBaseUrl(url: string) {
  if (url && url !== apiBaseUrl) {
    apiBaseUrl = url.replace(/\/+$/, "");
    configured = false;
  }
}

function platformSegment(): string {
  return process.platform === "win32" ? "windows" : "linux";
}

function configureFeed() {
  if (configured) return;
  if (!apiBaseUrl) {
    throw new Error("Chưa biết địa chỉ server để tải bản cập nhật");
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = console;

  autoUpdater.setFeedURL({
    provider: "generic",
    url: `${apiBaseUrl}/player/app-update/${platformSegment()}`,
    useMultipleRangeRequest: false,
  });

  autoUpdater.removeAllListeners();

  autoUpdater.on("error", (err) => {
    updating = false;
    console.error("[update] Lỗi cập nhật:", err);
  });

  autoUpdater.on("update-not-available", () => {
    updating = false;
  });

  autoUpdater.on("download-progress", (progress) => {
    console.info(`[update] Đã tải ${Math.round(progress.percent)}%`);
  });

  autoUpdater.on("update-downloaded", (info) => {
    console.info(`[update] Đã tải xong ${info.version}, đang cài đặt`);
    // Cửa sổ kiosk chặn sự kiện đóng, phải mở khoá trước khi trình cài chạy
    allowQuit();
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
  });

  configured = true;
}

export async function applyUpdate(payload: UpdatePayload = {}): Promise<void> {
  if (!app.isPackaged) {
    throw new Error("Chỉ cập nhật được ở bản đã đóng gói, không chạy ở chế độ dev");
  }
  if (updating) return;

  configureFeed();
  updating = true;

  try {
    const result = await autoUpdater.checkForUpdates();
    if (!result?.updateInfo) {
      updating = false;
      throw new Error("Máy chủ không trả về thông tin bản cập nhật");
    }
    console.info(
      `[update] Máy chủ báo phiên bản ${result.updateInfo.version}` +
        (payload.version ? ` (lệnh yêu cầu ${payload.version})` : ""),
    );
  } catch (err) {
    updating = false;
    throw err;
  }
}
