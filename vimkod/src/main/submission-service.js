/**
 * submission-service.js — student: pakovanje projekta u ZIP i predaja na server
 *
 * Ne zavisi od Electrona (kao task-service.js): `request` dolazi spolja.
 *
 * Pravila:
 *  - Predaje se samo folder koji je preuzet sa servera (ima .vimkod-task.json
 *    sa zadatakId) — renderer ne može da natera main proces da pošalje bilo šta.
 *  - U ZIP ne ulaze skriveni fajlovi i folderi (.git, .idea...), build izlaz
 *    (out, build, target, node_modules) ni .class fajlovi. Simbolički linkovi
 *    se preskaču, da student ne bi poslao fajlove van projekta.
 *  - Ponovna predaja je dozvoljena do kraja termina: server menja staro rešenje.
 */
'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { META_FILE } = require('./task-service');

const SKIP_DIRS = new Set(['node_modules', 'target', 'out', 'build', '__pycache__']);
const SKIP_EXTENSIONS = new Set(['.class']);
const MAX_FILES = 5000;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024; // server prima do 100 MB, ostavljamo rezervu

/** Spisak fajlova za predaju: [{ full, rel }], rel sa kosom crtom (/). */
function collectFiles(root) {
    const files = [];
    const stack = [''];
    while (stack.length) {
        const relDir = stack.pop();
        const entries = fs.readdirSync(path.join(root, relDir), { withFileTypes: true });
        for (const e of entries) {
            if (e.name.startsWith('.')) continue;
            const rel = relDir ? `${relDir}/${e.name}` : e.name;
            if (e.isDirectory()) {
                if (!SKIP_DIRS.has(e.name)) stack.push(rel);
            } else if (e.isFile()) {
                if (SKIP_EXTENSIONS.has(path.extname(e.name).toLowerCase())) continue;
                files.push({ full: path.join(root, rel), rel });
                if (files.length > MAX_FILES) throw new Error(`Projekat ima previše fajlova (najviše ${MAX_FILES}).`);
            }
        }
    }
    return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** Pravi ZIP u memoriji. Vraća { buffer, fileCount, totalBytes }. */
function buildZip(root) {
    const files = collectFiles(root);
    if (files.length === 0) throw new Error('Nema fajlova za predaju.');
    const zip = new AdmZip();
    let total = 0;
    for (const f of files) {
        const data = fs.readFileSync(f.full);
        total += data.length;
        if (total > MAX_TOTAL_BYTES) {
            throw new Error('Projekat je prevelik (preko 50 MB). Obrišite generisane i nepotrebne fajlove.');
        }
        zip.addFile(f.rel, data);
    }
    return { buffer: zip.toBuffer(), fileCount: files.length, totalBytes: total };
}

async function readMeta(dir) {
    let meta;
    try {
        meta = JSON.parse(await fsp.readFile(path.join(dir, META_FILE), 'utf8'));
    } catch {
        throw new Error('Otvoreni folder nije zadatak preuzet sa servera. Prvo preuzmite zadatak (ikonica oblaka).');
    }
    if (!Number.isInteger(meta.zadatakId) || meta.zadatakId <= 0) throw new Error('Oštećen fajl sa podacima o zadatku. Preuzmite zadatak ponovo.');
    return meta;
}

/**
 * @param {object} deps
 * @param {(path: string, options?: object) => Promise<Response>} deps.request  (api-client.request)
 */
function createSubmissionService({ request }) {
    /** @returns {Promise<{predatiId:number, zadatakId:number, fileCount:number, sizeBytes:number, predatoU:string}>} */
    async function submit(dir) {
        const meta = await readMeta(dir);
        const { buffer, fileCount, totalBytes } = buildZip(dir);

        const form = new FormData();
        form.append('zadatakId', String(meta.zadatakId));
        form.append('resenje', new Blob([buffer], { type: 'application/zip' }), 'resenje.zip');

        // Server proverava: da li je zadatak preuzet i da li termin još traje.
        const res = await request('/api/predaja/save', { method: 'POST', body: form });
        const data = await res.json();
        return { predatiId: data.id, zadatakId: meta.zadatakId, fileCount, sizeBytes: totalBytes, predatoU: new Date().toISOString() };
    }

    return { submit };
}

module.exports = { createSubmissionService, buildZip, collectFiles };