/** my-solutions.js — student: spisak predatih rešenja i otvaranje sa komentarima. */
(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    VK.MySolutionsView = class MySolutionsView {
        constructor({ api, documents, explorer, layout }) {
            const dialog = VK.$('mine-dialog');
            const list = VK.$('m-list');
            const message = VK.$('m-message');
            const run = async (action) => {
                message.textContent = '';
                try {
                    await action();
                } catch (err) {
                    message.textContent = VK.errorMessage(err);
                }
            };
            const open = (r) => run(async () => {
                const result = await api.mySolutions.open(r.predatiId);
                dialog.close();
                // Ako je fajl već otvoren u tabu, zatvaramo ga da se učita predata verzija.
                for (const doc of [...documents.docs]) {
                    if (doc.path?.startsWith(result.path)) documents.close(doc, { force: true });
                }
                await explorer.setRoot(result.path, result.name);
                layout.toggleSidebar(true);
                if (result.openFile) await documents.open(result.openFile);
            });

            VK.$('m-close').addEventListener('click', () => dialog.close());
            VK.$('act-mine').addEventListener('click', () => {
                list.replaceChildren();
                dialog.showModal();
                run(async () => {
                    const rows = await api.mySolutions.list();
                    if (!rows.length) message.textContent = 'Nemate predatih rešenja.';
                    list.replaceChildren(...rows.map((r) => VK.el('div', { class: 'solution' }, [
                        VK.el('span', { text: `${r.predmet}, ${r.rok}: ${r.zadatak} (${r.poeni ?? 'nije ocenjeno'})` }),
                        VK.el('button', { type: 'button', class: 'text-button', text: 'Otvori', onclick: () => open(r) }),
                    ])));
                });
            });
        }
    };
})();