const { app, BrowserWindow, Menu } = require('electron')
const path = require('node:path')

function openGame() {
  const window = new BrowserWindow({
    title: 'Moe Iron',
    width: 1440,
    height: 960,
    minWidth: 760,
    minHeight: 600,
    backgroundColor: '#11181c',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.once('ready-to-show', () => window.show())
  window.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'))
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  openGame()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openGame()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
