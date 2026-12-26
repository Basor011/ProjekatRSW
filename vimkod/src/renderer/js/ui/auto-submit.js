/** auto-submit.js — čuva rad na disk i povremeno ga šalje serveru tokom termina. */
(function () {
    'use strict';
    const VK = window.VimKod;
    const api = window.electronAPI;
    const SEND_EVERY_MS = 2 * 60 * 1000; // interval automatskog slanja
    const TASK_FILE = /[\\/]termin-\d+-grupa-\d+[\\/]/;
    let lastSend = Date.now();
    let busy = false;
    let failing = false;

    /** Tiho čuvanje (bez obaveštenja i javac provere), da pad aplikacije ne odnese kod. */
    async function autoSave(documents) {
        for (const doc of documents.docs) {
            if (!doc.path || !TASK_FILE.test(doc.path) || !documents.isDirty(doc)) continue;
            const version = doc.model.getAlternativeVersionId();
            await api.writeFile(doc.path, doc.model.getValue());
            doc.savedVersionId = version;
            doc.wasDirty = documents.isDirty(doc);
            documents.emit('dirty-changed', doc);
        }
    }

    setInterval(async () => {
        const documents = VK.app?.documents;
        if (busy || !documents) return;
        busy = true;
        try {
            await autoSave(documents);
            const remaining = await api.examRemaining();
            if (remaining === null || remaining <= 0) return;
            // U poslednjem minutu šaljemo čim ima izmena.
            if (remaining > 60 && Date.now() - lastSend < SEND_EVERY_MS) return;
            const result = await api.autoSubmit();
            lastSend = Date.now();
            failing = false;
            if (result) VK.toast('Rešenje je automatski poslato.', 'success', 2000);
        } catch (err) {
            if (!failing) VK.toast(`Automatsko slanje nije uspelo, pokušavam ponovo. ${VK.errorMessage(err)}`, 'warning', 8000);
            failing = true;
        } finally {
            busy = false;
        }
    }, 5000);
})();