import { writeFile } from "node:fs/promises";
import { getRuntimeConfigOverridePath } from "./paths";

export interface RuntimeConfigPayload {
  apiBaseUrl: string;
  deviceName?: string;
  settingsPin?: string;
}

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
    ...(payload.deviceName ? { deviceName: payload.deviceName } : {}),
    ...(payload.settingsPin ? { settingsPin: payload.settingsPin } : {}),
  };
  await writeFile(path, `${JSON.stringify(body, null, 2)}\n`, "utf8");
}
