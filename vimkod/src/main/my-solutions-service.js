'use strict';
const path = require('node:path');
const fsp = require('node:fs/promises');
const { extractZip, findMainFile } = require('./task-service');

const id = (v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) throw new Error('Neispravan izbor.');
    return n;
};

function registerMySolutionHandlers(handle, request, workspace, baseDir) {
    handle('mine:list', async () => (await request('/api/moja-resenja')).json());
    handle('mine:open', async (predatiId) => {
        const n = id(predatiId);
        const zip = Buffer.from(await (await request(`/api/moja-resenja/${n}/preuzmi`)).arrayBuffer());
        const name = `predato-${n}`;
        const dir = path.join(baseDir, 'moja-resenja', name);
        await fsp.rm(dir, { recursive: true, force: true }); // uvek predata verzija
        await fsp.mkdir(dir, { recursive: true });
        extractZip(zip, dir);
        workspace.allowDirectory(dir);
        return { path: dir, name, openFile: findMainFile(dir) };
    });
}

module.exports = { registerMySolutionHandlers };