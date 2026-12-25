(function () {
    'use strict';
    const VK = (window.VimKod = window.VimKod || {});

    VK.LoginView = class LoginView {
        constructor({ api }) {
            this.user = null;
            const dialog = VK.$('login-dialog');
            const message = VK.$('login-message');
            const password = VK.$('login-password');
            const logout = VK.$('login-logout');
            this._showButtons();

            VK.$('act-account').addEventListener('click', async () => {
                message.textContent = '';
                logout.hidden = !this.user;
                dialog.showModal();
                const email = VK.$('login-email');
                if (this.user || email.value) return;
                const env = await api.studentFromEnv();
                if (env.email && !email.value) {
                    email.value = env.email;
                    password.focus();
                }
            });
            VK.$('login-cancel').addEventListener('click', () => dialog.close());
            logout.addEventListener('click', async () => {
                await api.logout();
                this.user = null;
                this._showButtons();
                VK.$('act-account').title = 'Prijava na server';
                dialog.close();
                VK.toast('Odjavljeni ste.');
            });
            VK.$('login-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                message.textContent = '';
                try {
                    this.user = await api.login(VK.$('login-email').value.trim(), password.value);
                    password.value = '';
                    this._showButtons();
                    VK.$('act-account').title = `${this.user.email} (${this.user.uloga})`;
                    dialog.close();
                    VK.toast(`Prijavljeni: ${this.user.email} (${this.user.uloga})`, 'success');
                } catch (err) {
                    this.user = null;
                    this._showButtons();
                    message.textContent = VK.errorMessage(err);
                }
            });
        }

        /** Dugme se vidi samo ako uloga korisnika stoji u data-roles; nalog je uvek vidljiv. */
        _showButtons() {
            const role = this.user?.uloga;
            for (const button of document.querySelectorAll('.activity-bar [data-roles]')) {
                button.hidden = !button.dataset.roles.split(' ').includes(role);
            }
            this.onChange?.();
        }
    };
})();