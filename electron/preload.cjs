const { contextBridge } = require("electron");

// Only the main process can add this renderer argument for the smoke launch.
if (process.argv.includes("--chorus-electron-smoke")) {
  contextBridge.exposeInMainWorld("chorusElectronSmoke", true);
}
