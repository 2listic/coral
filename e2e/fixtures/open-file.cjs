// Install the native picker stub before Electron loads the app. This avoids
// racing the main-process inspector with app.evaluate() during startup.
const { dialog } = require('electron')
const file = process.env.E2E_OPEN_FILE
if (!file) throw new Error('Expected E2E_OPEN_FILE for the open dialog')
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
