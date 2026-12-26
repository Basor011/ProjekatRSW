/**
 * task.js — dijalog "Prijava na polaganje": student unosi termin i grupu,
 * main proces preuzima ZIP i raspakuje ga, a ovde se projekat otvara u editoru.
 */
(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    VK.TaskView = class TaskView {
        constructor({ api, login, documents, explorer, layout }) {
            this.api = api;
            this.login = login;
            this.documents = documents;
            this.explorer = explorer;
            this.layout = layout;
            this.dialog = VK.$('task-dialog');
            this.message = VK.$('task-message');
            this.submitButton = VK.$('task-submit');
            this.submitting = false;

            VK.$('task-cancel').addEventListener('click', () => this.dialog.close());
            VK.$('task-form').addEventListener('submit', (e) => {
                e.preventDefault();
                this._download();
            });
            VK.$('task-termin').addEventListener('change', () => this._fillGroups());
        }

        /** Predaja: čuva izmenjene fajlove, pita za potvrdu i šalje folder koji je otvoren u Exploreru. */
        async submit() {
            const user = this.login.user;
            if (!user) return VK.toast('Prvo se prijavite (ikonica naloga levo).', 'warning');
            if (user.uloga !== 'STUDENT') return VK.toast('Rešenje predaje student. Prijavljeni ste kao nastavnik.', 'warning');
            const root = this.explorer.root;
            if (!root) return VK.toast('Otvorite folder sa zadatkom (ikonica oblaka sa strelicom nadole).', 'warning');
            if (this.submitting) return undefined;
            // eslint-disable-next-line no-alert
            if (!window.confirm(`Predati rešenje iz foldera "${root.name}"?\n\nPonovna predaja do kraja termina zamenjuje prethodnu.`)) return undefined;

            this.submitting = true;
            try {
                // Šalje se ono što je na disku, pa prvo čuvamo sve izmene (fajlovi bez putanje se preskaču).
                for (const doc of [...this.documents.docs]) {
                    if (doc.path && this.documents.isDirty(doc)) await this.documents.save(doc);
                }
                const result = await this.api.submitTask(root.path);
                const kb = Math.max(1, Math.round(result.sizeBytes / 1024));
                VK.toast(
                    `Rešenje #${result.predatiId} je predato u ${new Date(result.predatoU).toLocaleTimeString('sr-Latn-RS')} (${result.fileCount} fajl(ova), ${kb} KB). Možete ga predati ponovo do kraja termina.`,
                    'success',
                    15000,
                );
            } catch (err) {
                VK.toast(`Predaja nije uspela: ${VK.errorMessage(err)}`, 'error', 8000);
            } finally {
                this.submitting = false;
            }
            return undefined;
        }

        /*open() {
            const user = this.login.user;
            if (!user) return VK.toast('Prvo se prijavite (ikonica naloga levo).', 'warning');
            if (user.uloga !== 'STUDENT') return VK.toast('Zadatak preuzima student. Prijavljeni ste kao nastavnik.', 'warning');
            VK.$('task-user').textContent = `Student: ${user.email}`;
            this.message.textContent = '';
            this.dialog.showModal();
            return undefined;
        }*/
        async open() {
            const user = this.login.user;
            if (!user) return VK.toast('Prvo se prijavite (ikonica naloga levo).', 'warning');
            if (user.uloga !== 'STUDENT') return VK.toast('Zadatak preuzima student. Prijavljeni ste kao nastavnik.', 'warning');

            const info = VK.$('task-user');
            info.textContent = `Student: ${user.email}`;
            this.message.textContent = 'Učitavam…';
            this.submitButton.disabled = true;
            this.terms = [];
            VK.fillSelect(VK.$('task-termin'), 'Izaberite termin');
            VK.fillSelect(VK.$('task-grupa'), 'Izaberite grupu');
            this.dialog.showModal();

            try {
                const [env, terms] = await Promise.all([this.api.studentFromEnv(), this.api.activeTerms()]);
                this.env = env;
                this.terms = terms.filter((t) => t.grupe.length); // samo termini koji imaju zadatak

                const name = [env.ime, env.prezime, env.indeks].filter(Boolean).join(' ');
                if (name) info.textContent = `Student: ${name} (${user.email})`;

                const time = (v) => new Date(v).toLocaleTimeString('sr-Latn-RS', { hour: '2-digit', minute: '2-digit' });
                VK.fillSelect(VK.$('task-termin'), 'Izaberite termin',
                    this.terms.map((t) => [t.id, `${t.predmet}, ${t.rok} (${time(t.pocetak)}–${time(t.kraj)})`]));
                this._fillGroups();

                if (env.email && env.email.toLowerCase() !== user.email.toLowerCase()) {
                    this.message.textContent = `Pažnja: na ovom računaru je podešen ${env.email}, a prijavljeni ste kao ${user.email}.`;
                } else {
                    this.message.textContent = this.terms.length ? '' : 'Trenutno nema aktivnih termina za vas.';
                }
                this.submitButton.disabled = !this.terms.length;
            } catch (err) {
                this.message.textContent = VK.errorMessage(err);
            }
            return undefined;
        }

        _fillGroups() {
            const terminId = Number(VK.$('task-termin').value);
            const groups = this.terms.find((t) => t.id === terminId)?.grupe ?? [];
            VK.fillSelect(VK.$('task-grupa'), 'Izaberite grupu', groups.map((g) => [g, `Grupa ${g}`]));
            if (groups.includes(this.env?.grupa)) VK.$('task-grupa').value = String(this.env.grupa);
        }

        async _download() {
            this.message.textContent = 'Preuzimam…';
            this.submitButton.disabled = true;
            try {
                const result = await this.api.downloadTask(Number(VK.$('task-termin').value), Number(VK.$('task-grupa').value));
                this.dialog.close();
                await this.explorer.setRoot(result.path, result.name);
                this.layout.toggleSidebar(true);
                if (result.openFile) await this.documents.open(result.openFile).catch((err) => console.warn(err));
                VK.toast(
                    result.resumed
                        ? 'Zadatak je već preuzet. Nastavljate rad, vaše izmene nisu prepisane.'
                        : `Zadatak preuzet (${result.fileCount} fajl(ova)): ${result.path}`,
                    'success',
                    6000,
                );
            } catch (err) {
                this.message.textContent = VK.errorMessage(err);
            } finally {
                this.submitButton.disabled = false;
            }
        }
    };
})();