import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  protocol,
  session,
  shell,
  Menu,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { LocalStore, type StoredHistoryEntry, type StoredSettings } from './store';

// Must run before app 'ready'
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
  {
    scheme: 'ascend-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const isDev = process.env.NODE_ENV === 'development';
const APP_ORIGIN = isDev ? 'http://localhost:5173' : 'app://ascend';
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

// Explicit token map so only files chosen through the native Open Dialog can ever be streamed.
const authorizedMedia = new Map<string, { filePath: string; mimeType: string }>();

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.binarypb': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
};

function getMimeType(filePath: string): string {
  return MIME_MAP[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function registerAppProtocols(): void {
  // Static renderer bundle + bundled offline MediaPipe assets
  protocol.handle('app', async (request) => {
    try {
      const parsed = new URL(request.url);
      let reqPath = decodeURIComponent(parsed.pathname);
      if (reqPath === '/' || reqPath === '') {
        reqPath = '/index.html';
      }
      const relative = reqPath.replace(/^\/+/, '');
      const resolved = path.resolve(DIST_DIR, relative);
      if (!resolved.startsWith(DIST_DIR)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
        // SPA fallback for extensionless paths
        if (!path.extname(resolved)) {
          const fallback = path.join(DIST_DIR, 'index.html');
          const html = fs.readFileSync(fallback);
          return new Response(html, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return new Response('Not Found', { status: 404 });
      }

      const stat = fs.statSync(resolved);
      const mimeType = getMimeType(resolved);
      const data = fs.readFileSync(resolved);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Content-Length': String(stat.size),
          'Cache-Control': mimeType.includes('wasm') || resolved.endsWith('.task') ? 'public, max-age=31536000' : 'no-cache',
        },
      });
    } catch {
      return new Response('Internal Server Error', { status: 500 });
    }
  });

  // Token-gated streaming protocol for user-selected local video/image files (HTTP Range aware)
  protocol.handle('ascend-media', async (request) => {
    try {
      const parsed = new URL(request.url);
      const token = parsed.hostname;
      const entry = authorizedMedia.get(token);
      if (!entry || !fs.existsSync(entry.filePath)) {
        return new Response('Not Found', { status: 404 });
      }
      const stat = fs.statSync(entry.filePath);
      const fileSize = stat.size;
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
        if (match) {
          const start = Number.parseInt(match[1], 10);
          const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : Math.min(start + 4 * 1024 * 1024, fileSize - 1);
          if (start >= fileSize || start > end) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }
          const nodeStream = fs.createReadStream(entry.filePath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;
          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': entry.mimeType,
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(end - start + 1),
            },
          });
        }
      }

      const nodeStream = fs.createReadStream(entry.filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': entry.mimeType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(fileSize),
        },
      });
    } catch {
      return new Response('Media Stream Error', { status: 500 });
    }
  });
}

let mainWindow: BrowserWindow | null = null;
let store: LocalStore;

