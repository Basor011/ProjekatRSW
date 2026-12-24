/** review.js — nastavnik: izbor resenja po kriterijumima, pregled koda i unos poena. */
(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    VK.ReviewView = class ReviewView {
        constructor({ api, login, documents, explorer, layout }) {
            Object.assign(this, { api: api.teacher, login, documents, explorer, layout, rows: [] });
            const $ = VK.$;
            this.dialog = $('review-dialog');
            $('act-review').addEventListener('click', () => this.open());
            $('r-close').addEventListener('click', () => this.dialog.close());
            const on = (id, event, fn) => $(id).addEventListener(event, () => this._run(fn));
            on('r-subject', 'change', () => this._periods());
            on('r-period', 'change', () => this._terms());
            on('r-term', 'change', () => this._groups());
            on('r-group', 'change', () => this._load());
            on('r-ungraded', 'change', () => this._load());
            $('r-student').addEventListener('input', () => this._render());
            on('r-all', 'click', async () => {
                const rows = this._filtered();
                let folder = '';
                for (const r of rows) folder = (await this.api.openSolution($('r-term').value, r)).path;
                return rows.length ? `Preuzeto ${rows.length}. Poslednji folder: ${folder}` : 'Nema rešenja za preuzimanje.';
            });
        }

        open() {
            if (this.login.user?.uloga !== 'NASTAVNIK') return VK.toast('Prijavite se kao nastavnik.', 'warning');
            this.dialog.showModal();
            // ponovno otvaranje zadrzava izbor, da bi se posle pregleda odmah uneli poeni
            if (VK.$('r-term').value) return this._run(() => this._load());
            return this._run(async () => {
                VK.fillSelect(VK.$('r-subject'), 'Predmet', (await this.api.subjects()).map((s) => [s.id, s.naziv]));
                await this._periods();
            });
        }

        async _periods() {
            const id = VK.$('r-subject').value;
            const items = id ? await this.api.periods(id) : [];
            VK.fillSelect(VK.$('r-period'), 'Ispitni rok', items.map((r) => [r.id, r.naziv]));
            await this._terms();
        }

        async _terms() {
            const id = VK.$('r-period').value;
            const items = id ? await this.api.terms(id) : [];
            VK.fillSelect(VK.$('r-term'), 'Termin', items.map((t) => [t.id, VK.formatTerm(t)]));
            await this._groups();
        }

        async _groups() {
            const id = VK.$('r-term').value;
            const items = id ? await this.api.groups(id) : [];
            VK.fillSelect(VK.$('r-group'), 'Sve grupe', items.map((g) => [g.brojGrupe, `Grupa ${g.brojGrupe}`]));
            await this._load();
        }

        async _load() {
            const terminId = VK.$('r-term').value;
            this.rows = terminId ? await this.api.solutions({
                terminId, brGrupe: VK.$('r-group').value, samoNeocenjen: VK.$('r-ungraded').checked,
            }) : [];
            this._render();
        }

        _filtered() {
            const q = VK.$('r-student').value.trim().toLowerCase();
            return this.rows.filter((r) => (q.startsWith('#') ? `#${r.predatiId}` === q : `${r.ime} ${r.prezime} ${r.brIndeksa}`.toLowerCase().includes(q)));
        }

        _render() {
            const rows = this._filtered().map((r) => {
                const points = VK.el('input', { type: 'number', min: '0', step: '0.5', placeholder: 'poeni' });
                points.value = r.poeni ?? '';
                const button = (text, fn) => VK.el('button', { type: 'button', class: 'text-button', text, onclick: () => this._run(fn) });
                return VK.el('div', { class: 'solution' }, [
                    VK.el('span', { text: `#${r.predatiId} · G${r.brojGrupe} ${r.prezime} ${r.ime} (${r.brIndeksa})` }),
                    button('Otvori', () => this._open(r)),
                    points,
                    button('Sačuvaj', async () => {
                        if (points.value === '') throw new Error('Unesite poene.');
                        await this.api.grade(r.predatiId, points.value);
                        r.poeni = Number(points.value);
                        return `Sačuvano: #${r.predatiId} ${r.prezime} ${r.ime}, ${r.poeni}`;
                    }),
                ]);
            });
            VK.$('r-list').replaceChildren(...(rows.length ? rows : [VK.el('p', { class: 'info', text: 'Nema predatih rešenja za ovaj izbor.' })]));
        }

        async _open(r) {
            const result = await this.api.openSolution(VK.$('r-term').value, r);
            this.dialog.close();
            await this.explorer.setRoot(result.path, result.name);
            this.layout.toggleSidebar(true);
            if (result.openFile) await this.documents.open(result.openFile);
        }

        async _run(action) {
            const message = VK.$('r-message');
            message.textContent = '';
            try {
                message.textContent = (await action()) || '';
            } catch (err) {
                message.textContent = VK.errorMessage(err);
            }
        }
    };
})();