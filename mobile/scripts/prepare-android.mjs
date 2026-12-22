/* Prepare the generated Capacitor Android project for a real release
   build. Copyright (c) A.R.J. All rights reserved.
   `cap add android` generates versionCode 1 / versionName "1.0" and no
   exact-alarm permission, whatever mobile/package.json says: an APK
   built straight from that template reports the wrong version (so
   Android cannot tell an update from the installed build) and its
   scheduled reminders cannot fire exactly on Android 12+. This script
   stamps the package version and declares SCHEDULE_EXACT_ALARM, and
   fails loudly instead of silently shipping either defect.
   Usage: node scripts/prepare-android.mjs [androidDir] */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mobileDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const androidDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(mobileDir, "android");
const pkg = JSON.parse(fs.readFileSync(path.join(mobileDir, "package.json"), "utf8"));
const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(pkg.version || ""));
if (!match) throw new Error("mobile/package.json version is not x.y.z: " + pkg.version);
const [major, minor, patch] = match.slice(1).map(Number);
if (minor > 99 || patch > 99) throw new Error("version components must stay below 100 for versionCode");
const versionCode = major * 10000 + minor * 100 + patch;

const gradlePath = path.join(androidDir, "app", "build.gradle");
let gradle = fs.readFileSync(gradlePath, "utf8");
if (!/versionCode\s+\d+/.test(gradle) || !/versionName\s+"[^"]*"/.test(gradle))
  throw new Error("versionCode/versionName not found in " + gradlePath);
gradle = gradle
  .replace(/versionCode\s+\d+/, "versionCode " + versionCode)
  .replace(/versionName\s+"[^"]*"/, 'versionName "' + pkg.version + '"');
fs.writeFileSync(gradlePath, gradle);

const manifestPath = path.join(androidDir, "app", "src", "main", "AndroidManifest.xml");
let manifest = fs.readFileSync(manifestPath, "utf8");
if (!manifest.includes("android.permission.SCHEDULE_EXACT_ALARM")) {
  if (!/<manifest[\s>]/.test(manifest) || !manifest.includes("</manifest>"))
    throw new Error("AndroidManifest.xml has no manifest element: " + manifestPath);
  manifest = manifest.replace(
    /(<manifest[^>]*>)/,
    '$1\n    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />'
  );
  fs.writeFileSync(manifestPath, manifest);
}
console.log("Android project prepared: versionName " + pkg.version +
  ", versionCode " + versionCode + ", SCHEDULE_EXACT_ALARM declared.");
