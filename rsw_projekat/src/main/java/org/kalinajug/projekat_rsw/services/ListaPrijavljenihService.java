package org.kalinajug.projekat_rsw.services;

import lombok.RequiredArgsConstructor;
import org.kalinajug.projekat_rsw.exceptions.ResourceNotFoundException;
import org.kalinajug.projekat_rsw.model.ListaPrijavljenih;
import org.kalinajug.projekat_rsw.model.Student;
import org.kalinajug.projekat_rsw.model.Termin;
import org.kalinajug.projekat_rsw.repositories.ListaPrijavljenihRepo;
import org.kalinajug.projekat_rsw.repositories.StudentRepo;
import org.kalinajug.projekat_rsw.repositories.TerminRepo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ListaPrijavljenihService {
    private final ListaPrijavljenihRepo listaPrijavljenihRepo;
    private final TerminRepo terminRepo;
    private final StudentRepo studentRepo;

    public record RezultatUnosa(int uneto, int vecPrijavljeni, List<String> nepronadjeniEmailovi) {}

    @Transactional
    public RezultatUnosa unesiSpisak(Long terminId, List<String> emailovi){
        Termin termin = terminRepo.findById(terminId).orElseThrow(() -> new ResourceNotFoundException("Ne postoji termin sa id: " + terminId));

        Map<Long, Student> studenti = new java.util.LinkedHashMap<>();
        List<String> nepronadjeni = new ArrayList<>();
        for (String stavka : emailovi.stream().map(String::trim).filter(s -> !s.isEmpty()).distinct().toList()) {
            List<Student> nadjeni = nadji(stavka);
            if (nadjeni.size() == 1) studenti.put(nadjeni.get(0).getId(), nadjeni.get(0));
            else nepronadjeni.add(stavka);
        }

        List<ListaPrijavljenih> zaCuvanje = new ArrayList<>();
        int vecPrijavljeni = 0;
        for (Student s : studenti.values()) {
            if (listaPrijavljenihRepo.existsByStudentIdAndTerminId(s.getId(), terminId)) {
                vecPrijavljeni++;
                continue;
            }
            ListaPrijavljenih lp = new ListaPrijavljenih();
            lp.setStudent(s);
            lp.setTermin(termin);
            zaCuvanje.add(lp);
        }
        listaPrijavljenihRepo.saveAll(zaCuvanje);
        return new RezultatUnosa(zaCuvanje.size(), vecPrijavljeni, nepronadjeni);
    }

    private static final java.util.regex.Pattern INDEKS =
            java.util.regex.Pattern.compile("([A-Za-z]+)[\\s-]*(\\d{1,4})\\s*/\\s*(\\d{4}|\\d{2})");

    private List<Student> nadji(String stavka) {
        if (stavka.contains("@")) return studentRepo.findByEmailInIgnoreCase(List.of(stavka.toLowerCase()));
        var m = INDEKS.matcher(stavka);
        if (!m.matches()) return List.of();
        int godina = Integer.parseInt(m.group(3));
        if (godina < 100) godina += 2000;
        return studentRepo.findBySmerIgnoreCaseAndBrIndeksaAndGodinaUpisa(m.group(1), Integer.parseInt(m.group(2)), godina);
    }
}