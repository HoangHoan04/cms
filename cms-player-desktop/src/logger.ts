import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { getLogPath } from "./paths";

const MAX_LOG_BYTES = 5 * 1024 * 1024;

let ready = false;

function ensureLogFile() {
  if (ready) return;
  mkdirSync(dirname(getLogPath()), { recursive: true });
  ready = true;
}

/** Giữ lại đúng một bản trước đó, tránh log ăn hết ổ của box dung lượng nhỏ. */
function rotateIfNeeded() {
  try {
    if (statSync(getLogPath()).size > MAX_LOG_BYTES) {
      renameSync(getLogPath(), `${getLogPath()}.1`);
    }
  } catch {
    // Chưa có file log thì không cần xoay vòng
  }
}

export function writeLog(level: string, message: string) {
  const line = `${new Date().toISOString()} [${level}] ${message}\n`;
  process.stdout.write(line);

  try {
    ensureLogFile();
    rotateIfNeeded();
    appendFileSync(getLogPath(), line, "utf8");
  } catch {
    // Không ghi được log thì cũng không được làm sập trình phát
  }
}

/**
 * Thiết bị ngoài hiện trường không mở được DevTools, nên toàn bộ log của tầng
 * web phải được gom về cùng file log với tiến trình chính.
 */
export function installConsoleBridge() {
  const levels = ["log", "info", "warn", "error"] as const;

  for (const level of levels) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      writeLog(
        level.toUpperCase(),
        args
          .map((a) => (typeof a === "string" ? a : safeStringify(a)))
          .join(" "),
      );
    };
  }
}

function safeStringify(value: unknown): string {
  try {
    if (value instanceof Error) return `${value.name}: ${value.message}`;
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
