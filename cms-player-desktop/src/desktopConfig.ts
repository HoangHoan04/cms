import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { getDesktopConfigPath } from "./paths";

export interface DesktopConfig {
  kiosk: boolean;
  hideCursor: boolean;
  allowExitShortcut: boolean;
  autoStart: boolean;
  dailyRestartAt: string | null;
  devTools: boolean;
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

/** Các mục người lắp đặt sửa được trong trang cài đặt của trình phát */
export type DesktopSettings = Omit<DesktopConfig, "devTools">;

function readConfigFile(): Partial<DesktopConfig> {
  try {
    const raw = readFileSync(getDesktopConfigPath(), "utf8").replace(
      /^\uFEFF/,
      "",
    );
    return JSON.parse(raw) as Partial<DesktopConfig>;
  } catch {
    //! Không có file cấu hình là trường hợp bình thường của bản cài mới
    return {};
  }
}

let cached: DesktopConfig | null = null;

export function getDesktopConfig(): DesktopConfig {
  if (cached) return cached;

  cached = { ...defaults, ...readConfigFile(), ...readCommandLineOverrides() };
  return cached;
}

/** Ghi xuống file, có hiệu lực từ lần mở ứng dụng tiếp theo */
export async function saveDesktopSettings(
  settings: DesktopSettings,
): Promise<void> {
  const { dailyRestartAt } = settings;
  const next: Partial<DesktopConfig> = {
    ...readConfigFile(),
    kiosk: !!settings.kiosk,
    hideCursor: !!settings.hideCursor,
    allowExitShortcut: !!settings.allowExitShortcut,
    autoStart: !!settings.autoStart,
    allowSystemPower: !!settings.allowSystemPower,
    dailyRestartAt:
      dailyRestartAt && /^\d{1,2}:\d{2}$/.test(dailyRestartAt)
        ? dailyRestartAt
        : null,
  };
  await writeFile(
    getDesktopConfigPath(),
    `${JSON.stringify(next, null, 2)}\n`,
    "utf8",
  );
}
