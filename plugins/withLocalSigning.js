// For builds made on this computer (npx expo prebuild + gradlew assembleRelease):
// when credentials.json (downloaded with `eas credentials`) is in the project root, sign the
// release APK with the same keystore EAS uses, so it installs over the EAS-built app.
// credentials.json is git-ignored, so EAS cloud builds never see it and keep their own signing.
const fs = require('fs');
const path = require('path');
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = (config) =>
  withAppBuildGradle(config, (cfg) => {
    const root = cfg.modRequest.projectRoot;
    const file = path.join(root, 'credentials.json');
    if (!fs.existsSync(file)) return cfg;

    const ks = JSON.parse(fs.readFileSync(file, 'utf8')).android.keystore;
    const store = path.resolve(root, ks.keystorePath).split(path.sep).join('/');
    const q = (s) => JSON.stringify(String(s));
    let g = cfg.modResults.contents;
    if (g.includes('signingConfigs.rackRelease')) return cfg;

    g = g.replace(
      /signingConfigs\s*\{/,
      `signingConfigs {
        rackRelease {
            storeFile file(${q(store)})
            storePassword ${q(ks.keystorePassword)}
            keyAlias ${q(ks.keyAlias)}
            keyPassword ${q(ks.keyPassword)}
        }`,
    );
    // Point the release build type at the new config (the template signs release with debug).
    g = g.replace(/(release\s*\{[^}]*?)signingConfig\s+signingConfigs\.debug/, '$1signingConfig signingConfigs.rackRelease');
    cfg.modResults.contents = g;
    return cfg;
  });
