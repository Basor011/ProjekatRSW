package org.kalinajug.projekat_rsw;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.config.StorageProperties;
import org.kalinajug.projekat_rsw.model.*;
import org.kalinajug.projekat_rsw.repositories.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@Component
@RequiredArgsConstructor
public class Seeder implements CommandLineRunner {

    private final KomentarRepo komentarRepo;
    private final GrupaRepo grupaRepo;
    private final ListaPrijavljenihRepo listaPrijavljenihRepo;
    private final NastavnikRepo nastavnikRepo;
    private final PredatiZadatakRepo predatiZadatakRepo;
    private final PredmetRepo predmetRepo;
    private final RokRepo rokRepo;
    private final StudentRepo studentRepo;
    private final TerminRepo terminRepo;
    private final ZadatakZaIzraduRepo zadatakZaIzraduRepo;
    private final PasswordEncoder passwordEncoder;
    private final Environment env;
    private final StorageProperties storageProperties;

    @Override
    public void run(String... args) throws Exception {
        if (rokRepo.count() > 0) return;

        String lozinka = passwordEncoder.encode(env.getProperty("app.seed.lozinka", "lozinka123"));

        Nastavnik nastavnik = null;
        for (int i = 1; i <= 2; i++) {
            Nastavnik n = new Nastavnik();
            n.setEmail("nastavnik" + i + "@gmail.com");
            n.setIme("Nastavnik");
            n.setPrezime("Nastavnikovic" + i);
            n.setLozinka(lozinka);
            n = nastavnikRepo.save(n);
            if (i == 1) nastavnik = n;
        }

        List<Student> s = new ArrayList<>();
        for (int i = 1; i <= 4; i++) {
            Student st = new Student();
            st.setEmail("student" + i + "@gmail.com");
            st.setIme("Student");
            st.setPrezime("Studentovic" + i);
            st.setSmer("RN");
            st.setGodinaUpisa(2023);
            st.setBrIndeksa(i);
            st.setLozinka(lozinka);
            s.add(studentRepo.save(st));
        }

        Predmet predmet = new Predmet();
        predmet.setNaziv("Razvoj softvera");
        predmet = predmetRepo.save(predmet);

        Rok ispit = rok("Januarski ispit", TipRoka.ISPIT, predmet);
        Rok kolokvijum = rok("Prvi kolokvijum", TipRoka.KOLOKVIJUM, predmet);

        LocalDateTime sada = LocalDateTime.now();
        Termin ispitSada = termin(ispit, sada.minusHours(1), sada.plusHours(5));      // id 1
        Termin kolSada = termin(kolokvijum, sada.minusHours(1), sada.plusHours(5));   // id 2
        Termin prosli = termin(ispit, sada.minusDays(7), sada.minusDays(7).plusHours(3)); // id 3
        Termin buduci = termin(ispit, sada.plusDays(7), sada.plusDays(7).plusHours(3));   // id 4

        for (Termin t : List.of(ispitSada, kolSada, buduci)) {
            zadatak(t, 101, nastavnik);
            zadatak(t, 102, nastavnik);
        }
        ZadatakZaIzradu stari = zadatak(prosli, 101, nastavnik);

        // student3 NIJE prijavljen za ispit u toku, student4 nije prijavljen nigde
        prijavi(s.get(0), ispitSada);
        prijavi(s.get(1), ispitSada);
        for (int i = 0; i < 3; i++) prijavi(s.get(i), prosli);
        prijavi(s.get(0), buduci);

        // prosli termin: 1 predao i ocenjen, 2 predao i neocenjen, 3 preuzeo a nije predao
        PredatiZadatak ocenjen = predato(s.get(0), stari, prosli.getPocetak(), true);
        ocenjen.setPoeni(45.0);
        predatiZadatakRepo.save(ocenjen);
        predato(s.get(1), stari, prosli.getPocetak(), true);
        predato(s.get(2), stari, prosli.getPocetak(), false);

        Komentar k = new Komentar();
        k.setPredatiZadatak(ocenjen);
        k.setPath("src/Main.java");
        k.setPocetniRed(2);
        k.setKrajnjiRed(3);
        k.setTekst("Metoda main je prazna.");
        komentarRepo.save(k);
    }

    private Rok rok(String naziv, TipRoka tip, Predmet predmet) {
        Rok r = new Rok();
        r.setNaziv(naziv);
        r.setTipRoka(tip);
        r.setPredmet(predmet);
        return rokRepo.save(r);
    }

    private Termin termin(Rok rok, LocalDateTime pocetak, LocalDateTime kraj) {
        Termin t = new Termin();
        t.setRok(rok);
        t.setPocetak(pocetak);
        t.setKraj(kraj);
        return terminRepo.save(t);
    }

    private ZadatakZaIzradu zadatak(Termin termin, int broj, Nastavnik nastavnik) throws IOException {
        Grupa g = new Grupa();
        g.setBrojGrupe(broj);
        g.setTermin(termin);
        g = grupaRepo.save(g);

        String naziv = "zadatak-t" + termin.getId() + "-g" + broj;
        ZadatakZaIzradu z = new ZadatakZaIzradu();
        z.setNaziv(naziv);
        z.setOpis("Dopunite metodu main.");
        z.setGrupa(g);
        z.setNastavnik(nastavnik);
        z.setZadatakPath(napraviZip("zadaci/grupa-" + g.getId(), naziv));
        z.setOriginalniNaziv(naziv + ".zip");
        return zadatakZaIzraduRepo.save(z);
    }

    private void prijavi(Student student, Termin termin) {
        ListaPrijavljenih lp = new ListaPrijavljenih();
        lp.setStudent(student);
        lp.setTermin(termin);
        listaPrijavljenihRepo.save(lp);
    }

    private PredatiZadatak predato(Student student, ZadatakZaIzradu z, LocalDateTime pocetak, boolean predao) throws IOException {
        PredatiZadatak p = new PredatiZadatak();
        p.setStudent(student);
        p.setZadatakZaIzradu(z);
        p.setVremePreuzimanja(pocetak.plusMinutes(2));
        if (predao) {
            p.setVremePredaje(pocetak.plusMinutes(100));
            p.setResenjePath(napraviZip("resenja/zadatak-" + z.getId() + "/student-" + student.getId(), "resenje"));
        }
        return predatiZadatakRepo.save(p);
    }

    private String napraviZip(String podfolder, String opis) throws IOException {
        Path root = Path.of(storageProperties.root()).toAbsolutePath().normalize();
        Path dir = root.resolve(podfolder);
        Files.createDirectories(dir);
        Path zip = dir.resolve("seed-" + System.nanoTime() + ".zip");
        try (OutputStream os = Files.newOutputStream(zip);
             ZipOutputStream zos = new ZipOutputStream(os)) {
            zos.putNextEntry(new ZipEntry("src/Main.java"));
            String kod = "// " + opis + "\npublic class Main {\n    public static void main(String[] args) {\n    }\n}\n";
            zos.write(kod.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }
        return root.relativize(zip).toString();
    }
}
