package org.kalinajug.projekat_rsw.controllers;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.repositories.ListaPrijavljenihRepo;
import org.kalinajug.projekat_rsw.repositories.TerminRepo;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

/** Podaci za padajuce liste u editoru. Uloge odredjuje SecurityConfig po putanji. */
@RestController
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class IzborController {
    private final TerminRepo terminRepo;
    private final ListaPrijavljenihRepo listaRepo;

    public record AktivanTermin(Long id, String predmet, String rok, LocalDateTime pocetak, LocalDateTime kraj, List<Integer> grupe) {}
    public record TerminStavka(Long id, LocalDateTime pocetak, LocalDateTime kraj) {}
    public record Prijavljen(String ime, String prezime, String smer, Integer brIndeksa, Integer godinaUpisa) {}

    @GetMapping("/api/preuzimanje/termini")
    public List<AktivanTermin> aktivni() {
        LocalDateTime sada = LocalDateTime.now();
        return terminRepo.findByPocetakLessThanEqualAndKrajGreaterThanEqual(sada, sada).stream()
                .map(t -> new AktivanTermin(t.getId(), t.getRok().getPredmet().getNaziv(), t.getRok().getNaziv(),
                        t.getPocetak(), t.getKraj(),
                        t.getGrupe().stream().filter(g -> !g.getZadaciZaIzradu().isEmpty())
                                .map(g -> g.getBrojGrupe()).sorted().toList()))
                .toList();
    }

    @GetMapping("/api/termini/rok/{rokId}")
    public List<TerminStavka> poRoku(@PathVariable Long rokId) {
        return terminRepo.findByRokId(rokId).stream()
                .map(t -> new TerminStavka(t.getId(), t.getPocetak(), t.getKraj())).toList();
    }

    @GetMapping("/api/listaprijavljenih/{terminId}")
    public List<Prijavljen> spisak(@PathVariable Long terminId) {
        return listaRepo.findByTerminId(terminId).stream().map(l -> l.getStudent())
                .map(s -> new Prijavljen(s.getIme(), s.getPrezime(), s.getSmer(), s.getBrIndeksa(), s.getGodinaUpisa()))
                .toList();
    }
}