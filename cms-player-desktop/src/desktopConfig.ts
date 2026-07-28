import { readFileSync } from "node:fs";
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

let cached: DesktopConfig | null = null;

export function getDesktopConfig(): DesktopConfig {
  if (cached) return cached;

  let fromFile: Partial<DesktopConfig> = {};
  try {
    const raw = readFileSync(getDesktopConfigPath(), "utf8").replace(
      /^\uFEFF/,
      "",
    );
    fromFile = JSON.parse(raw) as Partial<DesktopConfig>;
  } catch {
    //! Không có file cấu hình là trường hợp bình thường của bản cài mới
  }

  cached = { ...defaults, ...fromFile, ...readCommandLineOverrides() };
  return cached;
}
