// Android 11+ package visibility: lets the app hand the quote image to Instagram's story composer.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = (config) =>
  withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.queries = (manifest.queries ?? []).filter(
      (q) => !(q.package ?? []).some((p) => p.$['android:name'] === 'com.instagram.android'),
    );
    manifest.queries.push({ package: [{ $: { 'android:name': 'com.instagram.android' } }] });
    return cfg;
  });
