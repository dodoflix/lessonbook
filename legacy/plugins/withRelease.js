// Release plumbing kept out of app.json so `expo prebuild` stays reproducible (android/ is never committed):
// - versionCode / buildNumber derive from the SemVer in app.json (major*10000 + minor*100 + patch), never edited by hand.
// - Android release signing comes from env vars (CI sets them from repo secrets); without them, release builds stay debug-signed.
// - EXPO_UPDATES_CHANNEL, when set, is the EAS Update channel this build listens to.
const { withAppBuildGradle } = require('expo/config-plugins');

const buildNumber = (version) => {
  const [major, minor, patch] = version.split('.').map(Number);
  return major * 10000 + minor * 100 + patch;
};

const replaceOnce = (src, from, to) => {
  if (!src.includes(from)) throw new Error(`withRelease: build.gradle template changed, missing: ${from.trim()}`);
  return src.replace(from, to);
};

module.exports = (config) => {
  const n = buildNumber(config.version);
  config.android = { ...config.android, versionCode: n };
  config.ios = { ...config.ios, buildNumber: String(n) };
  if (process.env.EXPO_UPDATES_CHANNEL) {
    config.updates = {
      ...config.updates,
      requestHeaders: { ...config.updates?.requestHeaders, 'expo-channel-name': process.env.EXPO_UPDATES_CHANNEL },
    };
  }

  return withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    g = replaceOnce(
      g,
      '    signingConfigs {\n',
      `    signingConfigs {
        release {
            if (System.getenv('ANDROID_KEYSTORE_PATH')) {
                storeFile file(System.getenv('ANDROID_KEYSTORE_PATH'))
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD')
            }
        }
`
    );
    g = replaceOnce(
      g,
      '            signingConfig signingConfigs.debug\n            def enableShrinkResources',
      "            signingConfig System.getenv('ANDROID_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug\n            def enableShrinkResources"
    );
    c.modResults.contents = g;
    return c;
  });
};
