import { app, screen } from "electron";
import { hostname, uptime } from "node:os";
import si from "systeminformation";

export interface NativeDeviceInfo {
  screenName?: string;
  macAddress?: string;
  serialNumber?: string;
  manufacturer?: string;
  brand?: string;
  model?: string;
  osVersion?: string;
  osSdk?: string;
  osType?: string;
  arch?: string;
}

export interface NativeMetrics {
  cpuUsage?: number;
  ramUsage?: number;
  temperature?: number;
  uptimeSec?: number;
  storageTotalMb?: number;
  storageFreeMb?: number;
}

export function getOsType(): string {
  return process.platform === "win32" ? "WINDOWS" : "LINUX";
}

function isUsableMac(mac?: string): boolean {
  return !!mac && mac !== "00:00:00:00:00:00";
}

/**
 * Ưu tiên card mạng đang thực sự dùng để ra Internet, tránh lấy nhầm MAC của
 * adapter ảo (VMware, WSL, Hyper-V) vốn giống nhau trên nhiều máy.
 */
async function readMacAddress(): Promise<string | undefined> {
  try {
    const interfaces = await si.networkInterfaces();
    const list = Array.isArray(interfaces) ? interfaces : [interfaces];

    const preferred =
      list.find((i) => i.default && isUsableMac(i.mac)) ??
      list.find((i) => !i.internal && !i.virtual && i.operstate === "up" && isUsableMac(i.mac)) ??
      list.find((i) => !i.internal && isUsableMac(i.mac));

    return preferred?.mac?.toUpperCase();
  } catch {
    return undefined;
  }
}

export async function collectDeviceInfo(): Promise<NativeDeviceInfo> {
  const [macAddress, system, os] = await Promise.all([
    readMacAddress(),
    si.system().catch(() => null),
    si.osInfo().catch(() => null),
  ]);

  const primary = screen.getPrimaryDisplay();
  const width = Math.round(primary.size.width * primary.scaleFactor);
  const height = Math.round(primary.size.height * primary.scaleFactor);

  const model = system?.model && system.model !== "Unknown" ? system.model : undefined;
  const manufacturer =
    system?.manufacturer && system.manufacturer !== "Unknown"
      ? system.manufacturer
      : undefined;
  const serial =
    system?.serial && !["Unknown", "-", "Default string"].includes(system.serial)
      ? system.serial
      : undefined;

  return {
    screenName: `${hostname()} (${width}x${height})`,
    macAddress,
    serialNumber: serial,
    manufacturer,
    brand: manufacturer,
    model: model ?? hostname(),
    osVersion: os ? `${os.distro} ${os.release}`.trim() : undefined,
    osSdk: os?.build || undefined,
    osType: getOsType(),
    arch: process.arch,
  };
}

export async function collectMetrics(): Promise<NativeMetrics> {
  const [load, mem, temp, disks] = await Promise.all([
    si.currentLoad().catch(() => null),
    si.mem().catch(() => null),
    si.cpuTemperature().catch(() => null),
    si.fsSize().catch(() => null),
  ]);

  const metrics: NativeMetrics = { uptimeSec: Math.round(uptime()) };

  if (load?.currentLoad != null) {
    metrics.cpuUsage = Math.round(load.currentLoad * 10) / 10;
  }

  if (mem?.total) {
    // `available` tính cả bộ nhớ đệm có thể thu hồi, sát với cảm nhận thực tế
    const used = mem.total - (mem.available || mem.free);
    metrics.ramUsage = Math.round((used / mem.total) * 1000) / 10;
  }

  if (temp?.main != null && temp.main > 0) {
    metrics.temperature = Math.round(temp.main * 10) / 10;
  }

  if (disks?.length) {
    const target =
      disks.find((d) => app.getPath("userData").startsWith(d.mount)) ??
      disks.find((d) => d.mount === "/" || /^[A-Z]:\\?$/i.test(d.mount)) ??
      disks[0];

    if (target?.size) {
      metrics.storageTotalMb = Math.round(target.size / (1024 * 1024));
      metrics.storageFreeMb = Math.round(
        (target.available ?? target.size - target.used) / (1024 * 1024),
      );
    }
  }

  return metrics;
}
