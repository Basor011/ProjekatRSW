/**
 * ============================================================================
 *  ipc-handlers.js — "API server" main procesa za renderer
 * ============================================================================
 *
 *  IPC (Inter-Process Communication) je jedini način da renderer (stranica)
 *  zatraži nešto od main procesa. Ovde su sve tri varijante iz Electron
 *  dokumentacije:
 *
 *   1) ZAHTEV -> ODGOVOR   renderer: ipcRenderer.invoke('kanal', ...)
 *                          main:     ipcMain.handle('kanal', async (...) => rezultat)
 *      npr. čitanje fajla, dijalozi, javac provera
 *
 *   2) JEDNOSMERNO R -> M  renderer: ipcRenderer.send('kanal', ...)
 *                          main:     ipcMain.on('kanal', ...)
 *      npr. Stop, tekst za stdin, "imam nesačuvane izmene"
 *
 *   3) JEDNOSMERNO M -> R  main:     webContents.send('kanal', ...)
 *                          renderer: ipcRenderer.on('kanal', ...) (preko preload-a)
 *      npr. izlaz programa koji radi, komande iz menija
 *
 *  Zavisnosti (ipcMain, dialog...) se prosleđuju kao parametri — tako modul
 *  ne mora da zna odakle dolaze, a u testovima možemo da podmetnemo lažne
 *  (dependency injection).
 */
'use strict';

const path = require('node:path');
const os = require('node:os');
const apiClient = require('./api-client');
const { createTaskService } = require('./task-service');
const { registerTeacherHandlers } = require('./teacher-service');
const { createSubmissionService } = require('./submission-service');
const fs = require('node:fs');
const { collectFiles } = require('./submission-service');
const { readStudentEnv } = require('./student-env');

/**
 * Da li poruka dolazi iz NAŠE stranice? Aplikacija učitava samo lokalni
 * index.html (file://) i blokira navigaciju, pa je ovo dodatni sloj zaštite
 * ako bi neka strana stranica ikada bila učitana.
 */
function isTrustedSender(event) {
  const url = event && event.senderFrame && event.senderFrame.url;
  return typeof url === 'string' && url.startsWith('file:');
}

/**
 * @param {object} deps
 * @param {Electron.IpcMain} deps.ipcMain
 * @param {Electron.Dialog} deps.dialog
 * @param {() => Electron.BrowserWindow|null} deps.getWindow
 * @param {import('./workspace').Workspace} deps.workspace
 * @param {import('./java-toolchain').JavaToolchain} deps.toolchain
 * @param {object} deps.appInfo                     statične informacije o aplikaciji
 * @param {(dirty: boolean) => void} deps.onDirtyChanged
 * @param {(enabled: boolean) => void} deps.onVimStateChanged
 */