function getWindowIconPath(): string {
  const candidates = [
    path.join(DIST_DIR, 'icon.png'),
    path.resolve(__dirname, '..', 'build', 'icon.png'),
    path.resolve(__dirname, '..', 'build', 'icon.ico'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function setupSecurityHandlers(): void {
  const defaultSession = session.defaultSession;

  const isAllowedOrigin = (urlStr: string): boolean => {
    try {
      const parsed = new URL(urlStr);
      if (isDev) {
        return parsed.origin === 'http://localhost:5173';
      }
      return parsed.protocol === 'app:' && parsed.hostname === 'ascend';
    } catch {
      return false;
    }
  };

  defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    if (permission === 'media' && isAllowedOrigin(requestingOrigin)) {
      return true;
    }
    return false;
  });

  defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const origin = details.requestingUrl || wc.getURL();
    if (permission === 'media' && isAllowedOrigin(origin)) {
      callback(true);
      return;
    }
    callback(false);
  });

  if (!isDev) {
    defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (details.url.startsWith('app://ascend')) {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': [
              "default-src 'self' app: data: blob: 'wasm-unsafe-eval'; " +
                "script-src 'self' app: blob: 'wasm-unsafe-eval'; " +
                "style-src 'self' 'unsafe-inline' app:; " +
                "img-src 'self' app: ascend-media: data: blob:; " +
                "media-src 'self' app: ascend-media: data: blob:; " +
                "connect-src 'self' app: ascend-media: data: blob:; " +
                "font-src 'self' app: data:; " +
                "object-src 'none'; base-uri 'self'; frame-ancestors 'none';",
            ],
          },
        });
        return;
      }
      callback({ responseHeaders: details.responseHeaders });
    });
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('window:is-maximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });

  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:update', (_event, partial: Partial<StoredSettings>) =>
    store.updateSettings(partial)
  );

  ipcMain.handle('history:list', () => store.listHistory());
  ipcMain.handle('history:save', (_event, entry: StoredHistoryEntry) =>
    store.saveHistoryEntry(entry)
  );
  ipcMain.handle('history:remove', (_event, id: string) =>
    store.removeHistoryEntry(String(id || ''))
  );
  ipcMain.handle('history:clear', () => store.clearHistory());

  ipcMain.handle('dialog:open-media', async (_event, kind: 'video' | 'image' | 'any') => {
    if (!mainWindow) return null;
    const filters =
      kind === 'video'
        ? [{ name: 'Video Files', extensions: ['mp4', 'webm', 'mov', 'm4v'] }]
        : kind === 'image'
          ? [{ name: 'Image Files', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
          : [
              { name: 'Videos & Photos', extensions: ['mp4', 'webm', 'mov', 'm4v', 'jpg', 'jpeg', 'png', 'webp'] },
              { name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'm4v'] },
              { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] },
            ];

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Local Media for Facial Analysis',
      properties: ['openFile'],
      filters,
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const stat = fs.statSync(filePath);
    const mimeType = getMimeType(filePath);
    const token = crypto.randomBytes(16).toString('hex');
    authorizedMedia.set(token, { filePath, mimeType });

    return {
      name: path.basename(filePath),
      size: stat.size,
      url: `ascend-media://${token}/media`,
      kind: mimeType.startsWith('image/') ? 'image' : 'video',
      mimeType,
    };
  });

  ipcMain.handle('media:release', (_event, urlStr: string) => {
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol === 'ascend-media:') {
        authorizedMedia.delete(parsed.hostname);
      }
    } catch {
      // Ignore invalid URL
    }
  });

  ipcMain.handle('dialog:save-pdf', async (_event, defaultName: string, htmlContent: string) => {
    if (!mainWindow || typeof htmlContent !== 'string' || htmlContent.length > 20 * 1024 * 1024) {
      return { saved: false, error: 'Invalid report document.' };
    }
    const safeName = path
      .basename(defaultName || 'ascend-report.pdf')
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export ASCEND Report as PDF',
      defaultPath: safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };

    const tmpHtmlPath = path.join(
      app.getPath('temp'),
      `ascend-pdf-${crypto.randomBytes(12).toString('hex')}.html`
    );
    let pdfWin: BrowserWindow | null = null;
    try {
      fs.writeFileSync(tmpHtmlPath, htmlContent, 'utf-8');
      pdfWin = new BrowserWindow({
        show: false,
        width: 900,
        height: 1200,
        backgroundColor: '#06070a',
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          javascript: false,
        },
      });
      await pdfWin.loadFile(tmpHtmlPath);
      const pdfBuffer = await pdfWin.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        pageSize: 'A4',
      });
      fs.writeFileSync(result.filePath, pdfBuffer);
      return { saved: true, path: result.filePath };
    } catch (err) {
      return {
        saved: false,
        error: err instanceof Error ? err.message : 'PDF generation failed.',
      };
    } finally {
      if (pdfWin) {
        pdfWin.destroy();
      }
      try {
        fs.rmSync(tmpHtmlPath, { force: true });
      } catch {
        // Ignore temp cleanup failure
      }
    }
  });

  ipcMain.handle(
    'dialog:save-image',
    async (_event, defaultName: string, dataUrl: string, format: 'png' | 'jpeg') => {
      if (!mainWindow || typeof dataUrl !== 'string' || dataUrl.length > 30 * 1024 * 1024) {
        return { saved: false, error: 'Invalid image payload.' };
      }
      const isPng = format === 'png' && dataUrl.startsWith('data:image/png;base64,');
      const isJpeg = format === 'jpeg' && dataUrl.startsWith('data:image/jpeg;base64,');
      if (!isPng && !isJpeg) {
        return { saved: false, error: 'Unsupported image format.' };
      }
      const ext = isPng ? 'png' : 'jpg';
      const safeName = path
        .basename(defaultName || `ascend-report.${ext}`)
        .replace(/[^a-zA-Z0-9._-]/g, '_');
      const result = await dialog.showSaveDialog(mainWindow, {
        title: `Export ASCEND Report as ${ext.toUpperCase()}`,
        defaultPath: safeName.toLowerCase().endsWith(`.${ext}`) ? safeName : `${safeName}.${ext}`,
        filters: [{ name: `${ext.toUpperCase()} Image`, extensions: [ext] }],
      });
      if (result.canceled || !result.filePath) return { saved: false };
      const base64Data = dataUrl.slice(dataUrl.indexOf(',') + 1);
      fs.writeFileSync(result.filePath, Buffer.from(base64Data, 'base64'));
      return { saved: true, path: result.filePath };
    }
  );

  ipcMain.handle('system:open-external', async (_event, urlStr: string) => {
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        await shell.openExternal(parsed.toString());
        return true;
      }
    } catch {
      // Reject non-http(s) links
    }
    return false;
  });
}

function createMainWindow(): void {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1060,
    minHeight: 680,
    backgroundColor: '#06070a',
    title: 'ASCEND',
    icon: getWindowIconPath(),
    frame: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(APP_ORIGIN)) {
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadURL('app://ascend/index.html');
  }
}

const gotSingleInstance = app.requestSingleInstanceLock();
if (!gotSingleInstance) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.ascendlabs.desktop');
    store = new LocalStore();
    registerAppProtocols();
    setupSecurityHandlers();
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    authorizedMedia.clear();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
