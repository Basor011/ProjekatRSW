// Nastavnicki pozivi (i lista aktivnih termina za studenta). Renderer ne bira putanju na serveru.
'use strict';

const { buildZip } = require('./submission-service');

const id = (v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) throw new Error('Neispravan izbor.');
    return n;
};

function registerTeacherHandlers(handle, request, workspace) {
    const get = async (url) => (await request(url)).json();
    handle('task:terms', () => get('/api/preuzimanje/termini'));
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