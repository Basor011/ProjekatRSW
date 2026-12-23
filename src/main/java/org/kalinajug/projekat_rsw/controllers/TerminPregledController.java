package org.kalinajug.projekat_rsw.controllers;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.model.Termin;
import org.kalinajug.projekat_rsw.model.TipRoka;
import org.kalinajug.projekat_rsw.repositories.TerminRepo;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/monitoring")
@RequiredArgsConstructor
public class TerminPregledController {
    private final TerminRepo terminRepo;

    public record TerminPregled(Long id, String predmet, String rok, TipRoka tip,
                                LocalDateTime pocetak, LocalDateTime kraj) {}

    // @Transactional: open-in-view je iskljucen, pa se LAZY veze (rok, predmet) citaju unutar transakcije
    @GetMapping("/termini")
    @Transactional(readOnly = true)
    public List<TerminPregled> termini() {
        return terminRepo.findAll().stream()
                .sorted(Comparator.comparing(Termin::getPocetak))
                .map(t -> new TerminPregled(t.getId(), t.getRok().getPredmet().getNaziv(),
                        t.getRok().getNaziv(), t.getRok().getTipRoka(), t.getPocetak(), t.getKraj()))
                .toList();
    }
}