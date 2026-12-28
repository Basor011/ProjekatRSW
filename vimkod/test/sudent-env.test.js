const { readStudentEnv } = require('./student-env');

// različita korisnička imena, prazan env
for (const u of ['si1-2021', 'SI_0045_21', 'rn.12.2022', 'm-3-23', 'si12021', 'pera', '']) {
    console.log(JSON.stringify(u), '->', readStudentEnv({}, u).indeks);
}

// env promenljive
console.log(readStudentEnv({
    VIMKOD_IME: '  Pera ',
    VIMKOD_PREZIME: 'Peric',
    VIMKOD_EMAIL_DOMAIN: 'example.com',
    VIMKOD_GRUPA: '2',
}, 'si1-2021'));

// stvarni nalog i stvarne env promenljive
console.log(readStudentEnv());

///node --test test\student-env.test.js