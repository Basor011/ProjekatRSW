'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { createSubmissionService, buildZip } = require('../src/main/submission-service');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vimkod-sub-'));
function project(extra = {}) {
    const dir = tmp();
    const files = {
        '.vimkod-task.json': JSON.stringify({ zadatakId: 7, terminId: 1, brGrupe: 101 }),
        'src/Main.java': 'class Main {}',
        'src/Zadatak čšđ.txt': 'ćirilica? ne, latinica',
        'src/Main.class': 'binarno',
        'build/izlaz.txt': 'x',
        '.git/config': 'x',
        ...extra,
    };
    for (const [name, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        fs.writeFileSync(path.join(dir, name), text);
    }
    return dir;
}
const names = (buffer) => new AdmZip(buffer).getEntries().map((e) => e.entryName).sort();

test('ZIP sadrži izvorni kod, a ne meta fajl, build izlaz, .class i skrivene foldere', () => {
    const { buffer, fileCount } = buildZip(project());
    assert.deepEqual(names(buffer), ['src/Main.java', 'src/Zadatak čšđ.txt']);
    assert.equal(fileCount, 2);
});

test('predaja šalje zadatakId i ZIP pod imenom resenje', async () => {
    let call;
    const svc = createSubmissionService({
        request: async (url, options) => {
            call = { url, options };
            return new Response(JSON.stringify({ id: 42 }), { status: 201 });
        },
    });
    const r = await svc.submit(project());
    assert.equal(call.url, '/api/predaja/save');
    assert.equal(call.options.method, 'POST');
    assert.equal(call.options.body.get('zadatakId'), '7');
    const part = call.options.body.get('resenje');
    assert.equal(part.name, 'resenje.zip');
    assert.deepEqual(names(Buffer.from(await part.arrayBuffer())), ['src/Main.java', 'src/Zadatak čšđ.txt']);
    assert.equal(r.predatiId, 42);
    assert.equal(r.fileCount, 2);
});

test('folder koji nije preuzet sa servera se ne predaje', async () => {
    const dir = project();
    fs.rmSync(path.join(dir, '.vimkod-task.json'));
    const svc = createSubmissionService({ request: async () => assert.fail('ne sme da zove server') });
    await assert.rejects(() => svc.submit(dir), /nije zadatak preuzet/);
});

test('prazan projekat i greška servera (termin istekao)', async () => {
    const empty = tmp();
    fs.writeFileSync(path.join(empty, '.vimkod-task.json'), JSON.stringify({ zadatakId: 1 }));
    const svc = createSubmissionService({ request: async () => { throw new Error('Termin je istekao'); } });
    await assert.rejects(() => svc.submit(empty), /Nema fajlova/);
    await assert.rejects(() => svc.submit(project()), /Termin je istekao/);
});

test('simbolički link ka fajlu van projekta se preskače', (t) => {
    const outside = path.join(tmp(), 'tajna.txt');
    fs.writeFileSync(outside, 'tajna');
    const dir = project();
    try {
        fs.symlinkSync(outside, path.join(dir, 'link.txt'));
    } catch {
        return t.skip('simboličke linkove nije moguće napraviti na ovom sistemu');
    }
    assert.ok(!names(buildZip(dir).buffer).includes('link.txt'));
});