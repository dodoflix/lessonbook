// Stages what electron-builder packs: the exported web app (../dist) and the Google "Desktop app" OAuth client.
// Client id/secret come from the environment (CI: repo variable + secret), else from the local files below.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const read = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};
const clientId = process.env.GOOGLE_DESKTOP_CLIENT_ID || /^GOOGLE_DESKTOP_CLIENT_ID=(.+)$/m.exec(read(path.join(__dirname, '../../.env.local')))?.[1].trim() || '';
const clientSecret = process.env.GOOGLE_DESKTOP_CLIENT_SECRET || read(path.join(os.homedir(), '.lessonbook-secrets/desktop-client-secret.txt')).trim();
if (!clientId || !clientSecret) console.warn('No Google desktop OAuth client: Google sign-in will be unavailable in this build.');
fs.writeFileSync(path.join(__dirname, '../build-config.json'), JSON.stringify({ clientId, clientSecret }));

const dist = path.join(__dirname, '../../dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Export the web app first: npx expo export --platform web (from the repo root).');
fs.rmSync(path.join(__dirname, '../web'), { recursive: true, force: true });
fs.cpSync(dist, path.join(__dirname, '../web'), { recursive: true });
