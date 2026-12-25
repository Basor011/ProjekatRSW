'use strict';
const os = require('node:os');

const USERNAME = /^(si|rn|it|m)[-_.]?(\d{1,4})[-_.](\d{4}|\d{2})$/i;

function osUsername() {
    try { return os.userInfo().username; } catch { return ''; }
}

function readStudentEnv(env = process.env, username = osUsername()) {
    const get = (key) => String(env[key] || '').trim();
    const m = USERNAME.exec(username);
    const fromName = m ? `${m[1].toUpperCase()} ${Number(m[2])}/${m[3].length === 2 ? '20' + m[3] : m[3]}` : '';
    const domain = get('VIMKOD_EMAIL_DOMAIN');
    return {
        ime: get('VIMKOD_IME'),
        prezime: get('VIMKOD_PREZIME'),
        indeks: get('VIMKOD_INDEKS') || fromName,
        email: get('VIMKOD_EMAIL') || (domain && username ? `${username}@${domain}` : ''),
        grupa: Number(get('VIMKOD_GRUPA')) || null,
    };
}

module.exports = { readStudentEnv };