// Nastavnicki pozivi (i lista aktivnih termina za studenta). Renderer ne bira putanju na serveru.
'use strict';

const path = require('node:path');
const fsp = require('node:fs/promises');
const { buildZip } = require('./submission-service');
const { extractZip, findMainFile } = require('./task-service');

const id = (v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) throw new Error('Neispravan izbor.');
    return n;
};

function registerTeacherHandlers(handle, request, workspace, baseDir) {
    handle('teacher:solutions', (c) => request(`/api/resenja?${new URLSearchParams({
        terminId: id(c.terminId), samoPredat: true, samoNeocenjen: !!c.samoNeocenjen,
        ...(c.brGrupe ? { brGrupe: id(c.brGrupe) } : {}),
    })}`).then((res) => res.json()));
    handle('teacher:grade', async (predatiId, poeni) => {
        const n = Number(poeni);
        if (!Number.isFinite(n) || n < 0) throw new Error('Poeni moraju biti broj od 0 naviše.');
        await request(`/api/ocenjivanje/${id(predatiId)}/poeni?poeni=${n}`, { method: 'PUT' });
    });
    handle('teacher:open-solution', async (terminId, r) => {
        const zip = Buffer.from(await (await request(`/api/resenja/${id(r.predatiId)}/preuzmi`)).arrayBuffer());
        const who = `${r.prezime}_${r.ime}_${r.brIndeksa}`.replace(/[^\p{L}\p{N}_]/gu, '');
        const name = `${who}_${id(r.predatiId)}`;
        const dir = path.join(baseDir, 'resenja', `termin-${id(terminId)}`, `grupa-${id(r.brojGrupe)}`, name);
        await fsp.rm(dir, { recursive: true, force: true }); // uvek poslednja predata verzija
        await fsp.mkdir(dir, { recursive: true });
        extractZip(zip, dir);
        // Posle raspakivanja, da student ne moze iz ZIP-a da podmetne tudji ID.
        await fsp.writeFile(path.join(dir, '.vimkod-resenje.json'), JSON.stringify({
            predatiId: r.predatiId, ime: r.ime, prezime: r.prezime, brIndeksa: r.brIndeksa, poeni: r.poeni,
        }));
        workspace.allowDirectory(dir);
        return { path: dir, name, openFile: findMainFile(dir) };
    });

    const get = async (url) => (await request(url)).json();
    handle('task:terms', async () => {
        const terms = await get('/api/preuzimanje/termini');
        console.log('TERMINI:', JSON.stringify(terms, null, 2));
        return terms;
    });
    handle('teacher:subjects', () => get('/api/predmet/all'));
    handle('teacher:periods', (p) => get(`/api/rokovi/${id(p)}`));
    handle('teacher:terms', (r) => get(`/api/termini/rok/${id(r)}`));
    handle('teacher:groups', (t) => get(`/api/grupe/termin/${id(t)}`));
    handle('teacher:students', (t) => get(`/api/listaprijavljenih/${id(t)}`));
    handle('teacher:add-students', async (terminId, stavke) =>
        (await request('/api/listaprijavljenih/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ terminId: id(terminId), emailovi: stavke.map(String) }),
        })).json());
    handle('teacher:add-task', async ({ grupaId, naziv, opis, fileName, data, folder }) => {
        // Otvoreni folder pakuje main proces, i to samo ako je dozvoljen u workspace-u.
        if (folder) {
            data = buildZip(workspace.assertAllowed(folder)).buffer;
            fileName = 'zadatak.zip';
        }
        const form = new FormData();
        form.append('grupaId', String(id(grupaId)));
        form.append('naziv', String(naziv));
        form.append('opis', String(opis || ''));
        form.append('file', new Blob([data], { type: 'application/zip' }), String(fileName));
        await request('/api/zadacizaizradu/add', { method: 'POST', body: form });
    });
}

module.exports = { registerTeacherHandlers };