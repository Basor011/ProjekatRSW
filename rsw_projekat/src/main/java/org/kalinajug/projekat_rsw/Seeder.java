package org.kalinajug.projekat_rsw;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.config.StorageProperties;
import org.kalinajug.projekat_rsw.model.*;
import org.kalinajug.projekat_rsw.repositories.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Component
@RequiredArgsConstructor
public class Seeder implements CommandLineRunner {
    private final GrupaRepo grupaRepo;
    private final ListaPrijavljenihRepo listaRepo;
    private final NastavnikRepo nastavnikRepo;
    private final PredatiZadatakRepo predatiRepo;
    private final PredmetRepo predmetRepo;
    private final RokRepo rokRepo;
    private final StudentRepo studentRepo;
    private final TerminRepo terminRepo;
    private final ZadatakZaIzraduRepo zadatakRepo;
    private final PasswordEncoder passwordEncoder;
    private final StorageProperties storage;

    private final List<Student> studenti = new ArrayList<>();
    private final List<Nastavnik> nastavnici = new ArrayList<>();
    private final LocalDateTime sada = LocalDateTime.now();

    @Value("${app.seed.test-termin-sekunde:30}")
    private int testTerminSekunde;

    @Override
    public void run(String... args) throws Exception {
        if (rokRepo.count() > 0) return;
        korisnici();

        for (String naziv : List.of("Razvoj softvera", "Objektno programiranje", "Strukture podataka", "Veb programiranje")) {
            Predmet predmet = predmet(naziv);
            for (TipRoka tip : TipRoka.values()) {
                Rok rok = rok(predmet, tip, tip == TipRoka.ISPIT ? "Januarski ispit" : "Kolokvijum 1");

                // prosao: ocenjena, neocenjena i nepredata resenja
                Termin prosao = termin(rok, sada.minusDays(3), sada.minusDays(3).plusHours(3), true);
                resenja(zadatak(grupa(prosao, 101)), 1, 12, prosao.getPocetak());
                resenja(zadatak(grupa(prosao, 102)), 13, 24, prosao.getPocetak());

                // u toku A: grupe 101 i 102 imaju zadatak, 103 nema
                Termin a = termin(rok, sada.minusHours(1), sada.plusHours(12), true);
                resenja(zadatak(grupa(a, 101)), 10, 15, a.getPocetak());
                zadatak(grupa(a, 102));
                grupa(a, 103);

                // u toku B: tri slobodne grupe za postavljanje
                Termin b = termin(rok, sada.minusMinutes(30), sada.plusHours(10), true);
                zadatak(grupa(b, 101));
                for (int g = 102; g <= 104; g++) grupa(b, g);

                // buduci: sa zadatkom i bez njega, i jedan bez ijedne grupe
                Termin buduci = termin(rok, sada.plusDays(7), sada.plusDays(7).plusHours(3), true);
                zadatak(grupa(buduci, 101));
                grupa(buduci, 102);
                termin(rok, sada.plusDays(14), sada.plusDays(14).plusHours(3), false);
            }
        }
        rok(predmet("Operativni sistemi"), TipRoka.ISPIT, "Rok bez termina");
        predmet("Predmet bez rokova");

        testAutoSave(); // mora poslednje, da vreme termina pocne tek kad je sve ostalo napunjeno
    }

    /** student291 je prijavljen samo na jedan kratak termin, za probu automatskog slanja. */
    private void testAutoSave() throws IOException {
        Student s = new Student();
        s.setIme("Test");
        s.setPrezime("Autosave");
        s.setEmail("student291@gmail.com");
        s.setSmer("SI");
        s.setGodinaUpisa(2022);
        s.setBrIndeksa(291);
        s.setLozinka(passwordEncoder.encode("lozinka123"));
        Student student = studentRepo.save(s);

        Rok rok = rok(predmet("Test auto save"), TipRoka.ISPIT, "Kratak termin");
        LocalDateTime pocetak = LocalDateTime.now();
        LocalDateTime kraj = pocetak.plusSeconds(testTerminSekunde);
        Termin t = termin(rok, pocetak, kraj, false);
        zadatak(grupa(t, 101));

        ListaPrijavljenih l = new ListaPrijavljenih();
        l.setStudent(student);
        l.setTermin(t);
        listaRepo.save(l);

        System.out.println("TEST TERMIN za student291@gmail.com traje do " + kraj.toLocalTime().withNano(0));
    }

