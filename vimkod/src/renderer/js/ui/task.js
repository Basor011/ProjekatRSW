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
            this.submit = VK.$('task-submit');

            VK.$('task-cancel').addEventListener('click', () => this.dialog.close());
            VK.$('task-form').addEventListener('submit', (e) => {
                e.preventDefault();
                this._download();
            });
        }

        open() {
            const user = this.login.user;
            if (!user) return VK.toast('Prvo se prijavite (ikonica naloga levo).', 'warning');
            if (user.uloga !== 'STUDENT') return VK.toast('Zadatak preuzima student. Prijavljeni ste kao nastavnik.', 'warning');
            VK.$('task-user').textContent = `Student: ${user.email}`;
            this.message.textContent = '';
            this.dialog.showModal();
            return undefined;
        }

        async _download() {
            this.message.textContent = 'Preuzimam…';
            this.submit.disabled = true;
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
                this.submit.disabled = false;
            }
        }
    };
})();