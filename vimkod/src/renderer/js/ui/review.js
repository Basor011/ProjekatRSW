/** review.js — nastavnik: izbor resenja po kriterijumima, pregled koda i unos poena. */
(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    VK.ReviewView = class ReviewView {
        constructor({ api, login, documents, explorer, layout }) {
            Object.assign(this, { files: api, api: api.teacher, login, documents, explorer, layout, rows: [] });
            const $ = VK.$;
            $('act-grade').addEventListener('click', () => this.openGrade());
            $('g-close').addEventListener('click', () => $('grade-dialog').close());
            $('g-form').addEventListener('submit', (e) => {
                e.preventDefault();
                this._gradeCurrent();
            });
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

        async openGrade() {
            if (this.login.user?.uloga !== 'NASTAVNIK') return VK.toast('Prijavite se kao nastavnik.', 'warning');
            this.current = await this._findCurrent();
            if (!this.current) return VK.toast('Otvoreni fajl ili folder nije preuzeto rešenje. Preuzmite ga preko „Rešenja i ocenjivanje”.', 'warning', 7000);
            const { meta } = this.current;
            VK.$('g-title').textContent = `#${meta.predatiId} · ${meta.prezime} ${meta.ime} (${meta.brIndeksa})`;
            VK.$('g-points').value = meta.poeni ?? '';
            VK.$('g-message').textContent = '';
            VK.$('grade-dialog').showModal();
            return undefined;
        }

        /** Folder rešenja se čita iz putanje (resenja/termin-X/grupa-Y/ime), bez probanja po roditeljima. */
        async _findCurrent() {
            const pattern = /^(.*[\\/]resenja[\\/]termin-\d+[\\/]grupa-\d+[\\/][^\\/]+)(?=[\\/]|$)/;
            for (const path of [this.documents.active?.path, this.explorer.root?.path]) {
                const match = path && pattern.exec(path);
                if (!match) continue;
                const file = VK.joinPath(match[1], '.vimkod-resenje.json');
                try {
                    return { file, meta: JSON.parse(await this.files.readFile(file)) };
                } catch {
                    /* rešenje preuzeto pre nego što je ID počeo da se zapisuje */
                }
            }
            return null;
        }

        async _gradeCurrent() {
            const { file, meta } = this.current;
            try {
                await this.api.grade(meta.predatiId, VK.$('g-points').value);
                meta.poeni = Number(VK.$('g-points').value);
                await this.files.writeFile(file, JSON.stringify(meta));
                VK.$('grade-dialog').close();
                VK.toast(`Sačuvano: #${meta.predatiId} ${meta.prezime} ${meta.ime}, ${meta.poeni}`, 'success');
            } catch (err) {
                VK.$('g-message').textContent = VK.errorMessage(err);
            }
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