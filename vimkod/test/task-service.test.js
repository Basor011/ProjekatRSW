'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { createTaskService, extractZip } = require('../src/main/task-service');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vimkod-task-'));
function zipOf(files) {
    const z = new AdmZip();
    for (const [name, text] of Object.entries(files)) z.addFile(name, Buffer.from(text));
    return z.toBuffer();
}
const fakeRequest = (buffer, id = '7') => async () =>
    new Response(buffer, { status: 200, headers: { 'X-Zadatak-Id': id } });

test('preuzimanje raspakuje zadatak, upisuje meta fajl i vraća fajl za otvaranje', async () => {
    const base = tmp();
    const svc = createTaskService({ request: fakeRequest(zipOf({ 'src/Main.java': 'class Main {}', 'README.txt': 'x' })), baseDir: base });
    const r = await svc.download(2, 101);
    assert.equal(r.zadatakId, 7);
    assert.equal(r.resumed, false);
    assert.equal(r.fileCount, 2);
    assert.equal(path.basename(r.openFile), 'Main.java');
    assert.equal(fs.readFileSync(path.join(r.path, 'src', 'Main.java'), 'utf8'), 'class Main {}');
    assert.equal(JSON.parse(fs.readFileSync(path.join(r.path, '.vimkod-task.json'), 'utf8')).zadatakId, 7);
});

test('ponovno preuzimanje NE prepisuje studentov rad', async () => {
    const base = tmp();
    const svc = createTaskService({ request: fakeRequest(zipOf({ 'Main.java': 'original' })), baseDir: base });
    const first = await svc.download(1, 101);
    fs.writeFileSync(path.join(first.path, 'Main.java'), 'moje izmene');
    const second = await svc.download(1, 101);
    assert.equal(second.resumed, true);
    assert.equal(fs.readFileSync(path.join(second.path, 'Main.java'), 'utf8'), 'moje izmene');
});

test('zip-slip (../) se odbija i ne ostavlja ništa iza sebe', async () => {
    const base = tmp();
    const evil = new AdmZip();
    evil.addFile('ok.txt', Buffer.from('a'));
    evil.addFile('x/../../../pobegao.txt', Buffer.from('b'));
    // adm-zip normalizuje ime pri dodavanju, pa ga postavljamo direktno
    evil.getEntries()[1].entryName = '../pobegao.txt';
    const svc = createTaskService({ request: fakeRequest(evil.toBuffer()), baseDir: base });
    await assert.rejects(() => svc.download(1, 101), /Nedozvoljena putanja/);
    assert.equal(fs.existsSync(path.join(base, 'pobegao.txt')), false);
    assert.equal(fs.existsSync(path.join(base, 'termin-1-grupa-101')), false);
    assert.equal(fs.existsSync(path.join(base, 'termin-1-grupa-101.tmp')), false);
});

test('greška servera (409) se prosleđuje kao poruka, a folder se ne pravi', async () => {
    const base = tmp();
    const svc = createTaskService({ request: async () => { throw new Error('Student nije na spisku za polaganje'); }, baseDir: base });
    await assert.rejects(() => svc.download(1, 101), /nije na spisku/);
    assert.deepEqual(fs.readdirSync(base), []);
});

test('neispravan unos i ZIP', async () => {
    const svc = createTaskService({ request: fakeRequest(Buffer.from('nije zip')), baseDir: tmp() });
    await assert.rejects(() => svc.download('abc', 1), /ceo pozitivan broj/);
    await assert.rejects(() => svc.download(1, 101), /ZIP/);
    const noId = createTaskService({ request: async () => new Response(zipOf({ 'a.txt': 'x' })), baseDir: tmp() });
    await assert.rejects(() => noId.download(1, 101), /X-Zadatak-Id/);
});

test('extractZip: previše fajlova', () => {
    const z = new AdmZip();
    for (let i = 0; i < 5001; i++) z.addFile(`f${i}.txt`, Buffer.from('x'));
    assert.throws(() => extractZip(z.toBuffer(), tmp()), /previše/);
});