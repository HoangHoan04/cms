import { writeFile } from "node:fs/promises";
import { getRuntimeConfigOverridePath } from "./paths";

export interface RuntimeConfigPayload {
  apiBaseUrl: string;
  deviceLabel?: string;
  settingsPin?: string;
}

/** Đảm bảo URL luôn kết thúc bằng /api, không bao giờ lưu URL thô vào file */
function normalizeApiUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;
  if (/\/api$/i.test(trimmed)) return trimmed;
  return `${trimmed}/api`;
}

export async function saveRuntimeConfigFile(
  payload: RuntimeConfigPayload,
): Promise<void> {
  const path = getRuntimeConfigOverridePath();
  const body = {
    apiBaseUrl: normalizeApiUrl(payload.apiBaseUrl),
    ...(payload.deviceLabel ? { deviceLabel: payload.deviceLabel } : {}),
    ...(payload.settingsPin ? { settingsPin: payload.settingsPin } : {}),
  };
  await writeFile(path, `${JSON.stringify(body, null, 2)}\n`, "utf8");
}
