/**
 * ============================================================================
 *  preload.js — MOST između renderera (stranice) i main procesa
 * ============================================================================
 *
 *  Preload se izvršava u rendereru PRE stranice, ali u odvojenom "svetu"
 *  (contextIsolation). Ima pristup Electron IPC-u, a stranica nema.
 *  Preko contextBridge.exposeInMainWorld izlažemo stranici TAČNO ONE funkcije
 *  koje joj trebaju — kao "šalter" sa jasnim spiskom usluga (obrazac Fasada).
 *
 *  ŠTA NIKAKO NE RADITI:
 *    exposeInMainWorld('ipc', ipcRenderer)   // stranica bi mogla da šalje BILO ŠTA
 *  Umesto toga: po jedna funkcija za svaku dozvoljenu akciju (ispod).
 *
 *  OGRANIČENJE SANDBOX-A (Electron 45): sandboxed preload sme da učita SAMO
 *  modul 'electron'. Zato su imena kanala napisana ovde direktno, a ne u
 *  zajedničkom fajlu — require('./kanali') bi ovde pukao i window.electronAPI
 *  ne bi postojao (test/preload.test.js to proverava).
 */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Pretplata na događaje iz main procesa. Vraća funkciju za odjavu.
 * Callback-u NE prosleđujemo Electron-ov event objekat (u njemu je i
 * `sender`, preko kog bi stranica mogla da šalje proizvoljne poruke).
 */
function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('electronAPI', {
  // --- informacije ---------------------------------------------------------
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),

  // --- dijalozi ----------------------------------------------------------------
  openFileDialog: () => ipcRenderer.invoke('dialog:open-file'),
  openFolderDialog: () => ipcRenderer.invoke('dialog:open-folder'),
  saveFileAs: (suggestedName, content) => ipcRenderer.invoke('dialog:save-as', suggestedName, content),

  // --- fajlovi (main proces proverava da li je putanja dozvoljena) ------------
  readDirectory: (dirPath) => ipcRenderer.invoke('fs:read-directory', dirPath),
  readFile: (filePath) => ipcRenderer.invoke('fs:read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('fs:write-file', filePath, content),

  // --- Java ----------------------------------------------------------------------
  detectJava: (refresh) => ipcRenderer.invoke('java:detect', !!refresh),
  checkJava: (filePath) => ipcRenderer.invoke('java:check', filePath),
  runJava: (filePath) => ipcRenderer.invoke('java:run', filePath),
  stopJava: () => ipcRenderer.send('java:stop'),
  sendStdin: (text) => ipcRenderer.send('java:stdin', String(text)),
  closeStdin: () => ipcRenderer.send('java:stdin-close'),
  onRunEvent: (callback) => subscribe('java:run-event', callback),

  // --- meni i stanje prozora ---------------------------------------------------------
  onMenuCommand: (callback) => subscribe('menu:command', callback),
  setDirty: (dirty) => ipcRenderer.send('app:set-dirty', !!dirty),
  setVimState: (enabled) => ipcRenderer.send('app:vim-state', !!enabled),

  // --- server ----------------------------------------------------------------------
  login: (email, lozinka) => ipcRenderer.invoke('api:login', email, lozinka),
  logout: () => ipcRenderer.invoke('api:logout'),
  activeTerms: () => ipcRenderer.invoke('task:terms'),
  teacher: Object.fromEntries(
      ['subjects', 'periods', 'terms', 'groups', 'students', 'add-students', 'add-task', 'solutions', 'grade', 'open-solution'].map((name) => [
        name.replace(/-(\w)/g, (_, c) => c.toUpperCase()),
        (...args) => ipcRenderer.invoke(`teacher:${name}`, ...args),
      ]),
  ),
  downloadTask: (terminId, brGrupe) => ipcRenderer.invoke('task:download', terminId, brGrupe),
  submitTask: (folderPath) => ipcRenderer.invoke('task:submit', folderPath),

  // --- smoke test ------------------------------------------------------------------
  reportSmoke: (report) => ipcRenderer.send('smoke:report', report),

  //timer
  examRemaining: () => ipcRenderer.invoke('exam:remaining'),
  autoSubmit: () => ipcRenderer.invoke('task:auto-submit'),

  comments: {
    list: (predatiId) => ipcRenderer.invoke('comments:list', predatiId),
    mine: (terminId, brGrupe) => ipcRenderer.invoke('comments:mine', terminId, brGrupe),
    add: (comment) => ipcRenderer.invoke('comments:add', comment),
    update: (id, tekst) => ipcRenderer.invoke('comments:update', id, tekst),
    remove: (id) => ipcRenderer.invoke('comments:remove', id),
  },

  mySolutions: {
    list: () => ipcRenderer.invoke('mine:list'),
    open: (predatiId) => ipcRenderer.invoke('mine:open', predatiId),
  },

  studentFromEnv: () => ipcRenderer.invoke('student:from-env'),
});