    private void korisnici() {
        String lozinka = passwordEncoder.encode("lozinka123");
        for (int i = 1; i <= 3; i++) {
            Nastavnik n = new Nastavnik();
            n.setIme("Nastavnik");
            n.setPrezime("Nastavnikovic" + i);
            n.setEmail("nastavnik" + i + "@gmail.com");
            n.setLozinka(lozinka);
            nastavnici.add(nastavnikRepo.save(n));
        }
        String[] imena = {"Ana", "Marko", "Jelena", "Nikola", "Milica", "Stefan", "Teodora", "Luka", "Sara", "Đorđe"};
        String[] prezimena = {"Petrović", "Jovanović", "Nikolić", "Marković", "Đorđević", "Stojanović"};
        String[] smerovi = {"SI", "RN", "IT", "M"};
        for (int i = 1; i <= 60; i++) {
            Student s = new Student();
            s.setIme(imena[(i - 1) % 10]);
            s.setPrezime(prezimena[(i - 1) % 6]);
            s.setEmail("student" + i + "@gmail.com");
            s.setSmer(smerovi[i % 4]);
            s.setGodinaUpisa(2022 + (i / 4) % 4);
            s.setBrIndeksa(i);
            s.setLozinka(lozinka);
            studenti.add(studentRepo.save(s));
        }
    }

    private Predmet predmet(String naziv) {
        Predmet p = new Predmet();
        p.setNaziv(naziv);
        return predmetRepo.save(p);
    }

    private Rok rok(Predmet p, TipRoka tip, String naziv) {
        Rok r = new Rok();
        r.setPredmet(p);
        r.setTipRoka(tip);
        r.setNaziv(naziv);
        return rokRepo.save(r);
    }

    /** Studenti 1-40 su prijavljeni; 41-60 sluze za probu unosa spiska i odbijanja. */
    private Termin termin(Rok rok, LocalDateTime od, LocalDateTime doo, boolean saSpiskom) {
        Termin t = new Termin();
        t.setRok(rok);
        t.setPocetak(od);
        t.setKraj(doo);
        Termin sacuvan = terminRepo.save(t);
        if (saSpiskom) {
            listaRepo.saveAll(studenti.subList(0, 40).stream().map(s -> {
                ListaPrijavljenih l = new ListaPrijavljenih();
                l.setStudent(s);
                l.setTermin(sacuvan);
                return l;
            }).toList());
        }
        return sacuvan;
    }

    private Grupa grupa(Termin t, int broj) {
        Grupa g = new Grupa();
        g.setTermin(t);
        g.setBrojGrupe(broj);
        return grupaRepo.save(g);
    }

    private ZadatakZaIzradu zadatak(Grupa g) throws IOException {
        ZadatakZaIzradu z = new ZadatakZaIzradu();
        z.setNaziv("Zadatak grupe " + g.getBrojGrupe());
        z.setOpis("Dopuniti metodu saberi");
        z.setGrupa(g);
        z.setNastavnik(nastavnici.get((int) (g.getId() % nastavnici.size())));
        z.setZadatakPath(zip("zadaci/grupa-" + g.getId(), "// TODO: vratiti zbir\n        return 0;"));
        z.setOriginalniNaziv("zadatak.zip");
        return zadatakRepo.save(z);
    }

    /** Studenti od-do: redom ocenjen, predat neocenjen, preuzet bez predaje. */
    private void resenja(ZadatakZaIzradu z, int od, int doo, LocalDateTime pocetak) throws IOException {
        double[] poeni = {0, 17.5, 30, 45, 55};
        for (int i = od; i <= doo; i++) {
            PredatiZadatak p = new PredatiZadatak();
            p.setStudent(studenti.get(i - 1));
            p.setZadatakZaIzradu(z);
            p.setVremePreuzimanja(pocetak.plusMinutes(i % 10));
            if (i % 3 != 0) {
                p.setVremePredaje(pocetak.plusMinutes(30 + i % 20));
                p.setResenjePath(zip("resenja/zadatak-" + z.getId() + "/student-" + p.getStudent().getId(),
                        "return a + b; // student " + i));
                if (i % 3 == 1) p.setPoeni(poeni[i % poeni.length]);
            }
            predatiRepo.save(p);
        }
    }

    private String zip(String folder, String telo) throws IOException {
        Path root = Path.of(storage.root()).toAbsolutePath().normalize();
        Path dir = Files.createDirectories(root.resolve(folder));
        Path zip = dir.resolve(UUID.randomUUID() + ".zip");
        try (ZipOutputStream zos = new ZipOutputStream(Files.newOutputStream(zip))) {
            zos.putNextEntry(new ZipEntry("src/Main.java"));
            zos.write(("""
                    public class Main {
                        static int saberi(int a, int b) {
                            %s
                        }

                        public static void main(String[] args) {
                            System.out.println(saberi(2, 3));
                        }
                    }
                    """.formatted(telo)).getBytes(StandardCharsets.UTF_8));
        }
        return root.relativize(zip).toString();
    }
}