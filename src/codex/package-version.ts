import fs from "node:fs";
import path from "node:path";

export function getPackageVersion(): string {
  try {
    const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8"));
    return String(packageJson.version || "0.1.0");
  } catch {
    return "0.1.0";
  }
}
