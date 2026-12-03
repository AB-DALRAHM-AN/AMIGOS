const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, Menu, protocol } = require('electron');

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const KEY_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

function resolveDataFile(key) {
  if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
    throw new Error('Invalid storage key');
  }
  const dataDir = path.join(app.getPath('userData'), 'amigos-data');
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, `${key}.json`);
}

function registerProtocol() {
  protocol.handle('app', async (request) => {
    try {
      const url = new URL(request.url);
      let relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (!relPath || relPath.endsWith('/')) {
        relPath += 'index.html';
      }
      const resolved = path.resolve(DIST_DIR, relPath);
      if (resolved !== DIST_DIR && !resolved.startsWith(DIST_DIR + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      const bytes = await fs.promises.readFile(resolved);
      const ext = path.extname(resolved).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      return new Response(bytes, {
        status: 200,
        headers: { 'content-type': contentType },
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}

function registerIpc(mainWin) {
  ipcMain.handle('amigos:runtime-info', () => ({
    isDesktop: true,
    os: process.platform,
    appVersion: app.getVersion(),
    runtime: 'electron',
  }));

  ipcMain.handle('amigos:window-mode', (_event, mode) => {
    if (!mainWin || mainWin.isDestroyed()) return;
    if (mode === 'fullscreen') {
      mainWin.setFullScreen(true);
    } else if (mode === 'borderless') {
      mainWin.setFullScreen(false);
      mainWin.maximize();
    } else {
      mainWin.setFullScreen(false);
      if (mainWin.isMaximized()) mainWin.unmaximize();
    }
  });

  ipcMain.handle('amigos:save-data', async (_event, key, json) => {
    if (typeof json !== 'string') throw new Error('Invalid JSON string');
    const filePath = resolveDataFile(key);
    await fs.promises.writeFile(filePath, json, 'utf8');
  });

  ipcMain.handle('amigos:load-data', async (_event, key) => {
    const filePath = resolveDataFile(key);
    try {
      return await fs.promises.readFile(filePath, 'utf8');
    } catch {
      return null;
    }
  });
}

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    title: 'AMIGOS',
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#07050d',
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[AMIGOS] did-fail-load ${code} (${desc}) for ${url}`);
  });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  registerIpc(win);
  void win.loadURL('app://amigos/index.html');
  return win;
}

app.whenReady().then(() => {
  registerProtocol();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
