import { execSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webProject = resolve(desktopRoot, "..", "cms-player");
const source = join(webProject, "dist");
const target = join(desktopRoot, "web");

if (!existsSync(webProject)) {
  console.error(`Không tìm thấy dự án web tại ${webProject}`);
  process.exit(1);
}

const skipBuild = process.argv.includes("--skip-build");

if (!skipBuild) {
  console.log("Đang build cms-player...");
  execSync("npm run build", { cwd: webProject, stdio: "inherit", shell: true });
}

if (!existsSync(source)) {
  console.error(`Không tìm thấy thư mục build ${source}`);
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true });

console.log(`Đã chép giao diện web sang ${target}`);
