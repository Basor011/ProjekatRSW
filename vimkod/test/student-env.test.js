'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { readStudentEnv } = require('../src/main/student-env');

test('indeks se izvodi iz korisnickog imena', () => {
    const slucajevi = {
        'si1-2021': 'SI 1/2021',
        'SI_0045_21': 'SI 45/2021',
        'rn.12.2022': 'RN 12/2022',
        'm-3-23': 'M 3/2023',
        'si12021': '',
        'pera': '',
    };
    for (const [username, indeks] of Object.entries(slucajevi)) {
        assert.strictEqual(readStudentEnv({}, username).indeks, indeks, username);
    }
});

test('env promenljive', () => {
    const s = readStudentEnv({
        VIMKOD_IME: '  Pera ',
        VIMKOD_EMAIL_DOMAIN: 'example.com',
        VIMKOD_GRUPA: '2',
    }, 'si1-2021');

    assert.strictEqual(s.ime, 'Pera');
    assert.strictEqual(s.email, 'si1-2021@example.com');
    assert.strictEqual(s.grupa, 2);
});