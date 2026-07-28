import { app } from "electron";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getDesktopConfig } from "./desktopConfig";

const run = promisify(execFile);

const isWindows = process.platform === "win32";

async function tryCommands(
  commands: Array<{ cmd: string; args: string[] }>,
): Promise<void> {
  let lastError: unknown = null;

  for (const { cmd, args } of commands) {
    try {
      await run(cmd, args, { windowsHide: true });
      return;
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Không thực thi được lệnh hệ thống: ${(lastError as Error)?.message ?? "không rõ nguyên nhân"}`,
  );
}

/**
 * Bản `npm start` và bản chạy với --no-reboot không được gọi shutdown —
 * lần thử nghiệm trước đã vô tình reset cả máy vì server còn lệnh REBOOT.
 */
function assertSystemPowerAllowed(action: string): void {
  const config = getDesktopConfig();
  const unpackaged = !app.isPackaged;
  const allowed =
    config.allowSystemPower &&
    (app.isPackaged || process.argv.includes("--allow-reboot"));

  if (!allowed) {
    const reason = unpackaged
      ? "đang chạy bản chưa đóng gói (npm start); thêm --allow-reboot nếu thật sự cần"
      : "allowSystemPower=false hoặc có cờ --no-reboot";
    throw new Error(`Từ chối ${action}: ${reason}`);
  }
}

export function reboot(): Promise<void> {
  assertSystemPowerAllowed("REBOOT");
  if (isWindows) {
    return tryCommands([{ cmd: "shutdown", args: ["/r", "/t", "0"] }]);
  }
  return tryCommands([
    { cmd: "systemctl", args: ["reboot"] },
    { cmd: "shutdown", args: ["-r", "now"] },
    { cmd: "reboot", args: [] },
  ]);
}

export function powerOff(): Promise<void> {
  assertSystemPowerAllowed("POWER_OFF");
  if (isWindows) {
    return tryCommands([{ cmd: "shutdown", args: ["/s", "/t", "0"] }]);
  }
  return tryCommands([
    { cmd: "systemctl", args: ["poweroff"] },
    { cmd: "shutdown", args: ["-h", "now"] },
    { cmd: "poweroff", args: [] },
  ]);
}

/**
 * Máy đang tắt thì chính nó không thể tự bật. Việc này phải do phía server làm
 * bằng Wake-on-LAN hoặc bộ hẹn giờ nguồn, nên báo lỗi rõ thay vì im lặng.
 */
export function powerOn(): Promise<void> {
  return Promise.reject(
    new Error(
      "Thiết bị không tự bật nguồn được, cần Wake-on-LAN từ máy chủ hoặc hẹn giờ trong BIOS",
    ),
  );
}

const WINDOWS_VOLUME_SCRIPT = String.raw`
Add-Type -Language CSharp @"
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int NotImpl1(); int NotImpl2(); int NotImpl3(); int NotImpl4();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int NotImpl5();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int NotImpl6(); int NotImpl7(); int NotImpl8(); int NotImpl9();
  int SetMute(bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, out IAudioEndpointVolume ppInterface); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int NotImpl1(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class SystemAudio {
  public static void SetLevel(int percent) {
    var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice device;
    Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    IAudioEndpointVolume volume;
    Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out volume));
    Marshal.ThrowExceptionForHR(volume.SetMasterVolumeLevelScalar(percent / 100f, Guid.Empty));
    Marshal.ThrowExceptionForHR(volume.SetMute(percent == 0, Guid.Empty));
  }
}
"@
`;

/**
 * Âm lượng trong app đã được chỉnh riêng ở tầng web, đây chỉ là chỉnh thêm mức
 * của hệ điều hành nên thất bại cũng không ảnh hưởng tới việc phát.
 */
export async function setSystemVolume(percent: number): Promise<void> {
  const level = Math.min(100, Math.max(0, Math.round(percent)));

  if (isWindows) {
    await run(
      "powershell",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        `${WINDOWS_VOLUME_SCRIPT}\n[SystemAudio]::SetLevel(${level})`,
      ],
      { windowsHide: true, timeout: 20_000 },
    );
    return;
  }

  await tryCommands([
    {
      cmd: "pactl",
      args: ["set-sink-volume", "@DEFAULT_SINK@", `${level}%`],
    },
    { cmd: "amixer", args: ["-q", "sset", "Master", `${level}%`] },
  ]);
}