function registerIpcHandlers(deps) {
  const { ipcMain, dialog, getWindow, workspace, toolchain, appInfo, onDirtyChanged, onVimStateChanged } = deps;
  const submissions = createSubmissionService({ request: apiClient.request });
  const tasks = createTaskService({ request: apiClient.request, baseDir: deps.tasksDir || path.join(os.homedir(), 'VimKod') });
  // Poslednji folder iz dijaloga. Od Electron 43 dijalog bez defaultPath otvara
  // "Downloads", pa sami pamtimo gde je korisnik bio.
  let lastDirectory = appInfo.examplesDir;

  const { registerCommentHandlers } = require('./comment-service'); // uz ostale require
  const { registerMySolutionHandlers } = require('./my-solutions-service');



  /** ipcMain.handle sa proverom pošiljaoca. Bačena greška stiže u renderer kao odbijen Promise. */
  const handle = (channel, fn) =>
      ipcMain.handle(channel, async (event, ...args) => {
        if (!isTrustedSender(event)) throw new Error(`IPC poziv '${channel}' iz nepoznatog izvora je odbijen.`);
        return fn(...args);
      });
  /** ipcMain.on sa proverom pošiljaoca (za jednosmerne poruke). */
  const on = (channel, fn) =>
      ipcMain.on(channel, (event, ...args) => {
        if (isTrustedSender(event)) fn(...args);
      });

  // ---- Informacije o aplikaciji -------------------------------------------------
  handle('app:get-info', () => appInfo);

  // ---- Dijalozi (korisnik bira — tek tada main proces DOZVOLJAVA putanju) --------
  handle('dialog:open-folder', async () => {
    const result = await dialog.showOpenDialog(getWindow(), {
      title: 'Otvori folder',
      defaultPath: lastDirectory,
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const dir = result.filePaths[0];
    workspace.allowDirectory(dir);
    lastDirectory = dir;
    return { path: dir, name: path.basename(dir) || dir };
  });

  handle('dialog:open-file', async () => {
    const result = await dialog.showOpenDialog(getWindow(), {
      title: 'Otvori fajl',
      defaultPath: lastDirectory,
      properties: ['openFile'],
      filters: [
        { name: 'Java', extensions: ['java'] },
        { name: 'Svi fajlovi', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const file = result.filePaths[0];
    workspace.allowFile(file);
    lastDirectory = path.dirname(file);
    return { path: file, content: await workspace.readTextFile(file) };
  });

  handle('dialog:save-as', async (suggestedName, content) => {
    const result = await dialog.showSaveDialog(getWindow(), {
      title: 'Sačuvaj kao',
      defaultPath: path.join(lastDirectory, String(suggestedName || 'Main.java')),
      filters: [
        { name: 'Java', extensions: ['java'] },
        { name: 'Svi fajlovi', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePath) return null;
    workspace.allowFile(result.filePath);
    lastDirectory = path.dirname(result.filePath);
    await workspace.writeTextFile(result.filePath, content);
    return result.filePath;
  });

  // ---- Fajl sistem (samo unutar dozvoljenih putanja — vidi workspace.js) ---------
  handle('fs:read-directory', (dir) => workspace.listDirectory(dir));
  handle('fs:read-file', (file) => workspace.readTextFile(file));
  handle('fs:write-file', (file, content) => workspace.writeTextFile(file, content));

  // ---- Java -----------------------------------------------------------------------
  handle('java:detect', (refresh) => toolchain.detect({ refresh: !!refresh }));

  handle('java:check', (file) => toolchain.check(workspace.assertAllowed(file)));

  handle('java:run', (file) => {
    const target = workspace.assertAllowed(file);
    return toolchain.run(target, (event) => {
      // Događaji stižu dok program radi -> šaljemo ih prozoru (varijanta 3).
      const win = getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('java:run-event', event);
    });
  });

  on('java:stop', () => toolchain.stop());
  on('java:stdin', (text) => {
    if (typeof text === 'string') toolchain.writeStdin(text);
  });
  on('java:stdin-close', () => toolchain.closeStdin());

  // ---- Server (token ostaje u main procesu) ---------------------------------------
  /*handle('api:login', (email, lozinka) => apiClient.login(email, lozinka));
  handle('api:logout', () => apiClient.logout());
  registerTeacherHandlers(handle, apiClient.request, workspace, deps.tasksDir || path.join(os.homedir(), 'VimKod'));
*/
  let examTerm = null;
  let examFolder = null;
  handle('api:login', (email, lozinka) => { examTerm = null; return apiClient.login(email, lozinka); });
  handle('api:logout', () => { examTerm = null; return apiClient.logout(); });
  handle('student:from-env', () => readStudentEnv());
  registerTeacherHandlers(handle, apiClient.request, workspace, deps.tasksDir || path.join(os.homedir(), 'VimKod'));
  registerCommentHandlers(handle, apiClient.request);
  registerMySolutionHandlers(handle, apiClient.request, workspace, deps.tasksDir || path.join(os.homedir(), 'VimKod'));

  //let examFolder = null;
  let lastSent = '';
  handle('exam:remaining', async () => {
    if (!examTerm) return null;
    const res = await apiClient.request(`/api/preuzimanje/preostalo?terminId=${examTerm}`);
    return (await res.json()).sekunde;
  });
  handle('task:auto-submit', async () => {
    if (!examTerm || !examFolder) return null;
    const signature = examFolder + collectFiles(examFolder)
        .map((f) => { const s = fs.statSync(f.full); return `|${f.rel}:${s.size}:${s.mtimeMs}`; }).join('');
    if (signature === lastSent) return null; // nema izmena
    const result = await submissions.submit(examFolder);
    lastSent = signature;
    return result;
  });

  // ---- Student: preuzimanje zadatka (server -> ZIP -> folder na disku) -------------
  /*handle('task:download', async (terminId, brGrupe) => {
    const result = await tasks.download(terminId, brGrupe);
    workspace.allowDirectory(result.path); // tek sada renderer sme da čita i piše u taj folder
    handle('api:login', (email, lozinka) => { examTerm = null; return apiClient.login(email, lozinka); });
    handle('api:logout', () => { examTerm = null; return apiClient.logout(); });
    return result;
  });*/
  handle('task:download', async (terminId, brGrupe) => {
    const result = await tasks.download(terminId, brGrupe);
    workspace.allowDirectory(result.path);
    examTerm = result.terminId;
    examFolder = result.path;
    return result;
  });

  // ---- Student: predaja rešenja (folder -> ZIP -> server) ---------------------------
  // Folder mora da bude dozvoljen (preuzet ili otvoren kroz dijalog); meta fajl proverava servis.
  handle('task:submit', (folder) => submissions.submit(workspace.assertAllowed(folder)));

  // ---- Stanje prozora ---------------------------------------------------------------
  on('app:set-dirty', (dirty) => onDirtyChanged(!!dirty));
  on('app:vim-state', (enabled) => onVimStateChanged(!!enabled));
}

module.exports = { registerIpcHandlers, isTrustedSender };