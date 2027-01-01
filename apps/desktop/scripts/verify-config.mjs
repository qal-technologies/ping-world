import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.cwd(), "../..");
const productPath = resolve(root, "packages/config/data/product.json");
const identityPath = resolve(root, "packages/config/data/identity.json");
const desktopPath = resolve(root, "apps/desktop/src-tauri/tauri.conf.json");
const mobilePath = resolve(root, "apps/mobile/app.json");

const product = JSON.parse(await readFile(productPath, "utf8"));
const platformIdentity = JSON.parse(await readFile(identityPath, "utf8"));
const desktop = JSON.parse(await readFile(desktopPath, "utf8"));
const mobile = JSON.parse(await readFile(mobilePath, "utf8"));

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
  writeFile(desktopPath, `${JSON.stringify(desktop, null, 2)}\n`),
  writeFile(mobilePath, `${JSON.stringify(mobile, null, 2)}\n`),
]);

process.stdout.write("Desktop and mobile app identity synchronized from packages/config domain data.\n");
