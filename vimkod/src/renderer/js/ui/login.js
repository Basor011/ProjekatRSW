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

            VK.$('act-account').addEventListener('click', () => {
                message.textContent = '';
                logout.hidden = !this.user;
                dialog.showModal();
            });
            VK.$('login-cancel').addEventListener('click', () => dialog.close());
            logout.addEventListener('click', async () => {
                await api.logout();
                this.user = null;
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
                    VK.$('act-account').title = `${this.user.email} (${this.user.uloga})`;
                    dialog.close();
                    VK.toast(`Prijavljeni: ${this.user.email} (${this.user.uloga})`, 'success');
                } catch (err) {
                    this.user = null;
                    message.textContent = VK.errorMessage(err);
                }
            });
        }
    };
})();