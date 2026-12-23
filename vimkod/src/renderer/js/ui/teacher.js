/** teacher.js — nastavnik: dodela zadatka i spisak prijavljenih (CSV ili rucno po indeksu). */
(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    /** Popunjava <select>; prva stavka je prazna, pa "required" trazi izbor. */
    VK.fillSelect = (select, placeholder, items = []) => {
        select.replaceChildren(
            VK.el('option', { value: '', text: placeholder }),
            ...items.map(([value, text]) => VK.el('option', { value, text })),
        );
        select.disabled = items.length === 0;
    };
    VK.formatTerm = (t) => {
        const opt = { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' };
        return `${new Date(t.pocetak).toLocaleString('sr-Latn-RS', opt)} – ${new Date(t.kraj).toLocaleTimeString('sr-Latn-RS', opt)}`;
    };

    /** "email", "SI 1/2021" ili kolone smer;broj;godina. Zaglavlje (bez cifara i @) se preskace. */
    function parseCsv(text) {
        return text.split(/\r?\n/).filter((l) => /[\d@]/.test(l)).map((line) => {
            const cells = line.split(/[;,\t]/).map((c) => c.trim().replace(/^"|"$/g, ''));
            return cells.find((c) => c.includes('@'))
                || cells.find((c) => /^[A-Za-z]+[\s-]*\d+\s*\/\s*\d{2,4}$/.test(c))
                || (cells.length >= 3 ? `${cells[0]} ${cells[1]}/${cells[2]}` : line.trim());
        });
    }

    VK.TeacherView = class TeacherView {
        constructor({ api, login, documents, explorer }) {
            this.documents = documents;
            this.explorer = explorer;
            this.api = api.teacher;
            this.login = login;
            document.body.insertAdjacentHTML('beforeend', `
        <dialog id="teacher-dialog" class="login wide">
          <h3>Zadaci i spisak prijavljenih</h3>
          <select id="t-subject"></select><select id="t-period"></select><select id="t-term"></select>
          <form id="t-task-form">
            <h4>Zadatak za grupu</h4>
            <select id="t-group" required></select>
            <input id="t-name" placeholder="Naziv zadatka" required>
            <input id="t-desc" placeholder="Opis (nije obavezan)">
            <label><input id="t-use-open" type="checkbox"> <span id="t-open-name"></span></label>
            <input id="t-zip" type="file" accept=".zip" required>
            <button type="submit" class="text-button">Postavi zadatak</button>
          </form>
          <h4>Prijavljeni za termin</h4>
          <p id="t-registered" class="info"></p>
          <label>Učitaj CSV <input id="t-csv" type="file" accept=".csv,.txt"></label>
          <div class="row"><input id="t-index" placeholder="Indeks, npr. SI 1/2021">
            <button type="button" id="t-add" class="text-button">Dodaj</button></div>
          <textarea id="t-list" rows="5" placeholder="Jedan student po redu (indeks ili email)"></textarea>
          <button type="button" id="t-save" class="text-button">Sačuvaj spisak</button>
          <p id="t-message" role="status"></p>
          <button type="button" id="t-close" class="text-button">Zatvori</button>
        </dialog>`);
            const $ = VK.$;
            this.dialog = $('teacher-dialog');
            $('act-teacher').addEventListener('click', () => this.open());
            $('t-close').addEventListener('click', () => this.dialog.close());
            $('t-subject').addEventListener('change', () => this._run(() => this._periods()));
            $('t-period').addEventListener('change', () => this._run(() => this._terms()));
            $('t-term').addEventListener('change', () => this._run(() => this._termData()));
            $('t-use-open').addEventListener('change', () => this._syncSource());
            $('t-task-form').addEventListener('submit', (e) => {
                e.preventDefault();
                this._run(async () => {
                    const source = $('t-use-open').checked ? await this._openFolder() : await this._zipFile();
                    if (!source) return '';
                    await this.api.addTask({
                        grupaId: $('t-group').value, naziv: $('t-name').value.trim(), opis: $('t-desc').value.trim(),
                        ...source,
                    });
                    e.target.reset();
                    this._syncSource();
                    await this._termData();
                    return 'Zadatak je postavljen.';
                });
            });
            const append = (lines) => {
                const list = $('t-list');
                list.value = [...list.value.split('\n'), ...lines].map((l) => l.trim()).filter(Boolean).join('\n');
            };
            const addIndex = () => {
                append([$('t-index').value]);
                $('t-index').value = '';
            };
            $('t-add').addEventListener('click', addIndex);
            $('t-index').addEventListener('keydown', (e) => e.key === 'Enter' && addIndex());
            $('t-csv').addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (file) append(parseCsv(await file.text()));
                e.target.value = '';
            });
            $('t-save').addEventListener('click', () => this._run(async () => {
                const items = $('t-list').value.split('\n').filter((l) => l.trim());
                if (!$('t-term').value || !items.length) throw new Error('Izaberite termin i dodajte bar jednog studenta.');
                const r = await this.api.addStudents($('t-term').value, items);
                $('t-list').value = r.nepronadjeniEmailovi.join('\n');
                await this._termData();
                const missing = r.nepronadjeniEmailovi.length;
                return `Upisano: ${r.uneto}, već prijavljeni: ${r.vecPrijavljeni}${missing ? `, nisu pronađeni: ${missing} (ostali su u polju)` : ''}.`;
            }));
        }

        open() {
            if (this.login.user?.uloga !== 'NASTAVNIK') return VK.toast('Prijavite se kao nastavnik.', 'warning');
            this.dialog.showModal();
            const root = this.explorer.root;
            VK.$('t-open-name').textContent = root ? `Postavi otvoreni folder „${root.name}”` : 'Nijedan folder nije otvoren';
            VK.$('t-use-open').disabled = !root;
            this._syncSource();
            return this._run(async () => {
                VK.fillSelect(VK.$('t-subject'), 'Predmet', (await this.api.subjects()).map((s) => [s.id, s.naziv]));
                await this._periods();
            });
        }

        _syncSource() {
            const useOpen = VK.$('t-use-open').checked;
            VK.$('t-zip').disabled = useOpen;
        }

        async _zipFile() {
            const file = VK.$('t-zip').files[0];
            return { fileName: file.name, data: await file.arrayBuffer() };
        }

        /** Čuva izmene, jer se pakuje ono što je na disku. */
        async _openFolder() {
            const root = this.explorer.root;
            if (!window.confirm(`Postaviti ceo folder "${root.name}" kao zadatak? Studenti dobijaju sve fajlove iz njega.`)) return null;
            for (const doc of [...this.documents.docs]) {
                if (doc.path && this.documents.isDirty(doc)) await this.documents.save(doc);
            }
            return { folder: root.path };
        }

        async _periods() {
            const id = VK.$('t-subject').value;
            const items = id ? await this.api.periods(id) : [];
            VK.fillSelect(VK.$('t-period'), 'Ispitni rok', items.map((r) => [r.id, `${r.naziv} (${r.tipRoka.toLowerCase()})`]));
            await this._terms();
        }

        async _terms() {
            const id = VK.$('t-period').value;
            const items = id ? await this.api.terms(id) : [];
            VK.fillSelect(VK.$('t-term'), 'Termin', items.map((t) => [t.id, VK.formatTerm(t)]));
            await this._termData();
        }

        async _termData() {
            const id = VK.$('t-term').value;
            const [groups, students] = id ? await Promise.all([this.api.groups(id), this.api.students(id)]) : [[], []];
            VK.fillSelect(VK.$('t-group'), 'Grupa', groups.map((g) => [g.id, `Grupa ${g.brojGrupe}${g.zadaciIds.length ? ' (već ima zadatak)' : ''}`]));
            VK.$('t-registered').textContent = students.length
                ? students.map((s) => `${s.smer} ${s.brIndeksa}/${s.godinaUpisa} ${s.ime} ${s.prezime}`).join('; ')
                : (id ? 'Još niko nije prijavljen.' : '');
        }

        async _run(action) {
            const message = VK.$('t-message');
            message.textContent = '';
            try {
                message.textContent = (await action()) || '';
            } catch (err) {
                message.textContent = VK.errorMessage(err);
            }
        }
    };
})();