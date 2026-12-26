import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Data, NtExecutable, NtExecutableResource, Resource } from "resedit";

const ICON = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "build",
  "icon.ico",
);
const LANG_EN_US = 1033;

/**
 * Ghi biểu tượng và tên Ledio Player vào file .exe sau khi đóng gói.
 * electron-builder chỉ làm việc này khi bật ký số, mà dự án chưa có chứng thư.
 */
export default async function brandExe({
  electronPlatformName,
  appOutDir,
  packager,
}) {
  if (electronPlatformName !== "win32") return;

  const exeName = readdirSync(appOutDir).find((f) => f.endsWith(".exe"));
  const exePath = join(appOutDir, exeName);
  const { productName, version, copyright } = packager.appInfo;

  const exe = NtExecutable.from(readFileSync(exePath));
  const res = NtExecutableResource.from(exe);

  const icons = Data.IconFile.from(readFileSync(ICON)).icons.map((i) => i.data);
  for (const group of Resource.IconGroupEntry.fromEntries(res.entries)) {
    Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      group.id,
      group.lang,
      icons,
    );
  }

  const [info] = Resource.VersionInfo.fromEntries(res.entries);
  const [major, minor, patch] = version.split(".").map((n) => parseInt(n, 10));
  info.setFileVersion(major, minor, patch, 0, LANG_EN_US);
  info.setProductVersion(major, minor, patch, 0, LANG_EN_US);
  info.setStringValues(
    { lang: LANG_EN_US, codepage: 1200 },
    {
      ProductName: productName,
      FileDescription: productName,
      CompanyName: "Ledio",
      LegalCopyright: copyright,
      InternalName: productName,
      OriginalFilename: exeName,
    },
  );
  info.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  writeFileSync(exePath, Buffer.from(exe.generate()));
}
