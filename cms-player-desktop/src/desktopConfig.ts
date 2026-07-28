import { readFileSync } from "node:fs";
import { getDesktopConfigPath } from "./paths";

export interface DesktopConfig {
  kiosk: boolean;
  hideCursor: boolean;
  /** Cho phép thoát bằng tổ hợp phím kỹ thuật. Tắt hẳn nếu muốn khoá cứng. */
  allowExitShortcut: boolean;
  autoStart: boolean;
  /** Giờ khởi động lại hằng ngày dạng "HH:mm", để trống thì không restart. */
  dailyRestartAt: string | null;
  /** Bật DevTools để chẩn đoán tại hiện trường. */
  devTools: boolean;
  /**
   * Cho phép lệnh REBOOT / POWER_OFF gọi shutdown của hệ điều hành.
   * Bản chạy bằng `npm start` mặc định tắt để không reset máy khi thử nghiệm.
   */
  allowSystemPower: boolean;
}

const defaults: DesktopConfig = {
  kiosk: true,
  hideCursor: true,
  allowExitShortcut: true,
  autoStart: true,
  dailyRestartAt: "04:00",
  devTools: false,
  allowSystemPower: true,
};

/** Cờ dòng lệnh để kỹ thuật viên thoát chế độ kiosk khi cần chẩn đoán tại chỗ. */
function readCommandLineOverrides(): Partial<DesktopConfig> {
  const overrides: Partial<DesktopConfig> = {};
  const args = process.argv.slice(1);

  if (args.includes("--no-kiosk")) {
    overrides.kiosk = false;
    overrides.hideCursor = false;
  }
  if (args.includes("--devtools")) overrides.devTools = true;
  if (args.includes("--no-autostart")) overrides.autoStart = false;
  if (args.includes("--no-reboot")) overrides.allowSystemPower = false;
  if (args.includes("--allow-reboot")) overrides.allowSystemPower = true;

  return overrides;
}

let cached: DesktopConfig | null = null;

export function getDesktopConfig(): DesktopConfig {
  if (cached) return cached;

  let fromFile: Partial<DesktopConfig> = {};
  try {
    // Notepad trên Windows lưu kèm BOM, JSON.parse sẽ chết nếu không bỏ đi
    const raw = readFileSync(getDesktopConfigPath(), "utf8").replace(/^\uFEFF/, "");
    fromFile = JSON.parse(raw) as Partial<DesktopConfig>;
  } catch {
    // Không có file cấu hình là trường hợp bình thường của bản cài mới
  }

  cached = { ...defaults, ...fromFile, ...readCommandLineOverrides() };
  return cached;
}
