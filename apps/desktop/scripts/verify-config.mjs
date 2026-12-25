import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.cwd(), "../..");
const shared = JSON.parse(await readFile(resolve(root, "packages/config/product.json"), "utf8"));
const desktop = JSON.parse(await readFile(resolve(root, "apps/desktop/src-tauri/tauri.conf.json"), "utf8"));
const mobile = JSON.parse(await readFile(resolve(root, "apps/mobile/app.json"), "utf8")).expo;

const checks = [
  ["Tauri identifier", desktop.identifier, shared.platformIdentity.desktop.identifier],
  ["iOS bundle identifier", mobile.ios.bundleIdentifier, shared.platformIdentity.mobile.iosBundleIdentifier],
  ["Android package", mobile.android.package, shared.platformIdentity.mobile.androidPackage],
  ["Mobile scheme", mobile.scheme, shared.platformIdentity.mobile.scheme],
  ["Desktop product name", desktop.productName, shared.product.name],
  ["Mobile product name", mobile.name, shared.product.name],
  ["Desktop version", desktop.version, shared.product.version],
  ["Mobile version", mobile.version, shared.product.version],
];

const failures = checks.filter(([, actual, expected]) => actual !== expected);
if (failures.length) {
  for (const [label, actual, expected] of failures) {
    process.stderr.write(`${label} mismatch: expected "${expected}", received "${actual}"\n`);
  }
  process.exitCode = 1;
} else {
  process.stdout.write("Desktop and mobile app identity match the canonical Ping World configuration.\n");
}
