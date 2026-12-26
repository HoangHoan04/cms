import { app } from "electron";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const LINUX_DESKTOP_FILE = "cms-player.desktop";

function setLinuxAutostart(enabled: boolean): void {
  const dir = join(homedir(), ".config", "autostart");
  const file = join(dir, LINUX_DESKTOP_FILE);
  if (!enabled) {
    rmSync(file, { force: true });
    return;
  }

  mkdirSync(dir, { recursive: true });

  const entry = [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Ledio Player",
    // AppImage chạy từ thư mục tạm đổi tên mỗi lần mở, phải trỏ về chính file AppImage
    `Exec="${process.env.APPIMAGE ?? process.execPath}"`,
    "X-GNOME-Autostart-enabled=true",
    "Terminal=false",
    "NoDisplay=false",
    "",
  ].join("\n");

  writeFileSync(file, entry, "utf8");
}

export function configureAutoStart(enabled: boolean): void {
  try {
    if (process.platform === "linux") {
      setLinuxAutostart(enabled);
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
