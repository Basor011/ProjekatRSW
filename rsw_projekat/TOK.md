# Tok rada i test podaci

Server: `http://localhost:8090`. Lozinka za sve naloge: `lozinka123` (ili `SEED_LOZINKA`).
Svi zahtevi osim prijave nose `Authorization: Bearer <token>`.
ID-jevi važe za praznu bazu (`create-drop`). Restart servera vraća podatke i vremena na početak.


# PODACI
nastavnik1–3@gmail.com i student1–60@gmail.com. Studenti 1–40 su na spiskovima, a 41–60 nisu, pa njima probaš unos spiska i odbijanje na ispitu.
4 predmeta sa po jednim kolokvijumom i ispitom, plus rok bez termina i predmet bez rokova.
Svaki od tih 8 rokova ima:
prošli termin sa ocenjenim, neocenjenim i nepredatim radovima;
termin u toku sa grupama 101 i 102 sa zadatkom i 103 bez zadatka;
drugi termin u toku sa slobodnim grupama 102–104;
budući termin i termin bez grupa.



## Ko šta sme
- **STUDENT:** `/api/preuzimanje`, `/api/predaja`, `/api/moja-resenja`, čitanje `/api/predmet`.
- **NASTAVNIK:** sve ostalo (i čitanje `/api/predmet`). Ne sme studentske rute.
- Nema vlasništva po nastavniku: svaki nastavnik vidi i ocenjuje sve.

## Termini
| Termin | Šta je | Grupe | Ko može da preuzme |
|---|---|---|---|
| 1 | ispit, u toku | 101, 102 | student1, student2 |
| 2 | kolokvijum, u toku | 101, 102 | svi studenti (spisak se ne proverava) |
| 3 | ispit, prošao | 101 | niko |
| 4 | ispit, za 7 dana | 101, 102 | niko još |

Student sam bira grupu. Jedan student može da preuzme zadatke obe grupe.

## Student
1. `POST /api/auth/login` `{"email":"student1@gmail.com","lozinka":"lozinka123"}`
2. `GET /api/preuzimanje?terminId=1&brGrupe=101` vraća ZIP i zaglavlje `X-Zadatak-Id`.
3. Raspakuje, radi, pakuje u ZIP.
4. `POST /api/predaja/save` (multipart: `zadatakId`, `resenje`). Ponovna predaja menja staru, do kraja termina.
5. `GET /api/moja-resenja?terminId=3&brojGrupe=101` vraća poene i komentare.

Provere grešaka: student3 na terminu 1 dobija 409 (nije na spisku), termin 3 ili 4 daje 409 (nije u toku).

## Nastavnik: priprema
1. Prijava: `nastavnik1@gmail.com`.
2. `POST /api/predmet/add` `{"naziv":"..."}`
3. `POST /api/rokovi/add` `{"naziv":"...","tipRoka":"ISPIT","predmetId":1}`
4. `POST /api/termini/add` `{"rokId":1,"pocetak":"2027-01-20T09:00:00","kraj":"2027-01-20T12:00:00"}`
5. `POST /api/grupe/add` `{"terminId":5,"brojGrupe":101}` (koristite id termina iz koraka 4)
6. `POST /api/zadacizaizradu/add` (multipart: `grupaId`, `naziv`, `opis`, `file` .zip). Jedan zadatak po grupi.
7. `POST /api/listaprijavljenih/add` `{"terminId":5,"emailovi":["student1@gmail.com"]}`

## Nastavnik: tokom polaganja
- `GET /api/monitoring/termin/1/statistika`
- `GET /api/monitoring/termin/1`

## Nastavnik: ocenjivanje (termin 3)
1. `GET /api/resenja?terminId=3&brGrupe=101` (opciono `samoNeocenjen=true`), daje `predatiId`.
2. `GET /api/resenja/{predatiId}/preuzmi` (jedno) ili `GET /api/resenja/preuzmi?terminId=3` (sva).
3. `POST /api/ocenjivanje/komentar` `{"predatiZadatakId":2,"path":"src/Main.java","pocetniRed":1,"krajnjiRed":2,"komentar":"..."}`
4. `PUT /api/ocenjivanje/{predatiId}/poeni?poeni=40`
5. `GET /api/ocenjivanje/{predatiId}/komentari`, `DELETE /api/ocenjivanje/komentar/{id}`
