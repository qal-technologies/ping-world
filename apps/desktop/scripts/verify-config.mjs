import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.cwd(), "../..");
const sharedPath = resolve(root, "packages/config/product.json");
const desktopPath = resolve(root, "apps/desktop/src-tauri/tauri.conf.json");
const mobilePath = resolve(root, "apps/mobile/app.json");

const shared = JSON.parse(await readFile(sharedPath, "utf8"));
const desktop = JSON.parse(await readFile(desktopPath, "utf8"));
const mobile = JSON.parse(await readFile(mobilePath, "utf8"));

const { product, platformIdentity } = shared;
const desktopIdentity = platformIdentity.desktop;
const mobileIdentity = platformIdentity.mobile;

if (!product?.name || !product?.version || !desktopIdentity?.identifier) {
  throw new Error("Shared product configuration is missing required desktop identity fields.");
}

desktop.productName = product.name;
desktop.version = product.version;
desktop.identifier = desktopIdentity.identifier;

mobile.expo.name = product.name;
mobile.expo.version = product.version;
mobile.expo.scheme = mobileIdentity.scheme;
mobile.expo.ios = {
  ...mobile.expo.ios,
  bundleIdentifier: mobileIdentity.iosBundleIdentifier,
};
mobile.expo.android = {
  ...mobile.expo.android,
  package: mobileIdentity.androidPackage,
};

await Promise.all([
  writeFile(desktopPath, `${JSON.stringify(desktop, null, 2)}\\n`),
  writeFile(mobilePath, `${JSON.stringify(mobile, null, 2)}\\n`),
]);

process.stdout.write("Desktop and mobile app identity synchronized from packages/config/product.json.\\n");
