/**
 * task-service.js — student: preuzimanje zadatka sa servera i raspakivanje na disk
 *
 * Ne zavisi od Electrona: zahtev (request) i folder (baseDir) se prosleđuju
 * spolja, pa se modul testira običnim Node testom (test/task-service.test.js).
 *
 * Pravila:
 *  - Zadatak se raspakuje u <baseDir>/termin-<id>-grupa-<broj>.
 *  - Ako folder već postoji (student je već počeo), NE prepisujemo ga: njegov rad
 *    ostaje, a server je svejedno pitan (provera prava i termina važi i za nastavak).
 *  - Raspakujemo ručno: odbijamo putanje koje beže iz foldera (zip-slip) i
 *    ograničavamo broj fajlova i ukupnu veličinu (zaštita od "zip bombe").
 */
'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const AdmZip = require('adm-zip');

const META_FILE = '.vimkod-task.json';
const MAX_ENTRIES = 5000;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;

/** Bezbedno raspakuje ZIP (Buffer) u folder `dir`. Vraća broj fajlova. */
function extractZip(buffer, dir) {
    let zip;
    try {
        zip = new AdmZip(buffer);
    } catch {
        throw new Error('Preuzeti fajl nije ispravan ZIP.');
    }
    const entries = zip.getEntries();
    if (entries.length > MAX_ENTRIES) throw new Error('ZIP sadrži previše fajlova.');
    const root = path.resolve(dir);
    let total = 0;
    let files = 0;
    for (const entry of entries) {
        const name = entry.entryName.replace(/\\/g, '/');
        const target = path.resolve(root, name);
        if (target !== root && !target.startsWith(root + path.sep)) throw new Error(`Nedozvoljena putanja u ZIP-u: ${name}`);
        if (entry.isDirectory) {
            fs.mkdirSync(target, { recursive: true });
            continue;
        }
        const data = entry.getData();
        total += data.length; // stvarna veličina, ne ona iz zaglavlja
        if (total > MAX_TOTAL_BYTES) throw new Error('ZIP je prevelik posle raspakivanja.');
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, data);
        files++;
    }
    return files;
}

/** Prvi .java fajl (Main.java ima prednost), da editor odmah ima šta da prikaže. */
function findMainFile(dir, depth = 0) {
    let first = null;
    let entries;
    try {
        entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
        return null;
    }
    for (const e of entries) {
        if (e.name.startsWith('.')) continue;
        const full = path.join(dir, e.name);
        if (e.isFile() && /\.java$/i.test(e.name)) {
            if (e.name === 'Main.java') return full;
            first = first || full;
        }
    }
    if (!first && depth < 6) {
        for (const e of entries) {
            if (e.isDirectory() && !e.name.startsWith('.')) {
                const found = findMainFile(path.join(dir, e.name), depth + 1);
                if (found) return found;
            }
        }
    }
    return first;
}

function toPositiveInt(value, label) {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) throw new Error(`${label} mora biti ceo pozitivan broj.`);
    return n;
}

/**
 * @param {object} deps
 * @param {(path: string, options?: object) => Promise<Response>} deps.request  (api-client.request)
 * @param {string} deps.baseDir  gde se čuvaju zadaci studenta
 */
function createTaskService({ request, baseDir }) {
    /** @returns {Promise<{path:string, name:string, zadatakId:number, terminId:number, brGrupe:number, resumed:boolean, fileCount:number, openFile:string|null}>} */
    async function download(terminIdRaw, brGrupeRaw) {
        const terminId = toPositiveInt(terminIdRaw, 'Termin');
        const brGrupe = toPositiveInt(brGrupeRaw, 'Grupa');

        // Server proverava: da li zadatak postoji, da li termin traje, da li je student na spisku.
        const res = await request(`/api/preuzimanje?terminId=${terminId}&brGrupe=${brGrupe}`);
        const zadatakId = Number(res.headers.get('X-Zadatak-Id'));
        if (!Number.isInteger(zadatakId) || zadatakId <= 0) throw new Error('Server nije poslao oznaku zadatka (X-Zadatak-Id).');
        const buffer = Buffer.from(await res.arrayBuffer());

        const name = `termin-${terminId}-grupa-${brGrupe}`;
        const dir = path.join(baseDir, name);
        const metaPath = path.join(dir, META_FILE);
        const meta = { zadatakId, terminId, brGrupe };

        let resumed = fs.existsSync(metaPath);
        let fileCount = 0;
        if (resumed) {
            await fsp.writeFile(metaPath, JSON.stringify(meta));
        } else {
            const tmp = dir + '.tmp';
            await fsp.rm(tmp, { recursive: true, force: true });
            await fsp.mkdir(tmp, { recursive: true });
            try {
                fileCount = extractZip(buffer, tmp);
                await fsp.writeFile(path.join(tmp, META_FILE), JSON.stringify(meta));
                await fsp.rm(dir, { recursive: true, force: true }); // ostatak neuspelog pokušaja, bez meta fajla
                await fsp.rename(tmp, dir);
            } catch (err) {
                await fsp.rm(tmp, { recursive: true, force: true });
                throw err;
            }
        }
        return { path: dir, name, zadatakId, terminId, brGrupe, resumed, fileCount, openFile: findMainFile(dir) };
    }

    return { download };
}

module.exports = { createTaskService, extractZip, findMainFile, META_FILE };