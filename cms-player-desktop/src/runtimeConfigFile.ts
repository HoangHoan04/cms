import { writeFile } from "node:fs/promises";
import { getRuntimeConfigOverridePath } from "./paths";

export interface RuntimeConfigPayload {
  apiBaseUrl: string;
  deviceLabel?: string;
  settingsPin?: string;
}

export async function saveRuntimeConfigFile(
  payload: RuntimeConfigPayload,
): Promise<void> {
  const path = getRuntimeConfigOverridePath();
  const body = {
    apiBaseUrl: payload.apiBaseUrl.replace(/\/+$/, ""),
    ...(payload.deviceLabel ? { deviceLabel: payload.deviceLabel } : {}),
    ...(payload.settingsPin ? { settingsPin: payload.settingsPin } : {}),
  };
  await writeFile(path, `${JSON.stringify(body, null, 2)}\n`, "utf8");
}
