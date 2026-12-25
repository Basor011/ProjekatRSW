'use strict';

const id = (v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) throw new Error('Neispravan izbor.');
    return n;
};
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function registerCommentHandlers(handle, request) {
    const base = '/api/ocenjivanje';
    const get = async (url) => (await request(url)).json();
    handle('comments:list', (predatiId) => get(`${base}/${id(predatiId)}/komentari`));
    handle('comments:mine', (predatiId) => get(`/api/moja-resenja/${id(predatiId)}/komentari`));
    handle('comments:add', async (c) => {
        await request(`${base}/komentar`, json('POST', {
            predatiZadatakId: id(c.predatiId), path: String(c.path),
            pocetniRed: id(c.pocetniRed), krajnjiRed: id(c.krajnjiRed), komentar: String(c.tekst),
        }));
    });
    handle('comments:update', async (komentarId, tekst) => {
        await request(`${base}/komentar/${id(komentarId)}`, json('PUT', { komentar: String(tekst) }));
    });
    handle('comments:remove', async (komentarId) => {
        await request(`${base}/komentar/${id(komentarId)}`, { method: 'DELETE' });
    });
}

module.exports = { registerCommentHandlers };