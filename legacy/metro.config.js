// Learn more: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite on web runs SQLite as WebAssembly in a worker (OPFS-backed).
config.resolver.assetExts.push('wasm');

// No COOP/COEP headers on purpose: the app only uses expo-sqlite's async API, which needs neither
// SharedArrayBuffer nor cross-origin isolation, and `Cross-Origin-Opener-Policy: same-origin` would
// break popup-based OAuth. OPFS persistence does not depend on them (see docs/sync.md).

module.exports = config;
