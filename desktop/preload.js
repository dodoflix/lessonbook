const { contextBridge, ipcRenderer } = require('electron');

// The web app finds this bridge on `window.lessonbookDesktop` (src/sync/google.ts) and uses it for Google sign-in.
contextBridge.exposeInMainWorld('lessonbookDesktop', {
  platform: process.platform,
  clientId: ipcRenderer.sendSync('lb:client-id'), // public OAuth client id; '' when this build has none
  signInWithGoogle: (scopes) => ipcRenderer.invoke('lb:google-sign-in', scopes),
  refreshGoogle: (refreshToken) => ipcRenderer.invoke('lb:google-refresh', refreshToken),
  focus: () => ipcRenderer.send('lb:focus'),
});
