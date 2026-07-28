import { app } from "electron";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FILE_NAME = "install-id.json";

/** Mỗi lần cài trên một máy có ID riêng — credentials chỉ hợp lệ trên máy đó. */
export function getOrCreateInstallId(): string {
  const path = join(app.getPath("userData"), FILE_NAME);
  try {
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as { installId?: string };
    if (parsed.installId) return parsed.installId;
  } catch {
    // Chưa có file — tạo mới ở lần chạy đầu trên máy này
  }

  const installId = randomUUID();
  writeFileSync(path, `${JSON.stringify({ installId }, null, 2)}\n`, "utf8");
  return installId;
}
