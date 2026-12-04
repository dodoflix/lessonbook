const { app, BrowserWindow, Menu, ipcMain, protocol, screen, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const oauth = require('./oauth');

const SCHEME = 'app';
const ORIGIN = `${SCHEME}://lessonbook`; // stable origin: OPFS (the SQLite database) is stored per origin
const ROOT = path.join(__dirname, 'web');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.wasm': 'application/wasm', '.map': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// Google OAuth client of type "Desktop app": written by scripts/stage.js; its secret is not confidential for installed apps.
function config() {
  try {
    return require('./build-config.json');
  } catch {
    return {};
  }
}

const trusted = (e) => e.senderFrame?.url.startsWith(`${ORIGIN}/`);

ipcMain.on('lb:client-id', (e) => {
  e.returnValue = trusted(e) ? (config().clientId ?? '') : '';
});
ipcMain.on('lb:focus', (e) => {
  const w = trusted(e) && BrowserWindow.fromWebContents(e.sender);
  if (w) focus(w);
});
ipcMain.handle('lb:google-sign-in', (e, scopes) => {
  if (!trusted(e) || !Array.isArray(scopes) || !scopes.every((s) => typeof s === 'string')) throw new Error('forbidden');
  return oauth.signIn({ ...config(), scopes, openExternal: shell.openExternal });
});
ipcMain.handle('lb:google-refresh', (e, refreshToken) => {
  if (!trusted(e) || typeof refreshToken !== 'string') throw new Error('forbidden');
  return oauth.refresh({ ...config(), refreshToken });
});

function focus(w) {
  if (w.isMinimized()) w.restore();
  w.show();
  w.focus();
}

// Window position and size survive restarts.
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    const onScreen = screen.getAllDisplays().some(({ workArea: a }) => s.x < a.x + a.width && s.x + s.width > a.x && s.y < a.y + a.height && s.y + s.height > a.y);
    return onScreen ? s : { width: s.width, height: s.height, maximized: s.maximized };
  } catch {
    return { width: 1200, height: 800 };
  }
}

const isHttp = (url) => /^(https?:|mailto:)/.test(url);

function createWindow() {
  const { maximized, ...bounds } = loadState();
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 360,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    try {
      fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
    } catch {}
  });

  const wc = win.webContents;
  // Everything outside the app opens in the system browser.
  wc.setWindowOpenHandler(({ url }) => {
    if (isHttp(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (new URL(url).origin === ORIGIN) return;
    e.preventDefault();
    if (isHttp(url)) shell.openExternal(url);
  });
  // A clicked web notification calls window.focus(), which does not raise the window by itself.
  wc.on('dom-ready', () => wc.executeJavaScript('(() => { const f = window.focus.bind(window); window.focus = () => { f(); window.lessonbookDesktop.focus(); }; })()'));
  win.loadURL(`${ORIGIN}/`);
}

function serve(req) {
  const url = new URL(req.url);
  const file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (url.host !== 'lessonbook' || !file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 });
  const send = (f) => fs.promises.readFile(f).then((body) => new Response(body, { headers: { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' } }));
  // Unknown paths without a file extension are app routes: single-page fallback.
  return send(file).catch(() => (path.extname(file) ? new Response('Not found', { status: 404 }) : send(path.join(ROOT, 'index.html'))));
}

if (!app.requestSingleInstanceLock()) {
  app.quit(); // a second instance would also fight over the OPFS database
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) focus(w);
  });
  app.whenReady().then(() => {
    app.setAppUserModelId('org.lessonbook.app'); // Windows notifications
    protocol.handle(SCHEME, serve);
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
        { role: 'editMenu' },
        { role: 'viewMenu' },
        { role: 'windowMenu' },
      ]),
    );
    createWindow();
    app.on('activate', () => BrowserWindow.getAllWindows().length || createWindow());

    // Updates: Windows installer and Linux AppImage. macOS builds are unsigned, which blocks auto-update there; .deb has no updater.
    if (app.isPackaged && (process.platform === 'win32' || process.env.APPIMAGE)) {
      require('electron-updater').autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }
  });
  app.on('window-all-closed', () => process.platform === 'darwin' || app.quit());
}
