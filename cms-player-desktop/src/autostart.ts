import { app } from "electron";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const LINUX_DESKTOP_FILE = "cms-player.desktop";

function enableLinuxAutostart(): void {
  const dir = join(homedir(), ".config", "autostart");
  mkdirSync(dir, { recursive: true });

  const entry = [
    "[Desktop Entry]",
    "Type=Application",
    "Name=CMS Player",
    `Exec=${process.execPath}`,
    "X-GNOME-Autostart-enabled=true",
    "Terminal=false",
    "NoDisplay=false",
    "",
  ].join("\n");

  writeFileSync(join(dir, LINUX_DESKTOP_FILE), entry, "utf8");
}

/**
 * Màn hình quảng cáo phải tự lên nội dung sau khi mất điện, không ai bấm chuột
 * tại chỗ. Đăng ký ở phiên đăng nhập nên máy cần bật tự đăng nhập kèm theo.
 */
export function configureAutoStart(enabled: boolean): void {
  try {
    if (process.platform === "linux") {
      if (enabled) enableLinuxAutostart();
      return;
    }

    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: [],
    });
  } catch (err) {
    console.error("[autostart] Không cấu hình được khởi động cùng máy:", err);
  }
}
