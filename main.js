const { app, BrowserWindow, Tray, Menu, Notification, nativeImage, ipcMain } = require('electron');
const path = require('path');

let win = null;
let tray = null;
let isQuitting = false;

function createTrayIcon() {
  // 创建一个 16x16 的番茄色方形图标
  const size = 16;
  const canvas = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const cx = size / 2, cy = size / 2;
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      if (dist < size / 2 - 1) {
        canvas[i] = 0xE7;     // R
        canvas[i + 1] = 0x4C; // G
        canvas[i + 2] = 0x3C; // B
        canvas[i + 3] = 0xFF; // A
      } else {
        canvas[i + 3] = 0x00; // transparent
      }
    }
  }
  return nativeImage.createFromBuffer(canvas, { width: size, height: size });
}

function createWindow() {
  win = new BrowserWindow({
    width: 420,
    height: 620,
    minWidth: 380,
    minHeight: 560,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: false,
    skipTaskbar: false,
    icon: createTrayIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  // 窗口居中
  win.center();

  // 关闭到托盘
  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    win = null;
  });
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('番茄钟 - Pomodoro');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示窗口',
      click: () => {
        if (win) {
          win.show();
          win.center();
          win.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    if (win) {
      win.show();
      win.center();
      win.focus();
    }
  });
}

// IPC 处理
ipcMain.handle('minimize-window', () => {
  win?.minimize();
});

ipcMain.handle('close-window', () => {
  win?.hide();
});

ipcMain.handle('set-always-on-top', (_e, flag) => {
  win?.setAlwaysOnTop(flag);
});

ipcMain.handle('show-notification', (_e, title, body) => {
  if (Notification.isSupported()) {
    const n = new Notification({ title, body, silent: false });
    n.show();
    return true;
  }
  return false;
});

ipcMain.handle('flash-window', () => {
  if (win) {
    win.flashFrame(true);
    // 如果最小化到托盘，自动弹出
    if (!win.isVisible()) {
      win.show();
      win.center();
      win.focus();
    }
    // 2 秒后停止闪烁
    setTimeout(() => win.flashFrame(false), 3000);
  }
});

app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  // Windows 上不退出，保留托盘
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('activate', () => {
  if (win) {
    win.show();
  }
});
